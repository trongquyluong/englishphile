import { describe, expect, it } from "vitest";
import { vocabulary } from "@/lib/vocabulary/content";
import { buildMatchGroups, buildSession, matchesAnswer, meaningLanguage, nextReview, partitionStudyDeck, readProgress, vocabularyKinds, vocabularyLevels, vocabularyMeaning } from "@/lib/vocabulary/model";

const day = 24 * 60 * 60 * 1000;

describe("vocabulary bank", () => {
  it("covers each level and type with distinct items and two usable gaps", () => {
    expect(new Set(vocabulary.map((item) => item.id)).size).toBe(vocabulary.length);
    for (const level of vocabularyLevels) {
      for (const kind of vocabularyKinds) {
        expect(vocabulary.filter((item) => item.level === level && item.kind === kind)).toHaveLength(4);
      }
    }
    for (const item of vocabulary) {
      expect(item.gaps).toHaveLength(2);
      expect(item.gaps[0].sentence).not.toBe(item.gaps[1].sentence);
      expect(item.note.trim()).not.toBe("");
      for (const gap of item.gaps) {
        expect(gap.sentence.split("___")).toHaveLength(2);
        expect(gap.answers.length).toBeGreaterThan(0);
        for (const answer of gap.answers) expect(matchesAnswer(answer, gap.answers)).toBe(true);
      }
    }
  });

  it("accepts authored variants with harmless punctuation and case", () => {
    const answers = ["reached consensus", "reached a consensus"];
    expect(matchesAnswer(" REACHED   a Consensus. ", answers)).toBe(true);
    expect(matchesAnswer("reached consensus", answers)).toBe(true);
    expect(matchesAnswer("consensus", answers)).toBe(false);
    expect(matchesAnswer("?", answers)).toBe(false);
  });

  it("prefers the Vietnamese gloss and falls back to the original English definition", () => {
    const source = { ...vocabulary[0], source: "wordnet" as const, meaning: "to say no" };
    expect(vocabularyMeaning(source)).toBe("to say no");
    expect(meaningLanguage(source)).toBe("en");
    const translated = { ...source, meaningVi: " từ chối " };
    expect(vocabularyMeaning(translated)).toBe("từ chối");
    expect(meaningLanguage(translated)).toBe("vi");
  });
});

describe("review spacing", () => {
  it("keeps recognition and early practice from increasing delayed mastery", () => {
    const flashcard = nextReview(undefined, "recognized", 0);
    expect(flashcard).toEqual({ stage: 0, dueAt: day, attempts: 1 });
    expect(nextReview(flashcard, "recalled", 1)).toEqual({ ...flashcard, attempts: 2 });
    const dayOne = nextReview(flashcard, "recalled", day);
    const dayFour = nextReview(dayOne, "recalled", 4 * day);
    const dayEleven = nextReview(dayFour, "recalled", 11 * day);
    expect(dayEleven).toEqual({ stage: 3, dueAt: 18 * day, attempts: 4 });
    expect(nextReview(dayEleven, "again", 18 * day)).toEqual({ stage: 0, dueAt: 18 * day + 600_000, attempts: 5 });
  });

  it("schedules due items and practises newly learned items in two contexts", () => {
    const bank = vocabulary.filter((item) => item.level === "B2");
    const known = bank[0];
    const plan = buildSession(bank, { [known.id]: { stage: 1, dueAt: 0, attempts: 1 } }, "review", day, () => 0.5);
    expect(plan.some((step) => step.item.id === known.id && step.activity === "recall")).toBe(true);
    const newCards = plan.filter((step) => step.activity === "flashcard");
    expect(newCards).toHaveLength(9);
    expect(new Set(plan.map((step) => step.item.id)).size).toBe(10);
    for (const card of newCards) {
      expect(plan.some((step) => step.item.id === card.item.id && step.activity === "recall" && step.gapIndex !== card.gapIndex)).toBe(true);
    }
  });

  it("loads saved progress and ignores corrupt rows", () => {
    expect(readProgress("{")).toEqual({});
    expect(readProgress('{"b2-valid-item":{"stage":1,"dueAt":86400000,"attempts":2},"wrong":{"stage":-1,"dueAt":0,"attempts":0}}')).toEqual({
      "b2-valid-item": { stage: 1, dueAt: day, attempts: 2 },
    });
  });

  it("introduces a newly queued word at its first due review without counting it as studied", () => {
    const [item] = vocabulary;
    const progress = readProgress(JSON.stringify({ [item.id]: { stage: 0, dueAt: 1, attempts: 0 } }));
    expect(partitionStudyDeck([item], progress, 2)).toEqual({ due: [item], fresh: [], learned: 0 });
    expect(buildSession([item], progress, "review", 2)[0]).toMatchObject({ item, activity: "flashcard" });
  });

  it("uses only the due items when fewer than ten are ready", () => {
    const [first, second, third] = vocabulary;
    const progress = {
      [first.id]: { stage: 1, dueAt: 0, attempts: 1 },
      [third.id]: { stage: 1, dueAt: day * 2, attempts: 1 },
    };
    const { due, fresh, learned } = partitionStudyDeck([first, second, third], progress, day);
    expect({ due, fresh, learned }).toEqual({ due: [first], fresh: [second], learned: 2 });
    expect(buildSession(due, progress, "review", day).map(({ item }) => item.id)).toEqual([first.id]);
  });
});

it("keeps shared headwords and identical visible definitions in different matching rounds", () => {
  const [first, second, third, fourth] = vocabulary;
  const selected = [
    { ...first, term: "turn something down", meaning: "từ chối" },
    { ...second, term: "turn down", meaning: "giảm âm lượng" },
    { ...third, term: "say no", meaning: "decline an offer", meaningVi: "Từ chối." },
    fourth,
  ];
  const rounds = buildMatchGroups(buildSession(selected, {}, "match", 0, () => 0.999), () => 0);
  expect(rounds).toHaveLength(2);
  expect(rounds[0].terms.map(({ id }) => id)).toEqual([first.id, fourth.id]);
  expect(rounds[1].terms.map(({ id }) => id)).toEqual([second.id, third.id]);
});
