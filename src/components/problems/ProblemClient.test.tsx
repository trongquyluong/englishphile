import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ProblemClient, preventsProblemSubmission, requestProblemSubmission } from "@/components/problems/ProblemClient";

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
  });
});
