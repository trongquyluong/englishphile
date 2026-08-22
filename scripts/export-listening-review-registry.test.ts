import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  runListeningReviewRegistryExport,
} from "./export-listening-review-registry";

const encoder = new TextEncoder();
const registry = encoder.encode('{"packId":"phase2-listening-pilot-001","schemaVersion":1}\n');
const sentinels = [
  "private-user-id-9e3b5c", "private-real-name-a4d12f", "private-note-71c903",
  "private-transcript-2d77b1", "private-answer-ff92a1", "private-object-path-d14c0a",
  "private-provider-url-abe764", "private-token-49ac21",
];

const temporaryRoots: string[] = [];

afterEach(async () => {
  await Promise.all(temporaryRoots.splice(0).map((root) => rm(root, { force: true, recursive: true })));
});

async function workspace() {
  const root = await mkdtemp(join(tmpdir(), "englishphile-export-"));
  temporaryRoots.push(root);
  const exportRoot = join(root, ".local", "listening-review-exports");
  await mkdir(exportRoot, { recursive: true });
  return { root, exportRoot };
}

function service(result: Uint8Array = registry) {
  return {
    exportRegistry: vi.fn().mockResolvedValue({
      bytes: result,
      sha256: createHash("sha256").update(result).digest("hex"),
    }),
  };
}

async function run(args: readonly string[], options: {
  root?: string;
  service?: ReturnType<typeof service>;
  beforeExport?: () => Promise<void>;
} = {}) {
  const setup = options.root ? null : await workspace();
  const stdout: Uint8Array[] = [];
  const currentService = options.service ?? service();
  await runListeningReviewRegistryExport(args, {
    cwd: options.root ?? setup!.root,
    service: currentService,
    stdout: { write: (bytes) => { stdout.push(new Uint8Array(bytes)); return true; } },
    beforeExport: options.beforeExport,
  });
  return { bytes: Buffer.concat(stdout.map((bytes) => Buffer.from(bytes))), service: currentService, root: options.root ?? setup!.root };
}

describe("Listening review registry exporter", () => {
  it.each([
    { args: [] },
    { args: ["--actor-user-id", "admin-1"] },
    { args: ["--session-id", "session-1"] },
    { args: ["--actor-user-id", "../admin", "--session-id", "session-1"] },
    { args: ["--actor-user-id", "admin-1", "--session-id", "session/1"] },
  ])("rejects incomplete or unsafe command arguments", async ({ args }) => {
    await expect(run(args)).rejects.toMatchObject({ code: "INVALID_ARGUMENT" });
  });

  it("writes only deterministic direct JSON with the exact actor and session", async () => {
    const first = await run(["--actor-user-id", "admin-1", "--session-id", "session-1"]);
    const second = await run(["--actor-user-id", "admin-1", "--session-id", "session-1"]);

    expect(JSON.parse(first.bytes.toString("utf8"))).toEqual({ packId: "phase2-listening-pilot-001", schemaVersion: 1 });
    expect(first.bytes).toEqual(second.bytes);
    expect(createHash("sha256").update(first.bytes).digest("hex")).toBe("b5c67cd3f24d72329f34af847fd4223a61c7d3c36c11bdf6b866078d71181491");
    expect(first.service.exportRegistry).toHaveBeenCalledWith({ actorUserId: "admin-1", sessionId: "session-1" });
  });

  it("maps authorization, stale, non-finalized, and dependency failures without disclosing sentinels", async () => {
    for (const failure of sentinels) {
      const currentService = service();
      currentService.exportRegistry.mockRejectedValueOnce(new Error(failure));
      const error = await run(["--actor-user-id", "admin-1", "--session-id", "session-1"], { service: currentService }).catch((caught: unknown) => caught);
      expect(error).toMatchObject({ code: "EXPORT_UNAVAILABLE" });
      expect(String(error)).not.toContain(failure);
    }
  });

  it("never calls import or session mutation dependencies", async () => {
    const currentService = service();
    await run(["--actor-user-id", "admin-1", "--session-id", "session-1"], { service: currentService });
    expect(Object.keys(currentService)).toEqual(["exportRegistry"]);
    expect(currentService.exportRegistry).toHaveBeenCalledTimes(1);
  });

  it("rejects destinations outside the sole canonical output root and preserves existing files", async () => {
    const { root, exportRoot } = await workspace();
    const existing = join(exportRoot, "already.json");
    await writeFile(existing, "preserve", "utf8");

    await expect(run(["--actor-user-id", "admin-1", "--session-id", "session-1", "--output", join(root, "docs", "registry.json")], { root }))
      .rejects.toMatchObject({ code: "DESTINATION_DENIED" });
    await expect(run(["--actor-user-id", "admin-1", "--session-id", "session-1", "--output", existing], { root }))
      .rejects.toMatchObject({ code: "DESTINATION_EXISTS" });
    await expect(readFile(existing, "utf8")).resolves.toBe("preserve");
  });

  it("keeps its canonical parent after a parent symlink swap and leaves no temporary file after a rejected export", async () => {
    const { root, exportRoot } = await workspace();
    const protectedDirectory = join(root, "docs");
    await mkdir(protectedDirectory);
    const safeRoot = join(root, "safe-exports");
    await (await import("node:fs/promises")).rename(exportRoot, safeRoot);
    await symlink(safeRoot, exportRoot, "junction");
    const output = join(exportRoot, "registry.json");
    const failing = service();
    failing.exportRegistry.mockRejectedValueOnce(new Error("PRIVATE_FAILURE"));

    await expect(run(["--actor-user-id", "admin-1", "--session-id", "session-1", "--output", output], { root, service: failing })).rejects.toMatchObject({ code: "EXPORT_UNAVAILABLE" });
    expect((await (await import("node:fs/promises")).readdir(exportRoot)).filter((name) => name.includes(".tmp-"))).toEqual([]);

    await expect(run(["--actor-user-id", "admin-1", "--session-id", "session-1", "--output", output], {
      root,
      beforeExport: async () => {
        await (await import("node:fs/promises")).rm(exportRoot, { force: true });
        await symlink(protectedDirectory, exportRoot, "junction");
      },
    })).rejects.toMatchObject({ code: "DESTINATION_DENIED" });
    await expect(readFile(join(protectedDirectory, "registry.json"))).rejects.toMatchObject({ code: "ENOENT" });
    expect((await (await import("node:fs/promises")).readdir(safeRoot)).filter((name) => name.includes(".tmp-"))).toEqual([]);

    await (await import("node:fs/promises")).rm(exportRoot, { force: true });
    await symlink(safeRoot, exportRoot, "junction");
    const retry = await run(["--actor-user-id", "admin-1", "--session-id", "session-1", "--output", output], { root });
    expect(retry.bytes).toHaveLength(0);
    await expect(readFile(join(safeRoot, "registry.json"))).resolves.toEqual(Buffer.from(registry));
  });
});
