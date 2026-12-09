import "server-only";

import { prisma } from "@/lib/prisma";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";
import {
  projectListeningTranscriptReview,
  validateListeningMetadata,
} from "@/lib/questions/listening-contract";

export type ListeningTranscriptReviewDTO = {
  partLabel: string | null;
  languageTag: string;
  transcript: string;
};

type QueryDelegate = {
  findFirst(args: unknown): Promise<unknown>;
};

type ManyQueryDelegate = {
  findMany(args: unknown): Promise<unknown>;
};

export type ListeningTranscriptReviewDb = {
  submission: QueryDelegate;
  diagnosticAttempt: QueryDelegate;
  contestAttempt: QueryDelegate;
  question: ManyQueryDelegate;
  contestSection: ManyQueryDelegate;
};

type RecordedReference = {
  id: string;
  parentId: string;
};

type OrderedMetadata = {
  id: string;
  metadata: unknown;
};

type CanonicalDescriptor = {
  assetRef: string;
  fingerprint: string;
  review: ListeningTranscriptReviewDTO;
};

const LISTENING_TYPES = [
  "LISTENING_MCQ",
  "LISTENING_SHORT_ANSWER",
] as const;
const PRACTICE_COMPLETE_STATUSES = new Set([
  "ACCEPTED",
  "WRONG_ANSWER",
  "PARTIAL",
  "NEEDS_REVIEW",
]);
const DIAGNOSTIC_COMPLETE_STATUSES = new Set(["COMPLETED", "NEEDS_REVIEW"]);
const CONTEST_COMPLETE_STATUSES = new Set(["SUBMITTED", "LATE", "NEEDS_REVIEW"]);
const MAX_RECORDED_REFERENCES = 1_000;
const MAX_IDENTIFIER_LENGTH = 256;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function ownDataValue(value: unknown, key: string): unknown {
  if (!isRecord(value) && !Array.isArray(value)) return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  return descriptor && Object.hasOwn(descriptor, "value")
    ? descriptor.value
    : undefined;
}

function ownString(value: unknown, key: string): string | null {
  const candidate = ownDataValue(value, key);
  return typeof candidate === "string" ? candidate : null;
}

function identifier(value: unknown): string | null {
  return typeof value === "string" &&
    value.length > 0 &&
    value.length <= MAX_IDENTIFIER_LENGTH
    ? value
    : null;
}

function ownArray(value: unknown, key: string): unknown[] | null {
  const candidate = ownDataValue(value, key);
  return Array.isArray(candidate) && candidate.length <= MAX_RECORDED_REFERENCES
    ? candidate
    : null;
}

function isFinishedAt(value: unknown): boolean {
  return value instanceof Date && Number.isFinite(value.getTime());
}

function readAssetRef(metadata: unknown): string | null {
  const listening = ownDataValue(metadata, "listening");
  const audio = ownDataValue(listening, "audio");
  return ownString(audio, "assetRef");
}

function readCanonicalDescriptor(metadata: unknown): CanonicalDescriptor | null {
  if (validateListeningMetadata(metadata).length > 0) return null;
  const review = projectListeningTranscriptReview(metadata);
  if (!review) return null;

  const listening = ownDataValue(metadata, "listening");
  const audio = ownDataValue(listening, "audio");
  const transcript = ownDataValue(listening, "transcript");
  const attribution = ownDataValue(listening, "attribution");
  const rights = ownDataValue(listening, "rights");
  const assetRef = ownString(audio, "assetRef");
  if (!assetRef) return null;

  return {
    assetRef,
    fingerprint: JSON.stringify([
      1,
      review.partLabel,
      assetRef,
      ownDataValue(audio, "availability"),
      ownDataValue(audio, "mimeType"),
      ownDataValue(audio, "byteLength"),
      ownDataValue(audio, "durationMs"),
      review.transcript,
      review.languageTag,
      ownDataValue(transcript, "availabilityPolicy"),
      ownString(attribution, "displayText")?.trim(),
      ownDataValue(rights, "classification"),
      ownDataValue(rights, "evidenceRef"),
      ownDataValue(listening, "unavailableBehavior"),
    ]),
    review,
  };
}

function projectGroupedReviews(
  records: readonly OrderedMetadata[],
): ListeningTranscriptReviewDTO[] {
  const groups = new Map<string, {
    fingerprint: string | null;
    review: ListeningTranscriptReviewDTO | null;
    invalid: boolean;
  }>();

  for (const record of records) {
    const descriptor = readCanonicalDescriptor(record.metadata);
    const assetRef = descriptor?.assetRef ?? readAssetRef(record.metadata);
    if (!assetRef) continue;

    const existing = groups.get(assetRef);
    if (!descriptor) {
      if (existing) existing.invalid = true;
      else groups.set(assetRef, { fingerprint: null, review: null, invalid: true });
      continue;
    }

    if (!existing) {
      groups.set(assetRef, {
        fingerprint: descriptor.fingerprint,
        review: descriptor.review,
        invalid: false,
      });
      continue;
    }
    if (existing.fingerprint !== descriptor.fingerprint) existing.invalid = true;
  }

  return [...groups.values()].flatMap((group) =>
    !group.invalid && group.review ? [group.review] : [],
  );
}

function readQuestionIds(value: unknown): string[] | null {
  const questionIds = ownArray(value, "questionIds");
  if (!questionIds) return null;
  const output: string[] = [];
  const seen = new Set<string>();
  for (const candidate of questionIds) {
    const id = identifier(candidate);
    if (!id) return null;
    if (!seen.has(id)) {
      seen.add(id);
      output.push(id);
    }
  }
  return output;
}

function readResultReferences(
  entries: unknown[],
  parentKey: "problemId" | "sectionId",
): RecordedReference[] | null {
  const output: RecordedReference[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    const parentId = identifier(ownDataValue(entry, parentKey));
    const results = ownArray(entry, "results");
    if (!parentId || !results) return null;
    for (const result of results) {
      const id = identifier(ownDataValue(result, "questionId"));
      if (!id) return null;
      const key = `${parentId}\0${id}`;
      if (!seen.has(key)) {
        seen.add(key);
        output.push({ id, parentId });
      }
    }
  }
  return output;
}

function readContestReferences(value: unknown): {
  problems: RecordedReference[];
  sections: RecordedReference[];
} | null {
  if (!isRecord(value)) return null;
  const version = ownDataValue(value, "version");
  if (version !== undefined && version !== 1) return null;
  const problems = ownArray(value, "problems");
  const sections = ownArray(value, "sectionResults");
  if (!problems || !sections) return null;
  const problemReferences = readResultReferences(problems, "problemId");
  const sectionReferences = readResultReferences(sections, "sectionId");
  return problemReferences && sectionReferences
    ? { problems: problemReferences, sections: sectionReferences }
    : null;
}

function orderedVisibleProblemQuestions(
  rowsValue: unknown,
  references: readonly RecordedReference[],
  problemStatus: "PUBLISHED" | "ARCHIVED" = "PUBLISHED",
): OrderedMetadata[] {
  if (!Array.isArray(rowsValue)) return [];
  const rows = new Map<string, OrderedMetadata>();
  for (const row of rowsValue) {
    const id = identifier(ownDataValue(row, "id"));
    const problemId = identifier(ownDataValue(row, "problemId"));
    const type = ownDataValue(row, "type");
    const problem = ownDataValue(row, "problem");
    const questionStatus = ownDataValue(row, "contentStatus");
    if (
      !id ||
      !problemId ||
      !LISTENING_TYPES.includes(type as (typeof LISTENING_TYPES)[number]) ||
      (questionStatus !== "PUBLISHED" && !(problemStatus === "ARCHIVED" && questionStatus === "ARCHIVED")) ||
      ownDataValue(problem, "contentStatus") !== problemStatus
    ) continue;
    rows.set(`${problemId}\0${id}`, { id, metadata: ownDataValue(row, "metadata") });
  }
  return references.flatMap((reference) => {
    const row = rows.get(`${reference.parentId}\0${reference.id}`);
    return row ? [row] : [];
  });
}

function orderedContestSections(
  rowsValue: unknown,
  references: readonly RecordedReference[],
  contestId: string,
): OrderedMetadata[] {
  if (!Array.isArray(rowsValue)) return [];
  const recordedBySection = new Map<string, Set<string>>();
  for (const reference of references) {
    const ids = recordedBySection.get(reference.parentId);
    if (ids) ids.add(reference.id);
    else recordedBySection.set(reference.parentId, new Set([reference.id]));
  }
  const rows = new Map<string, OrderedMetadata>();
  for (const row of rowsValue) {
    const id = identifier(ownDataValue(row, "id"));
    const questions = ownArray(row, "questions");
    if (
      !id ||
      ownDataValue(row, "contestId") !== contestId ||
      !questions
    ) continue;
    const recordedIds = recordedBySection.get(id);
    const hasRecordedListeningQuestion = questions.some((question) => {
      const questionId = identifier(ownDataValue(question, "id"));
      const type = ownDataValue(question, "type");
      return Boolean(
        questionId &&
        recordedIds?.has(questionId) &&
        LISTENING_TYPES.includes(type as (typeof LISTENING_TYPES)[number]),
      );
    });
    if (hasRecordedListeningQuestion) {
      rows.set(id, { id, metadata: ownDataValue(row, "metadata") });
    }
  }
  const emitted = new Set<string>();
  return references.flatMap((reference) => {
    if (emitted.has(reference.parentId)) return [];
    const row = rows.get(reference.parentId);
    if (!row) return [];
    emitted.add(reference.parentId);
    return [row];
  });
}

function groupReferences(references: readonly RecordedReference[]) {
  const groups = new Map<string, string[]>();
  for (const reference of references) {
    const ids = groups.get(reference.parentId);
    if (ids) ids.push(reference.id);
    else groups.set(reference.parentId, [reference.id]);
  }
  return [...groups.entries()].map(([parentId, ids]) => ({ parentId, ids }));
}

const problemQuestionSelect = {
  id: true,
  problemId: true,
  type: true,
  contentStatus: true,
  metadata: true,
  problem: { select: { contentStatus: true } },
} as const;

function contestSectionQuery(references: readonly RecordedReference[], contestId: string) {
  const groups = groupReferences(references);
  const questionIds = references.map((reference) => reference.id);
  return {
    where: {
      contestId,
      OR: groups.map(({ parentId, ids }) => ({
        id: parentId,
        questions: {
          some: {
            id: { in: ids },
            type: { in: [...LISTENING_TYPES] },
          },
        },
      })),
    },
    select: {
      id: true,
      contestId: true,
      skillType: true,
      metadata: true,
      questions: {
        where: {
          id: { in: questionIds },
          type: { in: [...LISTENING_TYPES] },
        },
        select: { id: true, type: true },
      },
    },
  } as const;
}

function database(db?: ListeningTranscriptReviewDb): ListeningTranscriptReviewDb {
  return db ?? (prisma as unknown as ListeningTranscriptReviewDb);
}

export async function getPracticeListeningTranscriptReviews(
  input: { submissionId: string; userId: string; archivedPractice?: boolean },
  db?: ListeningTranscriptReviewDb,
): Promise<ListeningTranscriptReviewDTO[]> {
  if (!isListeningLearnerEnabled()) return [];
  const client = database(db);
  if (!identifier(input.submissionId) || !identifier(input.userId)) return [];
  const submission = await client.submission.findFirst({
    where: {
      id: input.submissionId, userId: input.userId,
      ...(input.archivedPractice ? {
        mode: { in: ["SINGLE_PROBLEM", "RANDOM_PRACTICE"] },
        problem: { contentStatus: "ARCHIVED" },
      } : {}),
    },
    select: {
      status: true,
      problemId: true,
      submissionAnswers: {
        select: { questionId: true },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      },
    },
  });
  const status = ownDataValue(submission, "status");
  const problemId = identifier(ownDataValue(submission, "problemId"));
  const submissionAnswers = ownArray(submission, "submissionAnswers");
  if (!PRACTICE_COMPLETE_STATUSES.has(status as string) || !problemId || !submissionAnswers) {
    return [];
  }
  const questionIds = readQuestionIds({
    questionIds: submissionAnswers.map((answer) => ownDataValue(answer, "questionId")),
  });
  if (!questionIds?.length) return [];

  const problemStatus = input.archivedPractice ? "ARCHIVED" : "PUBLISHED";
  const rows = await client.question.findMany({
    where: {
      id: { in: questionIds },
      problemId,
      type: { in: [...LISTENING_TYPES] },
      contentStatus: input.archivedPractice ? { in: ["PUBLISHED", "ARCHIVED"] } : "PUBLISHED",
      problem: { contentStatus: problemStatus },
    },
    select: problemQuestionSelect,
  });
  return projectGroupedReviews(orderedVisibleProblemQuestions(
    rows,
    questionIds.map((id) => ({ id, parentId: problemId })),
    problemStatus,
  ));
}

export async function getDiagnosticListeningTranscriptReviews(
  input: { attemptId: string; userId: string },
  db?: ListeningTranscriptReviewDb,
): Promise<ListeningTranscriptReviewDTO[]> {
  if (!isListeningLearnerEnabled()) return [];
  const client = database(db);
  if (!identifier(input.attemptId) || !identifier(input.userId)) return [];
  const attempt = await client.diagnosticAttempt.findFirst({
    where: { id: input.attemptId, userId: input.userId },
    select: {
      status: true,
      completedAt: true,
      recommendationJson: true,
    },
  });
  const status = ownDataValue(attempt, "status");
  const questionIds = readQuestionIds(ownDataValue(attempt, "recommendationJson"));
  if (
    !DIAGNOSTIC_COMPLETE_STATUSES.has(status as string) ||
    !isFinishedAt(ownDataValue(attempt, "completedAt")) ||
    !questionIds?.length
  ) return [];

  const rows = await client.question.findMany({
    where: {
      id: { in: questionIds },
      type: { in: [...LISTENING_TYPES] },
      contentStatus: "PUBLISHED",
      problem: { contentStatus: "PUBLISHED" },
    },
    select: problemQuestionSelect,
  });
  const parentById = new Map<string, string>();
  if (Array.isArray(rows)) {
    for (const row of rows) {
      const id = identifier(ownDataValue(row, "id"));
      const problemId = identifier(ownDataValue(row, "problemId"));
      if (id && problemId) parentById.set(id, problemId);
    }
  }
  const references = questionIds.flatMap((id) => {
    const parentId = parentById.get(id);
    return parentId ? [{ id, parentId }] : [];
  });
  return projectGroupedReviews(orderedVisibleProblemQuestions(rows, references));
}

export async function getContestListeningTranscriptReviews(
  input: { attemptId: string; contestId: string; userId: string },
  db?: ListeningTranscriptReviewDb,
): Promise<ListeningTranscriptReviewDTO[]> {
  if (!isListeningLearnerEnabled()) return [];
  const client = database(db);
  if (!identifier(input.attemptId) || !identifier(input.contestId) || !identifier(input.userId)) {
    return [];
  }
  const attempt = await client.contestAttempt.findFirst({
    where: {
      id: input.attemptId,
      contestId: input.contestId,
      userId: input.userId,
    },
    select: { status: true, submittedAt: true, answersJson: true },
  });
  const status = ownDataValue(attempt, "status");
  const references = readContestReferences(ownDataValue(attempt, "answersJson"));
  if (
    !CONTEST_COMPLETE_STATUSES.has(status as string) ||
    !isFinishedAt(ownDataValue(attempt, "submittedAt")) ||
    !references
  ) return [];

  const problemGroups = groupReferences(references.problems);
  const problemRows = references.problems.length
    ? await client.question.findMany({
        where: {
          OR: problemGroups.map(({ parentId, ids }) => ({
            id: { in: ids },
            problemId: parentId,
          })),
          type: { in: [...LISTENING_TYPES] },
          contentStatus: "PUBLISHED",
          problem: { contentStatus: "PUBLISHED" },
        },
        select: problemQuestionSelect,
      })
    : [];
  const sectionRows = references.sections.length
    ? await client.contestSection.findMany(
        contestSectionQuery(references.sections, input.contestId),
      )
    : [];

  return projectGroupedReviews([
    ...orderedVisibleProblemQuestions(problemRows, references.problems),
    ...orderedContestSections(sectionRows, references.sections, input.contestId),
  ]);
}
