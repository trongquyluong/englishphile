import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SubmissionResult } from "@/components/submissions/SubmissionResult";
import { buildReviewRows } from "@/components/exam/review-model";
import type { SubmissionResultPayload } from "@/lib/problem-types";

describe("Writing submission result presentation", () => {
  it("shows a neutral review state instead of correct or incorrect labels", () => {
    const html = renderToStaticMarkup(
      <SubmissionResult
        result={{
          submissionId: "submission-1",
          status: "NEEDS_REVIEW",
          score: 0,
          total: 0,
          answers: [{
            questionId: "writing-1",
            isCorrect: null,
            feedback: "Đã ghi nhận câu trả lời. Nội dung này đang chờ xem xét.",
          }],
          listeningTranscripts: [],
        }}
      />,
    );

    expect(html).toContain("Đã ghi nhận câu trả lời");
    expect(html).toContain("đang chờ xem xét");
    expect(html).not.toContain("Chính xác.");
    expect(html).not.toContain("Chưa chính xác.");
  });

  it("renders each persisted Listening transcript review exactly once", () => {
    const html = renderToStaticMarkup(
      <SubmissionResult
        result={{
          submissionId: "submission-1",
          status: "ACCEPTED",
          score: 1,
          total: 1,
          answers: [{ questionId: "listening-1", isCorrect: true, feedback: "Chính xác." }],
          listeningTranscripts: [{
            partLabel: "Phần 1",
            languageTag: "en",
            transcript: "Persisted transcript",
          }],
        }}
      />,
    );

    expect(html.match(/Xem transcript/g)).toHaveLength(1);
    expect(html.match(/Persisted transcript/g)).toHaveLength(1);
    expect(html).toContain("Phần 1");
    expect(html).toContain('lang="en"');
  });

  it("renders no transcript review for a non-Listening result", () => {
    const html = renderToStaticMarkup(
      <SubmissionResult
        result={{
          submissionId: "submission-2",
          status: "ACCEPTED",
          score: 1,
          total: 1,
          answers: [{ questionId: "reading-1", isCorrect: true, feedback: "Chính xác." }],
          listeningTranscripts: [],
        }}
      />,
    );

    expect(html).not.toContain("Xem transcript");
  });

  it("renders authored explanation when present and omits the explanation box when absent", () => {
    const html = renderToStaticMarkup(
      <SubmissionResult
        result={{
          submissionId: "submission-3",
          status: "PARTIAL",
          score: 1,
          total: 2,
          answers: [
            {
              questionId: "q-1",
              isCorrect: true,
              feedback: "Chính xác.",
              explanation: "Dùng thì hiện tại hoàn thành với mốc thời gian since.",
            },
            {
              questionId: "q-2",
              isCorrect: false,
              feedback: "Chưa chính xác. Hãy xem lại kiến thức liên quan.",
            },
          ],
          listeningTranscripts: [],
        }}
      />,
    );

    expect(html.match(/Giải thích<\/p>/g)).toHaveLength(1);
    expect(html).toMatch(/ hidden=""[^>]*>[\s\S]*Dùng thì hiện tại hoàn thành/);
    expect(html).toContain("Dùng thì hiện tại hoàn thành với mốc thời gian since.");
    expect(html).toContain("Chưa chính xác. Hãy xem lại kiến thức liên quan.");
  });
});

describe("official answer comparisons", () => {
  it.each(["E", "The library closes before the last bus leaves."])("highlights the official choice on wrong and blank cards with option text %s", (text) => {
    const result: SubmissionResultPayload = {
      status: "WRONG_ANSWER", score: 0, total: 2,
      answers: [
        { questionId: "wrong", isCorrect: false, feedback: "", studentAnswer: "B", correctAnswer: "E", correctOptionId: "E" },
        { questionId: "blank", isCorrect: false, feedback: "", studentAnswer: "", correctAnswer: "E", correctOptionId: "E" },
      ], listeningTranscripts: [],
    };
    const options = [{ id: "B", text: "B" }, { id: "E", text }];
    const rows = buildReviewRows(result, [{ id: "wrong", number: 74, options }, { id: "blank", number: 75, options }]);
    const html = renderToStaticMarkup(<SubmissionResult result={result} rows={rows} />);
    expect(html).toContain("Bạn chọn: <strong>B</strong> → Đáp án: <strong>E</strong>");
    expect(html).toContain("Bỏ trống");
    expect(html.match(/Đáp án: <strong>E<\/strong>/g)).toHaveLength(2);
    expect(html.match(/data-review-tone="correct" class="review-choice/g)).toHaveLength(2);
    expect(html.match(/data-review-tone="wrong" class="review-choice/g)).toHaveLength(1);
    expect(html).not.toContain("<input");
  });
});
