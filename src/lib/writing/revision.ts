import type { WritingGradeResult } from "@/lib/writing-grader-shared";
import type { RevisionScore } from "./text-diff";

export const mockRevisionPrefix = "mock-revision:";

export const gymWritingCriteria = [
  { key: "content", label: "Nội dung" },
  { key: "organization", label: "Bố cục" },
  { key: "language", label: "Ngôn ngữ" },
  { key: "mechanics", label: "Chính tả & trình bày" },
] as const;

export function gymRevisionScore(result: WritingGradeResult, essayText: string): RevisionScore {
  return {
    essayText, totalScore: result.totalScore, maxScore: result.maxScore,
    criteria: gymWritingCriteria.map(({ key, label }) => ({ ...result.criteria[key], id: key, label })),
  };
}

export function isWritingSubmissionId(id: unknown): id is string {
  return typeof id === "string" && /^[a-zA-Z0-9_-]{1,256}$/.test(id);
}

export function readRevisedFrom(value: unknown) {
  if (value && typeof value === "object" && "revision" in value) {
    const revision = value.revision;
    if (revision && typeof revision === "object" && "version" in revision && revision.version === 1 &&
      "revisedFromId" in revision && isWritingSubmissionId(revision.revisedFromId)) return revision.revisedFromId;
  }
}

export function gymRevisionHref(prompt: string, revise: string) {
  return "/gym/writing/grader?" + new URLSearchParams({ prompt, revise });
}

export function gymWritingResultHref(prompt: string, writingSubmission: string) {
  return "/gym/writing/grader?" + new URLSearchParams({ prompt, writingSubmission }) + "#writing-grade-result";
}

export function mockWritingReviewHref(slug: string, attemptId: string, query: Record<string, string>) {
  return `/contests/${encodeURIComponent(slug)}/mock/review/${encodeURIComponent(attemptId)}?` + new URLSearchParams(query);
}
