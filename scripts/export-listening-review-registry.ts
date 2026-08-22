import { createHash, randomBytes } from "node:crypto";
import * as nodeFileSystem from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import type { ListeningReviewService } from "@/lib/listening-review/service";

const OPAQUE_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
const OUTPUT_ROOT_SEGMENTS = [".local", "listening-review-exports"] as const;
const PROTECTED_ROOTS = [".git", "src", "docs", "content-packs", "prisma", "public", "node_modules"] as const;

type RegistryExporter = Pick<ListeningReviewService, "exportRegistry">;

type ByteWriter = { write(bytes: Uint8Array): boolean };
type ExportFileSystem = Pick<typeof nodeFileSystem, "link" | "lstat" | "open" | "realpath" | "unlink">;
const HELP_TEXT = "Cách dùng: review:listening:export --actor-user-id <id> --session-id <id> [--output <tệp>]\n";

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

function isHelpRequest(args: readonly string[]): boolean {
  return args.length === 1 && args[0] === "--help";
}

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

function hasCode(error: unknown, code: string): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}

function isSameOrDescendant(candidate: string, root: string): boolean {
  const pathFromRoot = relative(root, candidate);
  return pathFromRoot.length === 0
    || (!pathFromRoot.startsWith(`..${sep}`) && pathFromRoot !== ".." && !isAbsolute(pathFromRoot));
}

async function canonicalDirectory(fileSystem: ExportFileSystem, path: string): Promise<string> {
  try {
    return await fileSystem.realpath(path);
  } catch {
    return exportFailure("DESTINATION_DENIED");
  }
}

async function requireSafeDestination(fileSystem: ExportFileSystem, workspaceRoot: string, requestedPath: string): Promise<{
  destination: string;
  requestedParent: string;
  canonicalParent: string;
}> {
  const workspace = await canonicalDirectory(fileSystem, workspaceRoot);
  const allowedParent = await canonicalDirectory(fileSystem, join(workspace, ...OUTPUT_ROOT_SEGMENTS));
  const requested = resolve(workspace, requestedPath);
  const filename = basename(requested);
  if (filename === "." || filename === ".." || !filename) exportFailure("DESTINATION_DENIED");
  const actualParent = await canonicalDirectory(fileSystem, dirname(requested));
  if (actualParent !== allowedParent) exportFailure("DESTINATION_DENIED");

  for (const protectedRoot of PROTECTED_ROOTS) {
    try {
      const protectedPath = await fileSystem.realpath(join(workspace, protectedRoot));
      if (isSameOrDescendant(allowedParent, protectedPath)) exportFailure("DESTINATION_DENIED");
    } catch (error) {
      if (!hasCode(error, "ENOENT")) exportFailure("DESTINATION_DENIED");
    }
  }
  return { destination: join(allowedParent, filename), requestedParent: dirname(requested), canonicalParent: allowedParent };
}

async function removeWithRetry(fileSystem: ExportFileSystem, path: string): Promise<boolean> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await fileSystem.unlink(path);
      return true;
    } catch (error) {
      if (hasCode(error, "ENOENT")) return true;
    }
  }
  return false;
}

type FileIdentity = { device: string; inode: string };

function identityOf(stats: { dev: number; ino: number }): FileIdentity | null {
  return Number.isFinite(stats.dev) && Number.isFinite(stats.ino)
    ? { device: String(stats.dev), inode: String(stats.ino) }
    : null;
}

async function removeDestinationIfOwned(
  fileSystem: ExportFileSystem,
  destination: string,
  temporaryIdentity: FileIdentity | null,
): Promise<boolean> {
  if (!temporaryIdentity) return false;
  try {
    const destinationIdentity = identityOf(await fileSystem.lstat(destination));
    if (!destinationIdentity
      || destinationIdentity.device !== temporaryIdentity.device
      || destinationIdentity.inode !== temporaryIdentity.inode) return true;
  } catch (error) {
    return hasCode(error, "ENOENT");
  }
  return removeWithRetry(fileSystem, destination);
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
    fileSystem?: ExportFileSystem;
  },
): Promise<void> {
  if (isHelpRequest(args)) {
    dependencies.stdout.write(new TextEncoder().encode(HELP_TEXT));
    return;
  }
  const parsed = parseListeningReviewRegistryExportArgs(args);
  const input = { actorUserId: parsed.actorUserId, sessionId: parsed.sessionId };
  if (!parsed.outputPath) {
    dependencies.stdout.write(await exportWithBoundedFailure(dependencies.service, input));
    return;
  }

  const fileSystem = dependencies.fileSystem ?? nodeFileSystem;
  const safeDestination = await requireSafeDestination(fileSystem, dependencies.cwd, parsed.outputPath);
  const temporary = temporaryPath(safeDestination.canonicalParent);
  let handle: Awaited<ReturnType<typeof nodeFileSystem.open>> | null = null;
  let destinationCreated = false;
  let succeeded = false;
  let temporaryIdentity: FileIdentity | null = null;
  try {
    try {
      handle = await fileSystem.open(temporary, "wx", 0o600);
    } catch {
      return exportFailure("EXPORT_UNAVAILABLE");
    }
    await dependencies.beforeExport?.();
    const bytes = await exportWithBoundedFailure(dependencies.service, input);
    if (await canonicalDirectory(fileSystem, safeDestination.requestedParent) !== safeDestination.canonicalParent) {
      return exportFailure("DESTINATION_DENIED");
    }
    await handle.writeFile(bytes);
    await handle.sync();
    temporaryIdentity = identityOf(await handle.stat());
    if (!temporaryIdentity) return exportFailure("EXPORT_UNAVAILABLE");
    await handle.close();
    handle = null;
    try {
      await fileSystem.link(temporary, safeDestination.destination);
    } catch (error: unknown) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "EEXIST") {
        return exportFailure("DESTINATION_EXISTS");
      }
      return exportFailure("EXPORT_UNAVAILABLE");
    }
    destinationCreated = true;
    try {
      await fileSystem.unlink(temporary);
    } catch {
      return exportFailure("EXPORT_UNAVAILABLE");
    }
    succeeded = true;
  } catch (error) {
    if (handle) await handle.close().catch(() => undefined);
    handle = null;
    const destinationRemoved = !destinationCreated || await removeDestinationIfOwned(
      fileSystem,
      safeDestination.destination,
      temporaryIdentity,
    );
    const temporaryRemoved = await removeWithRetry(fileSystem, temporary);
    if (!destinationRemoved || !temporaryRemoved) return exportFailure("EXPORT_UNAVAILABLE");
    if (error instanceof ListeningReviewExportError) throw error;
    return exportFailure("EXPORT_UNAVAILABLE");
  } finally {
    if (handle) await handle.close().catch(() => undefined);
    if (!succeeded && !destinationCreated) await removeWithRetry(fileSystem, temporary);
  }
}

async function main(): Promise<void> {
  try {
    const args = process.argv.slice(2);
    if (isHelpRequest(args)) {
      process.stdout.write(HELP_TEXT);
      return;
    }
    parseListeningReviewRegistryExportArgs(args);
    const service = (await import("@/lib/listening-review/service")).createListeningReviewService();
    await runListeningReviewRegistryExport(args, {
      cwd: process.cwd(),
      service,
      stdout: process.stdout,
    });
  } catch (error) {
    process.stderr.write(`${error instanceof ListeningReviewExportError ? error.message : "Không thể xuất sổ đăng ký duyệt Listening."}\n`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) void main();
