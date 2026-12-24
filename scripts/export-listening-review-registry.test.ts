import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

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
  fileSystem?: Parameters<typeof runListeningReviewRegistryExport>[1]["fileSystem"];
} = {}) {
  const setup = options.root ? null : await workspace();
  const stdout: Uint8Array[] = [];
  const currentService = options.service ?? service();
  await runListeningReviewRegistryExport(args, {
    cwd: options.root ?? setup!.root,
    service: currentService,
    stdout: { write: (bytes) => { stdout.push(new Uint8Array(bytes)); return true; } },
    beforeExport: options.beforeExport,
    fileSystem: options.fileSystem,
  });
  return { bytes: Buffer.concat(stdout.map((bytes) => Buffer.from(bytes))), service: currentService, root: options.root ?? setup!.root };
}

describe("Listening review registry exporter", () => {
  it.each([".git", "src", "docs", "content-packs", "prisma", "public", "node_modules"])("rejects an initial output-root junction to protected %s before temporary creation", async (protectedRoot) => {
    const { root, exportRoot } = await workspace();
    const protectedDirectory = join(root, protectedRoot);
    await mkdir(protectedDirectory, { recursive: true });
    await rm(exportRoot, { force: true, recursive: true });
    await symlink(protectedDirectory, exportRoot, "junction");
    const currentService = service();

    await expect(run(["--actor-user-id", "admin-1", "--session-id", "session-1", "--output", join(exportRoot, "registry.json")], { root, service: currentService }))
      .rejects.toMatchObject({ code: "DESTINATION_DENIED" });
    expect(currentService.exportRegistry).not.toHaveBeenCalled();
    expect(await readdir(protectedDirectory)).toEqual([]);
  });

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

  it("executes the exact silent package help command with no banner or stderr despite an inert registry environment value", async () => {
    const result = await new Promise<{ code: number | null; stdout: string; stderr: string }>((resolveRun, reject) => {
      const args = ["run", "--silent", "review:listening:export", "--", "--help"];
      const [command, commandArgs] = process.platform === "win32"
        ? ["cmd.exe", ["/d", "/s", "/c", ["npm.cmd", ...args].join(" ")]]
        : ["npm", args];
      const child = spawn(command, commandArgs, {
        cwd: process.cwd(),
        env: { ...process.env, NODE_ENV: "test", LISTENING_REVIEW_EXPORT_TEST_REGISTRY: Buffer.from(registry).toString("base64") },
      });
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (chunk: Buffer) => { stdout += chunk.toString("utf8"); });
      child.stderr.on("data", (chunk: Buffer) => { stderr += chunk.toString("utf8"); });
      child.once("error", reject);
      child.once("close", (code) => resolveRun({ code, stdout, stderr }));
    });
    expect(result).toEqual({ code: 0, stdout: "Cách dùng: review:listening:export --actor-user-id <id> --session-id <id> [--output <tệp>]\n", stderr: "" });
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

  it.each(["docs", "src", "content-packs", "prisma", "public", "node_modules"])("rejects a canonical output root nested beneath protected %s", async (protectedRoot) => {
    const { root, exportRoot } = await workspace();
    const nested = join(root, protectedRoot, "nested-output");
    await mkdir(nested, { recursive: true });
    await rm(exportRoot, { force: true, recursive: true });
    await symlink(nested, exportRoot, "junction");
    const currentService = service();

    await expect(run(["--actor-user-id", "admin-1", "--session-id", "session-1", "--output", join(exportRoot, "registry.json")], { root, service: currentService }))
      .rejects.toMatchObject({ code: "DESTINATION_DENIED" });
    expect(currentService.exportRegistry).not.toHaveBeenCalled();
    expect(await readdir(nested)).toEqual([]);
  });

  it("maps a protected-root realpath access failure to a bounded error without creating a temporary file", async () => {
    const { root, exportRoot } = await workspace();
    const native = await import("node:fs/promises");
    const currentService = service();
    const failure = Object.assign(new Error("PROTECTED_REALPATH_SECRET"), { code: "EACCES" });
    const fileSystem = {
      ...native,
      realpath: async (path: Parameters<typeof native.realpath>[0]) => {
        if (basename(String(path)) === "docs") throw failure;
        return native.realpath(path);
      },
    } as unknown as NonNullable<Parameters<typeof runListeningReviewRegistryExport>[1]["fileSystem"]>;

    const error = await run(["--actor-user-id", "admin-1", "--session-id", "session-1", "--output", join(exportRoot, "registry.json")], { root, service: currentService, fileSystem }).catch((caught: unknown) => caught);
    expect(error).toMatchObject({ code: "DESTINATION_DENIED" });
    expect(String(error)).not.toContain("PROTECTED_REALPATH_SECRET");
    expect(currentService.exportRegistry).not.toHaveBeenCalled();
    expect((await readdir(exportRoot)).filter((name) => name.includes(".tmp-"))).toEqual([]);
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

  it("treats the hard-link commit as success and retries a transient temporary cleanup failure without unlinking destination", async () => {
    const { root, exportRoot } = await workspace();
    const output = join(exportRoot, "registry.json");
    const operations: string[] = [];
    const native = await import("node:fs/promises");
    let temporaryPath = "";
    let temporaryMode: number | undefined;
    let failTemporaryUnlink = true;
    const fileSystem = {
      ...native,
      open: async (...args: Parameters<typeof native.open>) => {
        temporaryPath = args[0] as string;
        temporaryMode = args[2] as number | undefined;
        return native.open(...args);
      },
      link: async (...args: Parameters<typeof native.link>) => {
        operations.push("link");
        return native.link(...args);
      },
      unlink: async (path: Parameters<typeof native.unlink>[0]) => {
        const value = String(path);
        operations.push(`unlink:${value.endsWith("registry.json") ? "destination" : value === temporaryPath ? "temporary" : "other"}`);
        if (value === temporaryPath && failTemporaryUnlink) {
          failTemporaryUnlink = false;
          const error = Object.assign(new Error("simulated temporary cleanup"), { code: "EIO" });
          throw error;
        }
        return native.unlink(path);
      },
    };

    await expect(run(["--actor-user-id", "admin-1", "--session-id", "session-1", "--output", output], {
      root,
      fileSystem,
      beforeExport: async () => {
        expect(temporaryMode).toBe(0o600);
      },
    })).resolves.toBeDefined();
    await expect(readFile(output)).resolves.toEqual(Buffer.from(registry));
    expect((await readdir(exportRoot)).filter((name) => name.includes(".tmp-"))).toEqual([]);
    expect(operations).toEqual(["link", "unlink:temporary", "unlink:temporary"]);
  });

  it("returns committed success after persistent temporary cleanup failure and never unlinks destination", async () => {
    const { root, exportRoot } = await workspace();
    const output = join(exportRoot, "rollback.json");
    const native = await import("node:fs/promises");
    const operations: string[] = [];
    let destinationUnlinkAttempted = false;
    const fileSystem = {
      ...native,
      unlink: async (path: Parameters<typeof native.unlink>[0]) => {
        const value = String(path);
        const target = value.endsWith("rollback.json") ? "destination" : "temporary";
        operations.push(target);
        if (target === "temporary") {
          throw Object.assign(new Error("temporary cleanup"), { code: "EIO" });
        }
        destinationUnlinkAttempted = true;
        return native.unlink(path);
      },
    };

    await expect(run(["--actor-user-id", "admin-1", "--session-id", "session-1", "--output", output], { root, fileSystem }))
      .resolves.toBeDefined();
    expect(operations).toEqual(["temporary", "temporary"]);
    expect(destinationUnlinkAttempted).toBe(false);
    await expect(readFile(output)).resolves.toEqual(Buffer.from(registry));
  });

  it("preserves a concurrent destination replacement before temporary cleanup and returns committed success", async () => {
    const { root, exportRoot } = await workspace();
    const output = join(exportRoot, "replacement.json");
    const native = await import("node:fs/promises");
    let temporaryPath = "";
    let replaced = false;
    const fileSystem = {
      ...native,
      open: async (...args: Parameters<typeof native.open>) => {
        temporaryPath = String(args[0]);
        return native.open(...args);
      },
      unlink: async (path: Parameters<typeof native.unlink>[0]) => {
        const value = String(path);
        if (value === temporaryPath && !replaced) {
          replaced = true;
          await native.unlink(output);
          await writeFile(output, "replacement", "utf8");
          throw Object.assign(new Error("temporary cleanup"), { code: "EIO" });
        }
        return native.unlink(path);
      },
    };

    await expect(run(["--actor-user-id", "admin-1", "--session-id", "session-1", "--output", output], { root, fileSystem }))
      .resolves.toBeDefined();
    await expect(readFile(output, "utf8")).resolves.toBe("replacement");
    expect((await readdir(exportRoot)).filter((name) => name.includes(".tmp-"))).toEqual([]);
  });

  it("preserves a concurrent destination replacement after a failed cleanup attempt", async () => {
    const { root, exportRoot } = await workspace();
    const output = join(exportRoot, "replacement-after.json");
    const native = await import("node:fs/promises");
    let temporaryPath = "";
    let attempts = 0;
    const fileSystem = {
      ...native,
      link: async (existingPath: Parameters<typeof native.link>[0], newPath: Parameters<typeof native.link>[1]) => {
        temporaryPath = String(existingPath);
        return native.link(existingPath, newPath);
      },
      unlink: async (path: Parameters<typeof native.unlink>[0]) => {
        if (String(path) !== temporaryPath) return native.unlink(path);
        attempts += 1;
        if (attempts === 1) throw Object.assign(new Error("temporary cleanup"), { code: "EIO" });
        await native.unlink(output);
        await writeFile(output, "replacement-after", "utf8");
        return native.unlink(path);
      },
    };

    await expect(run(["--actor-user-id", "admin-1", "--session-id", "session-1", "--output", output], { root, fileSystem }))
      .resolves.toBeDefined();
    await expect(readFile(output, "utf8")).resolves.toBe("replacement-after");
    expect((await readdir(exportRoot)).filter((name) => name.includes(".tmp-"))).toEqual([]);
  });

  it("never reads inode identity or unlinks destination after the hard-link commit", async () => {
    const { root, exportRoot } = await workspace();
    const output = join(exportRoot, "oversized-ino.json");
    const native = await import("node:fs/promises");
    const lstat = vi.fn().mockRejectedValue(new Error("OVERSIZED_INODE_SENTINEL"));
    const unlink = vi.fn(async (path: Parameters<typeof native.unlink>[0]) => native.unlink(path));
    const fileSystem = { ...native, lstat, unlink };

    await expect(run(["--actor-user-id", "admin-1", "--session-id", "session-1", "--output", output], { root, fileSystem }))
      .resolves.toBeDefined();
    expect(lstat).not.toHaveBeenCalled();
    expect(unlink.mock.calls.map(([path]) => String(path))).not.toContainEqual(expect.stringMatching(/oversized-ino\.json$/));
    await expect(readFile(output)).resolves.toEqual(Buffer.from(registry));
  });

  it("maps non-EEXIST filesystem failures and cleans temporary state for each authorization/readiness failure", async () => {
    const { root, exportRoot } = await workspace();
    for (const [label, failure] of [["authorization", "AUTH"], ["stale", "STALE"], ["non-finalized", "FINAL"], ["dependency", "DEPENDENCY"]] as const) {
      const output = join(exportRoot, `${label}.json`);
      const failing = service();
      failing.exportRegistry.mockRejectedValueOnce(new Error(failure));
      await expect(run(["--actor-user-id", "admin-1", "--session-id", "session-1", "--output", output], { root, service: failing }))
        .rejects.toMatchObject({ code: "EXPORT_UNAVAILABLE" });
      await expect(readFile(output)).rejects.toMatchObject({ code: "ENOENT" });
      expect((await readdir(exportRoot)).filter((name) => name.includes(".tmp-"))).toEqual([]);
    }

    const output = join(exportRoot, "io.json");
    const native = await import("node:fs/promises");
    await expect(run(["--actor-user-id", "admin-1", "--session-id", "session-1", "--output", output], {
      root,
      fileSystem: { ...native, link: async () => { throw Object.assign(new Error("simulated link"), { code: "EIO" }); } },
    })).rejects.toMatchObject({ code: "EXPORT_UNAVAILABLE" });
    await expect(readFile(output)).rejects.toMatchObject({ code: "ENOENT" });
    expect((await readdir(exportRoot)).filter((name) => name.includes(".tmp-"))).toEqual([]);
  });
});
