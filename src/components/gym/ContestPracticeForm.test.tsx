import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { gappedProjectionFixture, objectiveProjectionFixture } from "@/lib/gym/contest-projection.fixture";
import { projectContestPapers, toLearnerContestPractice } from "@/lib/gym/contest-projection";
import { gradeContestPractice } from "@/lib/gym/contest-practice-grading.server";
import { contestPracticeWorkspace } from "@/lib/gym/contest-practice-workspace";
import { ContestPracticeForm } from "./ContestPracticeForm";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/config", () => ({ getAuthSecret: () => "focus-test-only" }));

const [entry] = projectContestPapers([gappedProjectionFixture()]).practice;
const practice = toLearnerContestPractice(entry);
const form = {
  practice, practiceHref: "/gym/practice/contest/" + practice.id, fromWriting: false,
  signedIn: false, draftKey: "fixture", submit: vi.fn(),
};

describe("projected Contest practice workspace", () => {
  it("renders the focus shell, shared divider, mobile controls and token choices without solutions", () => {
    const markup = renderToStaticMarkup(<ContestPracticeForm {...form} />);
    expect(markup).toContain('data-exam-focus="true"');
    expect(markup).toContain('role="separator"');
    expect(markup).toContain("Câu hỏi (0/3)");
    expect(markup).toContain('data-density="token"');
    expect(markup).toContain("Tách đoạn A–D");
    expect(markup).not.toMatch(/FIXTURE-ONLY-RATIONALE|A\. A|Giải thích AI/);
    expect(JSON.stringify(practice)).not.toMatch(/"key":|"explanation":|"acceptedKeys":/);
    expect(form.submit).not.toHaveBeenCalled();
  });

  it("uses graded keys for wrong and blank gaps in the shared review", () => {
    const graded = gradeContestPractice(entry, practice.revision, { "q-1": "b" });
    expect(graded.grade?.score).toBe(0);
    const markup = renderToStaticMarkup(<ContestPracticeForm {...form} initialGrade={graded.grade}
      initialExplanationAccess={{ kind: "guest", guestReviewToken: "fixture-receipt" }} />);
    expect(markup).toContain("Kết quả &amp; Giải thích");
    expect(markup).toContain("Lắp đoạn đúng vào bài");
    expect(markup).toContain('data-review-tone="wrong"');
    expect(markup).toContain("FIXTURE-ONLY-RATIONALE-0");
    expect(markup).toContain("đáp án C");
    expect(markup).toContain("Giải thích AI");
  });

  it("opens all graded questions and marks every accepted option even with a blank answer", () => {
    const projected = projectContestPapers([objectiveProjectionFixture("THPT")]).practice.find(item => item.bank === "reading")!;
    const reading = toLearnerContestPractice(projected);
    const graded = gradeContestPractice(projected, reading.revision, { "q-1": "b" });
    expect(graded.grade?.items["q-1"].status).toBe("correct");
    const markup = renderToStaticMarkup(<ContestPracticeForm {...form} practice={reading} initialGrade={graded.grade} />);
    expect(markup.match(/data-review-tone="correct" class="review-choice/g)).toHaveLength(2);
    expect(markup).toContain('data-question-id="q-2"');
    expect(markup).toContain("grass / wider grass / wide grass strips");
  });

  it("associates group-only passages to their source questions", () => {
    const workspace = contestPracticeWorkspace({ ...practice, section: {
      ...practice.section, passage: undefined, sharedOptions: undefined,
      groups: [{ first: 2, last: 3, passage: "This passage belongs to the last group.", instructions: "Read the passage." }],
    } });
    expect(workspace.passages).toEqual([{
      text: "This passage belongs to the last group.", questionIds: ["q-2", "q-3"], formatted: true,
    }]);
  });
});
