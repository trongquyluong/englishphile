import { describe, expect, it, vi } from "vitest";
import { daNangMockSlug, hungYenMockSlug, mockEditionForSlug } from "./feature";
import { learnerPaper, mockPaperSettings, type MockPaper } from "./paper";
import { scoreMock } from "./scoring";
import { projectMockReview } from "./review";

vi.mock("server-only", () => ({}));

const paper: MockPaper = {
  version: "thcs-fixture", edition: "da-nang", excludedListening: false,
  source: { url: "https://example.com/exam", rightsBasis: "Synthetic fixture" },
  sections: [{
    id: "a", category: "LISTENING", title: "Nghe", instructions: "Listen twice.",
    audio: { url: "https://example.com/source", playbackUrl: "https://example.com/test.mp3", rightsBasis: "Synthetic fixture" },
    transcript: "A learner reads this after submission.",
    questions: [{ id: "a-01", originalNumber: 1, prompt: "Complete the time.", type: "text", variants: ["9:30", "9.30"], points: 10 }],
  }, {
    id: "d", category: "WRITING", title: "Viết", instructions: "Write a paragraph.",
    questions: [{
      id: "d-01", prompt: "How could we reduce waste?", type: "writing", choices: [], points: 100,
      rubric: [{ id: "task", label: "Nội dung", max: 30, anchors: "Nêu một giải pháp cụ thể." }],
    }],
  }],
};

describe("THCS timed mock editions", () => {
  it("registers both 150-minute editions with decimal display scales", () => {
    expect(mockEditionForSlug(daNangMockSlug)).toBe("da-nang");
    expect(mockEditionForSlug(hungYenMockSlug)).toBe("hung-yen");
    expect(mockPaperSettings(paper)).toEqual({ durationMinutes: 150, scoreScale: 10 });
  });

  it("keeps the denominator for pending Writing and projects transcripts only for enabled review", () => {
    const answers = { "a-01": "9.30", "d-01": { choice: "", text: "Offer a repair workshop." } };
    const pending = scoreMock(paper, answers);
    expect(pending).toMatchObject({ total: null, max: 110, pending: "waiting" });
    expect(learnerPaper(paper, true)[0]).not.toHaveProperty("transcript");
    expect(learnerPaper(paper, true)[0].questions[0]).not.toHaveProperty("variants");
    expect(projectMockReview(paper, answers, pending, true).sections[0].transcript).toBe(paper.sections[0].transcript);
    expect(projectMockReview(paper, answers, pending, false).sections.every(section => section.transcript === undefined)).toBe(true);
    const graded = scoreMock(paper, answers, [{ id: "d-01", criteria: [{ id: "task", label: "Nội dung", score: 25, max: 30 }] }]);
    expect(graded).toMatchObject({ total: 35, max: 110, pending: null });
  });
});
