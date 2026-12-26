import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  getListeningRenderModel,
  ListeningQuestion,
} from "@/components/questions/ListeningQuestion";
import type { ClientQuestion } from "@/lib/problem-types";

const SOURCE = "/media/listening/synthetic/dialogue-v1.mp3";
const TRANSCRIPT_SENTINEL = "TRANSCRIPT_MUST_STAY_PRIVATE";
const RIGHTS_SENTINEL = "RIGHTS_EVIDENCE_MUST_STAY_PRIVATE";
const ANSWER_SENTINEL = "CANONICAL_ANSWER_MUST_STAY_PRIVATE";
const UNAVAILABLE_NOTICE =
  "Nội dung nghe chưa sẵn sàng. Bạn chưa thể trả lời câu hỏi này.";

function readyPresentation(): NonNullable<ClientQuestion["listeningPresentation"]> {
  return {
    state: "READY",
    src: SOURCE,
    mimeType: "audio/mpeg",
    durationMs: 92_000,
    partLabel: "Phần 1",
    attributionText: "Âm thanh thử nghiệm của Englishphile.",
    transcriptPolicy: "AFTER_SUBMISSION",
    transcript: null,
  };
}

function listeningQuestion(
  overrides: Partial<ClientQuestion> = {},
): ClientQuestion {
  return {
    id: "listening-1",
    type: "LISTENING_MCQ",
    skillType: "LISTENING",
    difficulty: "C1",
    prompt: "Nghe và chọn đáp án đúng.",
    passage: null,
    options: [
      { id: "A", text: "Lựa chọn một" },
      { id: "B", text: "Lựa chọn hai" },
      { id: "C", text: "Lựa chọn ba" },
      { id: "D", text: "Lựa chọn bốn" },
    ],
    rootWord: null,
    keyword: null,
    targetSentence: null,
    lineNumber: null,
    orderIndex: 0,
    problemTitle: null,
    audioUrl: null,
    sectionType: null,
    triosSentences: null,
    writingRubric: null,
    listeningPresentation: readyPresentation(),
    ...overrides,
  };
}

function renderQuestion(
  question: ClientQuestion,
  props: Partial<Parameters<typeof ListeningQuestion>[0]> = {},
) {
  return renderToStaticMarkup(
    createElement(ListeningQuestion, {
      question,
      value: "",
      onChange: vi.fn(),
      ...props,
    }),
  );
}

function expectUnavailable(html: string) {
  expect(html).toContain(UNAVAILABLE_NOTICE);
  expect(html).not.toContain("<audio");
  expect(html).not.toContain("<source");
  expect(html).not.toContain("<input");
  expect(html).not.toContain('type="radio"');
}

describe("ListeningQuestion delivery renderer", () => {
  it("renders a valid native player and accessible MCQ form controls", () => {
    const html = renderQuestion(listeningQuestion(), {
      inputName: "answer:listening-1",
      onChange: undefined,
    });

    expect(html).toContain("<audio");
    expect(html).toContain("controls");
    expect(html).toContain('preload="metadata"');
    expect(html).toContain('aria-label="Trình phát âm thanh bài nghe"');
    expect(html).toMatch(/aria-describedby="[^"]+-listening-player-description"/);
    expect(html).toContain(`<source src="${SOURCE}" type="audio/mpeg"`);
    expect(html).not.toContain("autoplay");
    expect(html.match(/type="radio"/g)).toHaveLength(4);
    expect(html.match(/name="answer:listening-1"/g)).toHaveLength(4);
    expect(html.match(/required/g)).toHaveLength(4);
    expect(html).toContain("Phần 1");
    expect(html).toContain("Âm thanh thử nghiệm của Englishphile.");
  });

  it("renders the bounded short-answer input only for a ready delivery", () => {
    const question = listeningQuestion({
      type: "LISTENING_SHORT_ANSWER",
      options: [],
    });
    const html = renderQuestion(question, {
      inputName: "answer:listening-1",
      onChange: undefined,
    });

    expect(html).toContain("<audio");
    expect(html).toContain('id="listening-answer-listening-1"');
    expect(html).toContain('name="answer:listening-1"');
    expect(html).toContain('maxLength="120"');
    expect(html).toContain('autoComplete="off"');
    expect(html).toContain("required");
    expect(html).not.toContain('type="radio"');
  });

  it.each([
    ["null", null],
    ["fixed unavailable", { state: "UNAVAILABLE", messageCode: "LISTENING_MEDIA_UNAVAILABLE" }],
    ["blank source", { ...readyPresentation(), src: "" }],
    ["external source", { ...readyPresentation(), src: "https://example.com/audio.mp3" }],
    ["unversioned source", { ...readyPresentation(), src: "/media/listening/audio.mp3" }],
    ["wrong MIME", { ...readyPresentation(), mimeType: "audio/wav" }],
    ["invalid duration", { ...readyPresentation(), durationMs: 1 }],
    ["forged transcript", { ...readyPresentation(), transcript: { text: TRANSCRIPT_SENTINEL } }],
  ])("fails closed for %s presentation", (_name, presentation) => {
    const question = listeningQuestion({
      listeningPresentation:
        presentation as ClientQuestion["listeningPresentation"],
    });
    expectUnavailable(renderQuestion(question));
  });

  it.each([
    ["missing options", []],
    ["too few options", [{ id: "A", text: "Một" }, { id: "B", text: "Hai" }]],
    ["duplicate IDs", [{ id: "A", text: "Một" }, { id: "A", text: "Hai" }, { id: "C", text: "Ba" }]],
    ["blank text", [{ id: "A", text: "Một" }, { id: "B", text: "" }, { id: "C", text: "Ba" }]],
  ])("fails closed for %s", (_name, options) => {
    expectUnavailable(renderQuestion(listeningQuestion({ options })));
  });

  it("keeps the validated presentation in the ready question render model", () => {
    const question = listeningQuestion();

    const model = getListeningRenderModel(question);
    expect(model.state).toBe("READY");
    if (model.state === "READY") {
      expect(model.presentation).toEqual(readyPresentation());
    }
  });

  it("keeps native controls and answer controls disabled in review mode", () => {
    const html = renderQuestion(listeningQuestion(), {
      value: "B",
      disabled: true,
    });
    expect(html.match(/<input[^>]*disabled/g)).toHaveLength(4);
    expect(html).toContain('aria-disabled="true"');
    expect(html).toContain('checked=""');
  });

  it("uses stable unique labels across instances", () => {
    const first = listeningQuestion({ id: "listening-1" });
    const second = listeningQuestion({ id: "listening-2" });
    const html = renderToStaticMarkup(
      createElement(
        "div",
        null,
        createElement(ListeningQuestion, { question: first }),
        createElement(ListeningQuestion, { question: second }),
      ),
    );
    const ids = html.match(/id="[^"]+"/g) ?? [];
    expect(ids).toHaveLength(new Set(ids).size);
    const descriptionIds = [...html.matchAll(/aria-describedby="([^"]+-listening-player-description)"/g)]
      .map((match) => match[1]);
    expect(descriptionIds).toHaveLength(2);
    expect(new Set(descriptionIds).size).toBe(2);
    for (const id of descriptionIds) expect(html).toContain(`id="${id}"`);
    expect(html).toContain('id="listening-heading-listening-1"');
    expect(html).toContain('id="listening-heading-listening-2"');
  });

  it("is deterministic and does not mutate caller-owned input", () => {
    const question = listeningQuestion();
    const snapshot = structuredClone(question);
    const first = renderQuestion(question);
    const second = renderQuestion(question);
    expect(first).toBe(second);
    expect(question).toEqual(snapshot);
  });

  it("does not disclose answer, transcript, rights, legacy, or provider metadata", () => {
    const question = listeningQuestion({
      audioUrl: "/legacy.mp3",
      sectionType: "legacy-section",
    }) as ClientQuestion & Record<string, unknown>;
    question.answer = { correctOptionId: "B", sentinel: ANSWER_SENTINEL };
    question.metadata = {
      transcript: TRANSCRIPT_SENTINEL,
      rightsEvidence: RIGHTS_SENTINEL,
      providerCredential: "PROVIDER_SECRET",
    };

    const html = renderQuestion(question);
    expect(html).not.toContain(ANSWER_SENTINEL);
    expect(html).not.toContain(TRANSCRIPT_SENTINEL);
    expect(html).not.toContain(RIGHTS_SENTINEL);
    expect(html).not.toContain("PROVIDER_SECRET");
    expect(html).not.toContain("legacy.mp3");
    expect(html).not.toContain("legacy-section");
  });

  it("does not use dangerouslySetInnerHTML", () => {
    const question = listeningQuestion({
      prompt: "<script>alert('xss')</script>",
    });
    const html = renderQuestion(question);
    expect(html).not.toContain("dangerouslySetInnerHTML");
    expect(html).toContain("&lt;script&gt;");
  });

  it("uses role=status and aria-live=polite on unavailable status region", () => {
    const question = listeningQuestion({
      listeningPresentation: null,
    });
    const html = renderQuestion(question);
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    const headingId = html.match(/aria-labelledby="([^"]+-listening-heading)"/)?.[1];
    expect(headingId).toBeTruthy();
    expect(html).toContain(`id="${headingId}"`);
  });

  it("preserves selected answer on disabled MCQ and disables all controls", () => {
    const html = renderQuestion(listeningQuestion(), {
      value: "C",
      disabled: true,
    });
    expect(html).toContain('checked=""');
    const disabledCount = (html.match(/disabled/g) ?? []).length;
    expect(disabledCount).toBeGreaterThanOrEqual(4);
  });

  it("preserves prior text on disabled short-answer and disables the input", () => {
    const question = listeningQuestion({
      type: "LISTENING_SHORT_ANSWER",
      options: [],
    });
    const html = renderQuestion(question, {
      value: "Lời giải đúng",
      disabled: true,
    });
    expect(html).toContain('value="Lời giải đúng"');
    expect(html).toContain("disabled");
    expect(html).not.toContain('type="radio"');
  });

  it("renders no answer controls for unavailable short-answer", () => {
    const question = listeningQuestion({
      type: "LISTENING_SHORT_ANSWER",
      options: [],
      listeningPresentation: null,
    });
    const html = renderQuestion(question, {
      value: "previous-answer",
    });
    expectUnavailable(html);
    expect(html).not.toContain("Nhập câu trả lời");
    expect(html).not.toContain("listening-answer-");
  });

  it("uses unique IDs across multiple instances without collision", () => {
    const q1 = listeningQuestion({ id: "q-alpha" });
    const q2 = listeningQuestion({ id: "q-beta" });
    const html = renderToStaticMarkup(
      createElement(
        "div",
        null,
        createElement(ListeningQuestion, { question: q1, value: "", onChange: vi.fn() }),
        createElement(ListeningQuestion, { question: q2, value: "", onChange: vi.fn() }),
      ),
    );
    const allIds = html.match(/id="[^"]+"/g) ?? [];
    const uniqueIds = new Set(allIds);
    expect(allIds.length).toBe(uniqueIds.size);
    const descriptionIds = [...html.matchAll(/aria-describedby="([^"]+-listening-player-description)"/g)]
      .map((match) => match[1]);
    expect(descriptionIds).toHaveLength(2);
    expect(new Set(descriptionIds).size).toBe(2);
    expect(html).toContain('id="listening-heading-q-alpha"');
    expect(html).toContain('id="listening-heading-q-beta"');
  });

  it("represents prior answer value safely by checking the matching option", () => {
    const question = listeningQuestion();
    const html = renderQuestion(question, {
      value: "C",
    });
    expect(html).toContain('value="C"');
    expect(html).toContain("C.</span>");
    expect(html).toContain('checked=""');
  });
});

it("renders matching as a labelled dropdown with all seven choices", () => {
  const html = renderQuestion(listeningQuestion({
    listeningPresentation: { ...readyPresentation(), matching: true } as ClientQuestion["listeningPresentation"],
    options: [..."ABCDEFG"].map(id => ({ id, text: `Choice ${id}` })),
  }), { number: 2, value: "G" });
  expect(html).toContain("Đáp án ghép cho câu 2");
  expect(html).toContain('value="G" selected=""');
  expect(html).toContain("G. Choice G");
  expect(html).not.toContain('type="radio"');
});
