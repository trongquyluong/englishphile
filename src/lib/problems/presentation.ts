import type { Difficulty, QuestionType, SkillType } from "@prisma/client";
import { difficultyLabels, questionTypeLabels, skillLabels } from "@/lib/labels";

const INTERNAL_SOURCE_PATTERNS = [
  /^manual$/i,
  /^(?:englishphile\s+)?xl\s*\d{3}\b/i,
  /\bopening\s+launch\b/i,
  /\blaunch\s+batch\b/i,
  /\bbatch\b/i,
  /\bcontent\s+pack\b/i,
  /\bpilot\s+pack\b/i,
  /\bimport(?:ed)?\b/i,
  /\bseed(?:ed)?\b/i,
  /\bsample\b/i,
  /\btest\s+pack\b/i,
  /^pack[\s_-]*\d+/i,
];

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function uniqueNonEmpty(values: Array<string | null | undefined>) {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const trimmed = value?.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

/**
 * Pick one learner-useful problem type label from skillType/questionType
 * so ProblemHeader never repeats near-identical badges like "Guided Cloze" twice.
 */
export function getProblemDisplayTypeLabel(
  skillType: SkillType,
  questionType?: QuestionType | null,
): string {
  if (skillType === "USE_OF_ENGLISH") {
    if (questionType && questionType !== "MCQ" && questionType !== "SHORT_ANSWER") {
      return questionTypeLabels[questionType];
    }
    return skillLabels.USE_OF_ENGLISH;
  }

  if (skillType === "SENTENCE_TRANSFORMATION" && questionType === "SHORT_ANSWER") {
    return "Dựng câu từ gợi ý";
  }

  if (skillType === "LISTENING") {
    if (questionType === "LISTENING_MCQ" || questionType === "LISTENING_SHORT_ANSWER") {
      return questionTypeLabels[questionType];
    }
    return skillLabels.LISTENING;
  }

  return skillLabels[skillType];
}

/**
 * Strip an imported leading prefix only when it repeats BOTH the problem type
 * and difficulty (e.g. "Guided Cloze · HSG: The public archive's private shortlist").
 * Stored database titles remain untouched.
 */
export function formatProblemDisplayTitle(input: {
  title: string;
  skillType: SkillType;
  questionType?: QuestionType | null;
  difficulty: Difficulty;
}): string {
  const raw = input.title.trim();
  if (!raw) return raw;

  const typeAliases = uniqueNonEmpty([
    getProblemDisplayTypeLabel(input.skillType, input.questionType),
    skillLabels[input.skillType],
    input.questionType ? questionTypeLabels[input.questionType] : null,
  ]);
  const difficultyAliases = uniqueNonEmpty([
    difficultyLabels[input.difficulty],
    input.difficulty,
    input.difficulty === "CHUYEN" ? "Chuyen" : null,
  ]);

  const typePattern = typeAliases.map(escapeRegExp).join("|");
  const diffPattern = difficultyAliases.map(escapeRegExp).join("|");
  const pairSeparator = String.raw`(?:\s*[·•\-–—|/:]\s*|\s+)`;
  const wrappedDiff = String.raw`(?:[\(\[]\s*(?:${diffPattern})\s*[\)\]]|(?:${diffPattern}))`;
  const wrappedType = String.raw`(?:[\(\[]\s*(?:${typePattern})\s*[\)\]]|(?:${typePattern}))`;
  const endSeparator = String.raw`\s*[:\-–—·•|]\s*`;

  const patterns = [
    new RegExp(`^${wrappedType}${pairSeparator}${wrappedDiff}${endSeparator}(.+)$`, "i"),
    new RegExp(`^${wrappedDiff}${pairSeparator}${wrappedType}${endSeparator}(.+)$`, "i"),
  ];

  for (const pattern of patterns) {
    const match = pattern.exec(raw);
    const cleaned = match?.[1]?.trim();
    if (cleaned && cleaned.length > 0) {
      return cleaned;
    }
  }

  return raw;
}

/**
 * Return a publishable attribution label only for real external/editorial sources,
 * hiding internal import batch names (e.g. "Opening Launch Batch") and "Manual".
 */
export function getPublicSourceAttribution(
  sourceCollection: { name: string } | null | undefined,
): string | null {
  const name = sourceCollection?.name?.trim();
  if (!name) return null;
  if (INTERNAL_SOURCE_PATTERNS.some((pattern) => pattern.test(name))) {
    return null;
  }
  return name;
}
