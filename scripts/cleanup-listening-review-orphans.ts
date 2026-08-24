import { prisma } from "@/lib/prisma";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_REPORTED_IDS = 100;

export class ListeningReviewRetentionError extends Error {
  constructor() {
    super("Không thể lập báo cáo lưu giữ Listening.");
    this.name = "ListeningReviewRetentionError";
  }
}

export function parseListeningReviewRetentionArgs(args: readonly string[]): { mode: "DRY_RUN" } {
  if (args.length === 0 || (args.length === 1 && args[0] === "--dry-run")) return { mode: "DRY_RUN" };
  throw new ListeningReviewRetentionError();
}

export type ListeningReviewRetentionRecord = {
  id: string;
  kind: "UNBOUND_UPLOAD" | "EVIDENCE_REF";
  sessionState: "DRAFT" | "IN_REVIEW" | "READY_FOR_SIGN_OFF" | "FINALIZED" | "VOID";
  retentionStatus: "ACTIVE" | "PURGED";
  createdAt: Date;
  verifiedAt: Date | null;
  terminalAt: Date | null;
  hasSubmittedEvidence: boolean;
};

export type ListeningReviewRetentionSelection = {
  orphanUploadIds: readonly string[];
  terminalEvidenceIds: readonly string[];
};

function validDate(value: Date | null): value is Date {
  return value instanceof Date && Number.isFinite(value.valueOf());
}

function calendarMonthsOffset(reference: Date, months: number): Date {
  if (!validDate(reference) || !Number.isSafeInteger(months)) throw new Error("Invalid calendar cutoff.");
  const targetMonth = reference.getUTCFullYear() * 12 + reference.getUTCMonth() + months;
  const year = Math.floor(targetMonth / 12);
  const month = ((targetMonth % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(
    year,
    month,
    Math.min(reference.getUTCDate(), lastDay),
    reference.getUTCHours(),
    reference.getUTCMinutes(),
    reference.getUTCSeconds(),
    reference.getUTCMilliseconds(),
  ));
}

export function calendarMonthsAfter(reference: Date, months: number): Date {
  if (!Number.isSafeInteger(months) || months < 0) throw new Error("Invalid calendar cutoff.");
  return calendarMonthsOffset(reference, months);
}

export function calendarMonthsAgo(reference: Date, months: number): Date {
  if (!Number.isSafeInteger(months) || months < 0) throw new Error("Invalid calendar cutoff.");
  return calendarMonthsOffset(reference, -months);
}

function boundedSortedIds(ids: readonly string[]): readonly string[] {
  return [...new Set(ids)].sort((left, right) => left.localeCompare(right, "en")).slice(0, MAX_REPORTED_IDS);
}

export function selectListeningReviewRetentionCandidates(
  records: readonly ListeningReviewRetentionRecord[],
  now: Date,
): ListeningReviewRetentionSelection {
  if (!validDate(now)) throw new Error("Invalid current time.");
  const orphanCutoff = now.valueOf() - DAY_MS;
  const orphanUploadIds: string[] = [];
  const terminalEvidenceIds: string[] = [];
  for (const record of records) {
    if (!record || typeof record.id !== "string" || record.id.length === 0 || record.retentionStatus !== "ACTIVE" || !validDate(record.createdAt)) continue;
    if (record.kind === "UNBOUND_UPLOAD") {
      if (!record.hasSubmittedEvidence && record.createdAt.valueOf() <= orphanCutoff) orphanUploadIds.push(record.id);
      continue;
    }
    if (record.kind !== "EVIDENCE_REF" || !record.hasSubmittedEvidence
      || (record.sessionState !== "FINALIZED" && record.sessionState !== "VOID")
      || !validDate(record.verifiedAt) || !validDate(record.terminalAt)) continue;
    const eligibleAt = calendarMonthsAfter(
      new Date(Math.max(record.verifiedAt.valueOf(), record.terminalAt.valueOf())),
      12,
    );
    if (now.valueOf() >= eligibleAt.valueOf()) terminalEvidenceIds.push(record.id);
  }
  return { orphanUploadIds: boundedSortedIds(orphanUploadIds), terminalEvidenceIds: boundedSortedIds(terminalEvidenceIds) };
}

export async function runListeningReviewRetentionDryRun(dependencies: {
  now: Date;
  loadCandidates: () => Promise<readonly ListeningReviewRetentionRecord[]>;
  stdout: { write(text: string): boolean };
  store?: { delete: (...args: never[]) => unknown };
}): Promise<ListeningReviewRetentionSelection> {
  const selection = selectListeningReviewRetentionCandidates(await dependencies.loadCandidates(), dependencies.now);
  dependencies.stdout.write([
    "mode=DRY_RUN",
    `orphanUploadCount=${selection.orphanUploadIds.length}`,
    `terminalEvidenceCount=${selection.terminalEvidenceIds.length}`,
    `orphanUploadIds=${selection.orphanUploadIds.join(",")}`,
    `terminalEvidenceIds=${selection.terminalEvidenceIds.join(",")}`,
    "",
  ].join("\n"));
  return selection;
}

async function loadCandidates(): Promise<readonly ListeningReviewRetentionRecord[]> {
  const uploads = await prisma.listeningEvidenceUpload.findMany({
    select: {
      id: true,
      createdAt: true,
      verifiedAt: true,
      retentionStatus: true,
      session: { select: { state: true, finalizedAt: true, voidedAt: true } },
      evidenceRefs: { select: { id: true, retentionStatus: true } },
    },
    orderBy: { id: "asc" },
  });
  return uploads.flatMap((upload): ListeningReviewRetentionRecord[] => {
    const sessionState = upload.session.state;
    const terminalAt = sessionState === "FINALIZED" ? upload.session.finalizedAt : sessionState === "VOID" ? upload.session.voidedAt : null;
    if (upload.evidenceRefs.length === 0) return [{
      id: upload.id,
      kind: "UNBOUND_UPLOAD" as const,
      sessionState,
      retentionStatus: upload.retentionStatus,
      createdAt: upload.createdAt,
      verifiedAt: upload.verifiedAt,
      terminalAt,
      hasSubmittedEvidence: false,
    }];
    return upload.evidenceRefs.map((reference) => ({
      id: reference.id,
      kind: "EVIDENCE_REF" as const,
      sessionState,
      retentionStatus: reference.retentionStatus,
      createdAt: upload.createdAt,
      verifiedAt: upload.verifiedAt,
      terminalAt,
      hasSubmittedEvidence: true,
    }));
  });
}

if (process.argv[1]?.endsWith("cleanup-listening-review-orphans.ts")) {
  const args = process.argv.slice(2);
  void Promise.resolve().then(async () => {
    parseListeningReviewRetentionArgs(args);
    return runListeningReviewRetentionDryRun({ now: new Date(), loadCandidates, stdout: process.stdout });
  }).catch(() => {
    process.stderr.write("Không thể lập báo cáo lưu giữ Listening.\n");
    process.exitCode = 1;
  });
}
