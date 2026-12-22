import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const hookState = vi.hoisted(() => ({
  failedSource: null as string | null,
  nextId: 0,
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useId: () => `contest-listening-${hookState.nextId++}`,
    useState: () => [
      hookState.failedSource,
      (source: string | null) => { hookState.failedSource = source; },
    ],
  };
});

vi.mock("server-only", () => ({}));
vi.mock("@/app/contests/actions", () => ({ submitContestAction: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({
  isContentAdminUser: vi.fn(() => false),
  requireUser: vi.fn(),
}));
vi.mock("@/lib/contests", () => ({
  findContestByIdOrSlug: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { contestAttempt: { findFirst: vi.fn() } },
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

import {
  BuilderSection,
  ProblemSection,
} from "@/components/contests/ContestSections";

const SOURCE = "/media/listening/pilot-001/contest-v1.mp3";
const TRANSCRIPT_SENTINEL = "START_TRANSCRIPT_MUST_STAY_PRIVATE";
const LEGACY_AUDIO = "/media/listening/legacy-section-v1.mp3";

function metadata() {
  return {
    listening: {
      version: 1,
      partLabel: "Phần 1",
      audio: {
        assetRef: SOURCE,
        availability: "AVAILABLE",
        mimeType: "audio/mpeg",
        byteLength: 2_000_000,
        durationMs: 92_000,
      },
      transcript: {
        text: TRANSCRIPT_SENTINEL,
        languageTag: "en",
        availabilityPolicy: "AFTER_SUBMISSION",
      },
      attribution: { displayText: "Âm thanh thử nghiệm của Englishphile." },
      rights: { classification: "OWNED", evidenceRef: "rights:contest/v1" },
      unavailableBehavior: "BLOCK_PROBLEM",
    },
  };
}

const section = {
  id: "section-1",
  title: "Listening",
  skillType: "LISTENING",
  instructions: "Nghe và trả lời.",
  audioUrl: LEGACY_AUDIO,
  transcript: "LEGACY_TRANSCRIPT_MUST_STAY_PRIVATE",
  passageText: null,
  metadata: metadata(),
  questions: [{
    id: "section-question-1",
    type: "LISTENING_MCQ",
    prompt: "Người nói muốn làm gì?",
    optionsJson: [
      { id: "A", text: "Phương án A" },
      { id: "B", text: "Phương án B" },
      { id: "C", text: "Phương án C" },
    ],
    rootWord: null,
    keyword: null,
    targetSentence: null,
  }],
};

beforeEach(() => {
  hookState.failedSource = null;
  hookState.nextId = 0;
});

describe("contest start Listening rendering", () => {
  it("keeps keys and authored explanations off the taking surface", () => {
    const question = {
      ...section.questions[0], type: "MCQ",
      answerJson: { correctOptionId: "TAKING_KEY_SENTINEL" }, explanation: "TAKING_EXPLANATION_SENTINEL",
    };
    const html = renderToStaticMarkup(<BuilderSection section={{
      ...section, skillType: "READING", metadata: null, questions: [question],
    }} globalQuestionOffset={0} />);
    expect(html).toContain("Phương án A");
    expect(html).not.toContain("TAKING_KEY_SENTINEL");
    expect(html).not.toContain("TAKING_EXPLANATION_SENTINEL");
  });

  it("uses the canonical shared player for a standalone section without transcript or legacy-media disclosure", () => {
    const html = renderToStaticMarkup(
      <BuilderSection section={section} globalQuestionOffset={0} />,
    );

    expect(html).toContain("<audio");
    expect(html).toContain(`<source src="${SOURCE}" type="audio/mpeg"`);
    expect(html).toContain('preload="metadata"');
    expect(html.match(/type="radio"/g)).toHaveLength(3);
    expect(html).not.toContain("autoplay");
    expect(html).not.toContain(TRANSCRIPT_SENTINEL);
    expect(html).not.toContain("LEGACY_TRANSCRIPT_MUST_STAY_PRIVATE");
    expect(html).not.toContain(LEGACY_AUDIO);
  });

  it("uses Listening question types as the canonical standalone playback discriminator", () => {
    const html = renderToStaticMarkup(
      <BuilderSection section={{ ...section, skillType: "READING" }} globalQuestionOffset={0} />,
    );

    expect(html).toContain("<audio");
    expect(html).toContain(`<source src="${SOURCE}" type="audio/mpeg"`);
  });

  it("removes standalone answer controls when the shared player enters its runtime-failure state", () => {
    hookState.failedSource = SOURCE;
    const html = renderToStaticMarkup(
      <BuilderSection section={section} globalQuestionOffset={0} />,
    );

    expect(html).toContain("Nội dung nghe chưa sẵn sàng");
    expect(html).not.toContain("<audio");
    expect(html).not.toContain("<input");
    expect(html).not.toContain("Người nói muốn làm gì?");
  });

  it("keeps problem-backed Listening on the shared player without rendering transcript metadata", () => {
    const contestProblem = {
      id: "contest-problem-1",
      problemId: "problem-1",
      section: "Listening",
      problem: {
        id: "problem-1",
        title: "Problem Listening",
        statement: null,
        instructions: null,
        questions: [{
          id: "problem-question-1",
          type: "LISTENING_SHORT_ANSWER",
          skillType: "LISTENING",
          difficulty: "C1",
          prompt: "Người nói nhắc đến địa điểm nào?",
          passage: null,
          options: null,
          answer: { acceptedAnswers: ["London"] },
          explanation: "Giải thích riêng tư",
          rootWord: null,
          keyword: null,
          targetSentence: null,
          lineNumber: null,
          orderIndex: 0,
          metadata: metadata(),
        }],
      },
    };
    const html = renderToStaticMarkup(
      <ProblemSection contestProblem={contestProblem as never} problemIndex={0} />,
    );

    expect(html).toContain("<audio");
    expect(html).toContain(`<source src="${SOURCE}" type="audio/mpeg"`);
    expect(html).toContain('name="answer:problem-1:problem-question-1"');
    expect(html).not.toContain(TRANSCRIPT_SENTINEL);
    expect(html).not.toContain("London");
    expect(html).not.toContain("Giải thích riêng tư");
  });
});
