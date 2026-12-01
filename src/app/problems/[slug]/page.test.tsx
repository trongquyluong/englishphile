import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";

const mocks = vi.hoisted(() => ({ user: vi.fn(), findProblem: vi.fn(), findHistory: vi.fn(), toDTO: vi.fn(), rubrics: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mocks.user, isContentAdminUser: () => true }));
vi.mock("@/lib/prisma", () => ({ prisma: { problem: { findUnique: mocks.findProblem }, submission: { findMany: mocks.findHistory } } }));
vi.mock("@/lib/dto/learner-question", () => ({ learnerQuestionPresentationSelect: { id: true }, toLearnerProblemDTO: mocks.toDTO }));
vi.mock("@/lib/dto/learner-writing-rubric.server", () => ({ getLearnerWritingRubrics: mocks.rubrics }));
import ProblemDetailPage from "@/app/problems/[slug]/page";

describe("problem page admin question scope", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.user.mockResolvedValue({ id: "synthetic-admin" });
    mocks.findHistory.mockResolvedValue([]);
    mocks.rubrics.mockResolvedValue(new Map());
    mocks.toDTO.mockImplementation((value) => value);
  });
  it("renders only published questions on a published problem even for an admin", async () => {
    mocks.findProblem.mockResolvedValue({ contentStatus: "PUBLISHED", questions: [{ id: "published", contentStatus: "PUBLISHED" }, { id: "draft", contentStatus: "DRAFT" }] });
    const tree = await ProblemDetailPage({ params: Promise.resolve({ slug: "example" }) });
    expect(mocks.toDTO.mock.calls[0][0].questions.map((question: { id: string }) => question.id)).toEqual(["published"]);
    const children = tree.props.children as Array<{ props: { questionSetVersion?: string } }>;
    expect(children[1].props.questionSetVersion).toBe(createHash("sha256").update(JSON.stringify(["published"])).digest("hex"));
  });
  it("keeps non-published admin problem as a non-persisting preview", async () => {
    mocks.findProblem.mockResolvedValue({ contentStatus: "DRAFT", questions: [{ id: "draft", contentStatus: "DRAFT" }] });
    const tree = await ProblemDetailPage({ params: Promise.resolve({ slug: "example" }) });
    const children = tree.props.children as Array<{ props: { previewMode?: boolean } }>;
    expect(children[1].props.previewMode).toBe(true);
    expect(mocks.toDTO.mock.calls[0][0].questions).toHaveLength(1);
  });
});
