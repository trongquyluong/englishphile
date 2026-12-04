import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ProblemClient, parseDraft, preventsProblemSubmission, requestProblemSubmission } from "@/components/problems/ProblemClient";
import { ScoreSummary } from "@/components/submissions/ScoreSummary";
import { submissionStatusLabels, submissionHistorySummary } from "@/lib/labels";

describe("problem client production preview guard", () => {
  it("restores only well-formed answers for current question IDs", () => {
    expect(parseDraft(JSON.stringify({ q1: "A", q2: { part: "B", correction: "word" }, other: "hidden", q3: { essay: ["invalid"] } }), ["q1", "q2", "q3"]))
      .toEqual({ q1: "A", q2: { part: "B", correction: "word" } });
    expect(parseDraft("{broken", ["q1"])).toEqual({});
    expect(parseDraft("x".repeat(200_001), ["q1"])).toEqual({});
  });
  it("returns a guest to the same problem after sign-in and explains the temporary draft", () => {
    const html = renderToStaticMarkup(<ProblemClient problem={{
      id: "p1", slug: "reading-test", title: "Reading", skillType: "READING", questionType: "READING_MCQ", difficulty: "B2", contentStatus: "PUBLISHED", statement: "Test", instructions: null, estimatedMinutes: null, acceptanceRate: null, sourceCollection: null, problemTopics: [], questions: [],
    }} history={[]} isAuthenticated={false} questionSetVersion="v1" />);
    expect(html).toContain('href="/auth/sign-in?next=%2Fproblems%2Freading-test"');
    expect(html).toContain("Câu trả lời được giữ tạm trong thẻ này");
  });
  it("prevents persistence only for explicit preview mode", () => {
    expect(preventsProblemSubmission(true)).toBe(true);
    expect(preventsProblemSubmission(false)).toBe(false);
  });

  it("never invokes the learner API callback in preview mode", async () => {
    const persist = vi.fn<() => Promise<Response>>();
    await expect(requestProblemSubmission(true, persist)).resolves.toBeNull();
    expect(persist).not.toHaveBeenCalled();
  });

  it("does not include transcript review in the initial problem markup", () => {
    const html = renderToStaticMarkup(
      <ProblemClient
        problem={{
          id: "problem-1",
          title: "Bài nghe",
          slug: "bai-nghe",
          skillType: "LISTENING",
          questionType: "LISTENING_MCQ",
          difficulty: "C1",
          contentStatus: "PUBLISHED",
          statement: "Nghe và trả lời.",
          instructions: null,
          estimatedMinutes: 5,
          acceptanceRate: null,
          sourceCollection: null,
          problemTopics: [],
          questions: [],
        }}
        history={[]}
        isAuthenticated
      />,
    );

    expect(html).not.toContain("Xem transcript");
    expect(html).not.toContain("Persisted transcript");
    expect(html).not.toContain("chấm thủ công");
  });

  it("describes unscored answers without a retired manual-grading workflow", () => {
    const html = renderToStaticMarkup(<ScoreSummary result={{ status: "NEEDS_REVIEW", score: 0, total: 0, answers: [], listeningTranscripts: [] }} />);
    expect(html).not.toContain("chấm thủ công");
    expect(html).toContain("chưa được tính đúng hoặc sai");
    expect(html).not.toContain("chấm tay");
    expect(submissionStatusLabels.NEEDS_REVIEW).toBe("Cần xem lại");
  });

  it("labels random-practice results as selected questions instead of an entire problem", () => {
    expect(submissionHistorySummary("Đã đúng", "RANDOM_PRACTICE", 1, 1)).toContain("Luyện ngẫu nhiên (các câu đã chọn)");
    expect(submissionHistorySummary("Đã đúng", "SINGLE_PROBLEM", 1, 1)).not.toContain("Luyện ngẫu nhiên");
  });

  it("opens the solution tab immediately when an owned initialResult is provided", () => {
    const html = renderToStaticMarkup(
      <ProblemClient
        problem={{
          id: "p1",
          slug: "reading-test",
          title: "Reading",
          skillType: "READING",
          questionType: "READING_MCQ",
          difficulty: "B2",
          contentStatus: "PUBLISHED",
          statement: "Test",
          instructions: null,
          estimatedMinutes: null,
          acceptanceRate: null,
          sourceCollection: null,
          problemTopics: [],
          questions: [],
        }}
        history={[]}
        isAuthenticated
        initialResult={{
          submissionId: "sub-owned-1",
          status: "ACCEPTED",
          score: 1,
          total: 1,
          answers: [
            {
              questionId: "q1",
              isCorrect: true,
              feedback: "Chính xác.",
              explanation: "Giải thích đã lưu cho câu 1.",
            },
          ],
          listeningTranscripts: [],
        }}
      />,
    );

    expect(html).toContain("Giải thích đã lưu cho câu 1.");
    expect(html).toContain("Lời giải");
  });
});
