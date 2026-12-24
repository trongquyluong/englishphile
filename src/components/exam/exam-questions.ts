import type { AnswerMap, Option } from "@/lib/problem-types";

export type ExamQuestion = { id: string; number: number; prompt?: string | null; options?: Option[]; formatted?: boolean };
export type ExamPassage = { text: string; questionIds: string[]; formatted?: boolean };

export function isAnswered(answer: unknown): boolean {
  if (answer && typeof answer === "object") {
    return Object.values(answer).some((value) => String(value ?? "").trim().length > 0);
  }
  return String(answer ?? "").trim().length > 0;
}

const gapPrompt = /^\s*(?:gap\s*)?\[(\d+)\]\s*[.):]?\s*$/i;

export function questionNumber(prompt: string | null | undefined, fallback: number) {
  return Number(prompt?.match(gapPrompt)?.[1]) || fallback;
}

export function collectPassages(questions: { id: string; type?: string; passage?: string | null }[]) {
  const passages = new Map<string, string[]>();
  for (const question of questions) {
    if (question.type === "LISTENING_MCQ" || question.type === "LISTENING_SHORT_ANSWER") continue;
    const text = question.passage?.trim();
    if (!text) continue;
    const ids = passages.get(text) ?? [];
    ids.push(question.id);
    passages.set(text, ids);
  }
  return [...passages].map(([text, questionIds]) => ({ text, questionIds }));
}

export function isGapPrompt(prompt: string | null | undefined) {
  return gapPrompt.test(prompt ?? "");
}

function stripLabelPunctuation(text: string) {
  return text.trim().replace(/[.)]+$/, "").trim();
}

export function optionDisplay(option: Option) {
  const text = option.text.trim();
  const label = stripLabelPunctuation(option.id) || option.id.trim();
  const labelOnly = !text || stripLabelPunctuation(text).toLowerCase() === label.toLowerCase();
  return { ...option, display: labelOnly ? label : text, labelOnly };
}

export function optionLayout(options: ReturnType<typeof optionDisplay>[]) {
  const length = Math.max(0, ...options.map((option) => Array.from(option.display).length));
  return length <= 4 ? "token" : length <= 18 ? "phrase" : "list";
}

function tokenPool(options: Option[] | undefined) {
  if (!options || options.length < 2) return "";
  const display = options.map(optionDisplay);
  if (optionLayout(display) !== "token") return "";
  return JSON.stringify(display.map(({ id, display }) => JSON.stringify([id, display.toLowerCase()])).sort());
}

export function usedOptions(question: ExamQuestion, siblings: ExamQuestion[], answers: AnswerMap) {
  const pool = tokenPool(question.options);
  const used = new Map<string, number[]>();
  if (!pool || isAnswered(answers[question.id])) return used;
  for (const sibling of siblings) {
    const answer = answers[sibling.id];
    if (sibling.id === question.id || typeof answer !== "string" || tokenPool(sibling.options) !== pool) continue;
    const numbers = used.get(answer) ?? [];
    numbers.push(sibling.number);
    used.set(answer, numbers);
  }
  return used;
}

export function splitRemovedParagraphs(text: string) {
  const heading = [...text.matchAll(/^[ \t]*Removed paragraphs(?:[ \t]*\(A[ \t]*[-–—][ \t]*([B-Z])\))?[ \t]*:?[ \t]*\r?$/gim)];
  if (heading.length !== 1 || !heading[0].index) return null;
  const start = heading[0].index;
  const passage = text.slice(0, start).trimEnd();
  const removed = text.slice(start).trimStart();
  const paragraphText = text.slice(start + heading[0][0].length);
  const entries = [...paragraphText.matchAll(
    /^[ \t]*(?:\(([A-Z])\)|([A-Z])[.):]|([A-Z])(?=[ \t]*\r?$))[ \t]*(?=\S|\r?$)/gm,
  )];
  const letters = entries.map((entry) => entry[1] ?? entry[2] ?? entry[3]);
  const last = letters.at(-1);
  if (!passage || letters.length < 2 || (heading[0][1] && last !== heading[0][1].toUpperCase())) return null;
  if (paragraphText.slice(0, entries[0].index).trim()) return null;
  if (!letters.every((letter, index) => letter.charCodeAt(0) === 65 + index)) return null;
  if (!entries.every((entry, index) => paragraphText.slice(entry.index + entry[0].length, entries[index + 1]?.index).trim())) return null;
  const paragraphs = entries.map((entry, index) => ({
    label: letters[index],
    start: start + heading[0][0].length + entry.index + entry[0].search(/\S/),
    source: paragraphText.slice(entry.index, entries[index + 1]?.index).trim(),
    text: paragraphText.slice(entry.index + entry[0].length, entries[index + 1]?.index).trim(),
  }));
  return { passage, removed, heading: heading[0][0].trim(), paragraphs, range: `A–${last}` };
}

export function getGapTargets(text: string, questions: ExamQuestion[]) {
  const gapTargets = new Map<number, ExamQuestion>();
  const markers = text.match(/\[\d+\]/g) ?? [];
  for (const question of questions) {
    const marker = `[${question.number}]`;
    if (markers.filter((item) => item === marker).length !== 1) continue;
    if (questions.filter((item) => item.number === question.number).length !== 1) continue;
    if (isGapPrompt(question.prompt) || tokenPool(question.options)) gapTargets.set(question.number, question);
  }
  return gapTargets;
}
