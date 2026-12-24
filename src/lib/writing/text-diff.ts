import { countWords } from "@/lib/writing-grader-shared";

export type DiffToken = { type: "equal" | "removed" | "added"; text: string };

const maxCells = 2_500_000;
const tokenize = (text: string) => text.replace(/\r\n?/g, "\n").match(/\s+|\S+/gu) ?? [];

export function computeWordDiff(beforeText: string, afterText: string): DiffToken[] {
  const before = tokenize(beforeText);
  const after = tokenize(afterText);
  let prefix = 0;
  let suffix = 0;
  const shared = Math.min(before.length, after.length);
  while (prefix < shared && before[prefix] === after[prefix]) prefix++;
  while (suffix < shared - prefix && before[before.length - suffix - 1] === after[after.length - suffix - 1]) suffix++;

  const tokens: DiffToken[] = [];
  function append(type: DiffToken["type"], text: string) {
    if (!text) return;
    const last = tokens.at(-1);
    if (last?.type === type) last.text += text;
    else tokens.push({ type, text });
  }
  append("equal", before.slice(0, prefix).join(""));
  const left = before.slice(prefix, before.length - suffix);
  const right = after.slice(prefix, after.length - suffix);
  const width = right.length + 1;
  const cells = (left.length + 1) * width;
  if (!left.length || !right.length || cells > maxCells) {
    append("removed", left.join(""));
    append("added", right.join(""));
  } else {
    // Store the longest common subsequence of the changed middle only.
    // Oversized rewrites keep the common edges and replace the middle in linear time.
    const lengths = new Uint16Array(cells);
    for (let i = left.length - 1; i >= 0; i--) {
      for (let j = right.length - 1; j >= 0; j--) {
        const index = i * width + j;
        lengths[index] = left[i] === right[j] ? 1 + lengths[index + width + 1]
          : Math.max(lengths[index + width], lengths[index + 1]);
      }
    }
    let i = 0;
    let j = 0;
    while (i < left.length && j < right.length) {
      if (left[i] === right[j]) {
        append("equal", left[i++]);
        j++;
      } else if (lengths[(i + 1) * width + j] >= lengths[i * width + j + 1]) {
        append("removed", left[i++]);
      } else {
        append("added", right[j++]);
      }
    }
    append("removed", left.slice(i).join(""));
    append("added", right.slice(j).join(""));
  }
  append("equal", before.slice(before.length - suffix).join(""));
  return tokens;
}

export type RevisionScore = {
  essayText: string;
  totalScore: number;
  maxScore: number;
  criteria: readonly { id: string; label: string; score: number; maxScore: number }[];
};

export function computeRevisionDelta(beforeResult: RevisionScore, afterResult: RevisionScore) {
  const original = new Map(beforeResult.criteria.map(row => [row.id, row]));
  const difference = (before: number, after: number) => Number((after - before).toFixed(4)) || 0;
  const criteria = afterResult.criteria.flatMap(row => {
    const before = original.get(row.id);
    return before?.maxScore === row.maxScore
      ? [{ ...row, before: before.score, after: row.score, delta: difference(before.score, row.score) }] : [];
  });
  const beforeWords = countWords(beforeResult.essayText);
  const afterWords = countWords(afterResult.essayText);
  const comparable = beforeResult.maxScore === afterResult.maxScore &&
    criteria.length === beforeResult.criteria.length && criteria.length === afterResult.criteria.length;
  return {
    totalScoreDelta: comparable ? difference(beforeResult.totalScore, afterResult.totalScore) : null,
    criteria, beforeWords, afterWords, wordCountDelta: afterWords - beforeWords,
  };
}
