import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ProblemClient, preventsProblemSubmission, requestProblemSubmission } from "@/components/problems/ProblemClient";
import { ScoreSummary } from "@/components/submissions/ScoreSummary";
import { submissionStatusLabels, submissionHistorySummary } from "@/lib/labels";

describe("problem client production preview guard", () => {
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
});
