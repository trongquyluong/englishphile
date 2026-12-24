import "server-only";

import { createHash } from "node:crypto";
import { scrubContestAttribution } from "@/lib/gym/contest-projection";
import type { MockPaper } from "@/lib/timed-mock/paper";

export function explanationContent(
  paperSlug: string,
  section: MockPaper["sections"][number],
  index: number,
  attribution: string[],
) {
  const question = section.questions[index];
  if (!question || (question.type !== "choice" && question.type !== "text") || question.unscored) return null;

  const clean = (text: string) => scrubContestAttribution(text, { attribution }).trim();
  const group = section.subjectGroups?.find(({ first, last }) => index + 1 >= first && index + 1 <= last);
  const passage = [...new Set([
    section.passage, section.supplementalPassage, group?.passage, section.transcript,
    question.type === "choice" ? question.material : section.numberedLines?.[index + 1],
  ].flatMap(text => text ? [clean(text)] : []).filter(Boolean))].join("\n\n");
  const base = {
    prompt: clean(question.prompt),
    instructions: [section.instructions, group?.instructions].filter((text): text is string => Boolean(text)).map(clean).filter(Boolean),
    passage,
  };
  if (!base.prompt) return null;

  const prompt = question.type === "choice" ? {
    ...base,
    type: question.type,
    choices: (section.sharedOptions ?? question.choices).map(({ id, text }) => ({ id, text: clean(text) })),
    key: question.acceptedKeys ?? (question.key ? [question.key] : []),
  } : {
    ...base,
    type: question.type,
    variants: question.variants.map(clean).filter(Boolean),
    gap: question.gap && { prefix: clean(question.gap.prefix), suffix: clean(question.gap.suffix) },
    wordBank: section.wordBank?.map(({ label, words }) => ({ label: clean(label), words: words.map(clean) })),
    requiredWord: question.requiredWord && clean(question.requiredWord),
    wordLimit: question.wordLimit,
    minWords: question.minWords,
  };
  if (prompt.type === "choice" ? !prompt.key.length || prompt.choices.some(({ text }) => !text) : !prompt.variants.length) return null;

  return {
    paperSlug, sectionId: section.id, questionId: question.id, locale: "vi",
    contentHash: createHash("sha256").update(JSON.stringify(prompt)).digest("hex"),
    prompt,
  };
}

export type ExplanationContent = NonNullable<ReturnType<typeof explanationContent>>;

export function wrongExplanationChoiceIds(prompt: ExplanationContent["prompt"]) {
  return prompt.type === "choice" ? prompt.choices.flatMap(({ id }) => prompt.key.includes(id) ? [] : [id]) : [];
}
