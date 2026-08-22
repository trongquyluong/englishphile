import { createHash, randomBytes } from "node:crypto";
import { link, open, realpath, unlink } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import type { ListeningReviewService } from "@/lib/listening-review/service";

const OPAQUE_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
const OUTPUT_ROOT_SEGMENTS = [".local", "listening-review-exports"] as const;
const PROTECTED_ROOTS = [".git", "src", "docs", "content-packs", "prisma", "public", "node_modules"] as const;

type RegistryExporter = Pick<ListeningReviewService, "exportRegistry">;

type ByteWriter = { write(bytes: Uint8Array): boolean };

export class ListeningReviewExportError extends Error {
  constructor(readonly code: "INVALID_ARGUMENT" | "DESTINATION_DENIED" | "DESTINATION_EXISTS" | "EXPORT_UNAVAILABLE") {
    super("Không thể xuất sổ đăng ký duyệt Listening.");
    this.name = "ListeningReviewExportError";
  }
}

function exportFailure(code: ListeningReviewExportError["code"]): never {
  throw new ListeningReviewExportError(code);
}

type ParsedArguments = {
  actorUserId: string;
  sessionId: string;
  outputPath: string | null;
};

export function parseListeningReviewRegistryExportArgs(args: readonly string[]): ParsedArguments {
  let actorUserId: string | null = null;
  let sessionId: string | null = null;
  let outputPath: string | null = null;
  for (let index = 0; index < args.length; index += 1) {
    const flag = args[index];
    if (flag !== "--actor-user-id" && flag !== "--session-id" && flag !== "--output") exportFailure("INVALID_ARGUMENT");
    const value = args[index + 1];
    if (typeof value !== "string" || value.length === 0) exportFailure("INVALID_ARGUMENT");
    index += 1;
    if (flag === "--actor-user-id") {
      if (actorUserId !== null || !OPAQUE_ID.test(value)) exportFailure("INVALID_ARGUMENT");
      actorUserId = value;
    } else if (flag === "--session-id") {
      if (sessionId !== null || !OPAQUE_ID.test(value)) exportFailure("INVALID_ARGUMENT");
      sessionId = value;
    } else {
      if (outputPath !== null) exportFailure("INVALID_ARGUMENT");
      outputPath = value;
    }
  }
  if (!actorUserId || !sessionId) exportFailure("INVALID_ARGUMENT");
  return { actorUserId, sessionId, outputPath };
}

async function canonicalDirectory(path: string): Promise<string> {
  try {
    return await realpath(path);
  } catch {
    return exportFailure("DESTINATION_DENIED");
  }
}

async function requireSafeDestination(workspaceRoot: string, requestedPath: string): Promise<{
  destination: string;
  requestedParent: string;
  canonicalParent: string;
}> {
  const workspace = await canonicalDirectory(workspaceRoot);
  const allowedParent = await canonicalDirectory(join(workspace, ...OUTPUT_ROOT_SEGMENTS));
  const requested = resolve(workspace, requestedPath);
  const filename = basename(requested);
  if (filename === "." || filename === ".." || !filename) exportFailure("DESTINATION_DENIED");
  const actualParent = await canonicalDirectory(dirname(requested));
  if (actualParent !== allowedParent) exportFailure("DESTINATION_DENIED");

  for (const protectedRoot of PROTECTED_ROOTS) {
    try {
      if (await realpath(join(workspace, protectedRoot)) === allowedParent) exportFailure("DESTINATION_DENIED");
    } catch {
      // A missing protected directory cannot be a current physical destination.
    }
  }
  return { destination: join(allowedParent, filename), requestedParent: dirname(requested), canonicalParent: allowedParent };
}

function temporaryPath(parent: string): string {
  return join(parent, `.listening-review-registry.tmp-${process.pid}-${randomBytes(16).toString("hex")}`);
}

async function exportWithBoundedFailure(
  service: RegistryExporter,
  input: { actorUserId: string; sessionId: string },
): Promise<Uint8Array> {
  try {
    const result = await service.exportRegistry(input);
    if (!(result.bytes instanceof Uint8Array)
      || !/^[a-f0-9]{64}$/i.test(result.sha256)
      || createHash("sha256").update(result.bytes).digest("hex") !== result.sha256.toLowerCase()) {
      return exportFailure("EXPORT_UNAVAILABLE");
    }
    return result.bytes;
  } catch {
    return exportFailure("EXPORT_UNAVAILABLE");
  }
}

export async function runListeningReviewRegistryExport(
  args: readonly string[],
  dependencies: {
    cwd: string;
    service: RegistryExporter;
    stdout: ByteWriter;
    beforeExport?: () => Promise<void>;
  },
): Promise<void> {
  const parsed = parseListeningReviewRegistryExportArgs(args);
  const input = { actorUserId: parsed.actorUserId, sessionId: parsed.sessionId };
  if (!parsed.outputPath) {
    dependencies.stdout.write(await exportWithBoundedFailure(dependencies.service, input));
    return;
  }

  const safeDestination = await requireSafeDestination(dependencies.cwd, parsed.outputPath);
  const temporary = temporaryPath(safeDestination.canonicalParent);
  let handle: Awaited<ReturnType<typeof open>> | null = null;
  let committed = false;
  try {
    try {
      handle = await open(temporary, "wx", 0o600);
    } catch {
      return exportFailure("EXPORT_UNAVAILABLE");
    }
    await dependencies.beforeExport?.();
    const bytes = await exportWithBoundedFailure(dependencies.service, input);
    if (await canonicalDirectory(safeDestination.requestedParent) !== safeDestination.canonicalParent) {
      return exportFailure("DESTINATION_DENIED");
    }
    await handle.writeFile(bytes);
    await handle.sync();
    await handle.close();
    handle = null;
    try {
      await link(temporary, safeDestination.destination);
    } catch (error: unknown) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "EEXIST") {
        return exportFailure("DESTINATION_EXISTS");
      }
      return exportFailure("EXPORT_UNAVAILABLE");
    }
    committed = true;
    await unlink(temporary);
  } catch (error) {
    if (error instanceof ListeningReviewExportError) throw error;
    return exportFailure("EXPORT_UNAVAILABLE");
  } finally {
    if (handle) await handle.close().catch(() => undefined);
    if (!committed) await unlink(temporary).catch(() => undefined);
  }
}

async function main(): Promise<void> {
  try {
    parseListeningReviewRegistryExportArgs(process.argv.slice(2));
    const { createListeningReviewService } = await import("@/lib/listening-review/service");
    await runListeningReviewRegistryExport(process.argv.slice(2), {
      cwd: process.cwd(),
      service: createListeningReviewService(),
      stdout: process.stdout,
    });
  } catch (error) {
    process.stderr.write(`${error instanceof ListeningReviewExportError ? error.message : "Không thể xuất sổ đăng ký duyệt Listening."}\n`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) void main();
