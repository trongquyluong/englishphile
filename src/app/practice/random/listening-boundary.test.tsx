import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findMany: vi.fn(), transaction: vi.fn(), dto: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ requireUser: vi.fn().mockResolvedValue({ id: "user" }) }));
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: mocks.transaction, question: { findMany: mocks.findMany } } }));
vi.mock("@/lib/dto/learner-writing-rubric.server", () => ({ getLearnerWritingRubrics: vi.fn().mockResolvedValue(new Map()) }));
vi.mock("@/lib/dto/learner-question", () => ({ learnerQuestionPresentationSelect: {}, toLearnerQuestionDTO: mocks.dto }));
vi.mock("@/components/practice/PracticeClient", () => ({ PracticeClient: ({ questions }: { questions: Array<{ id: string }> }) => <p>{questions.map((q) => q.id).join(",")}</p> }));
import RandomPracticePage from "@/app/practice/random/page";

const candidate = (id: string, skillType: string) => ({ id, problem: { skillType, questionType: "MCQ", questions: [{ skillType, type: "MCQ", metadata: null }] } });

describe("random practice Listening boundary", () => {
  beforeEach(() => { vi.stubEnv("LISTENING_LEARNER_ENABLED", "0"); mocks.transaction.mockImplementation(async (callback) => callback({ question: { findMany: mocks.findMany } })); mocks.dto.mockImplementation((value) => ({ id: value.id })); mocks.findMany.mockResolvedValue([candidate("safe", "READING"), candidate("unsafe", "LISTENING")]); });
  afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

  it("does not render a question whose parent is Listening when disabled", async () => {
    const html = renderToStaticMarkup(await RandomPracticePage({ searchParams: Promise.resolve({ start: "1" }) }));
    expect(html).toContain("safe");
    expect(html).not.toContain("unsafe");
    expect(mocks.transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: "RepeatableRead" });
  });

  it("preserves Listening candidates when explicitly enabled", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    const html = renderToStaticMarkup(await RandomPracticePage({ searchParams: Promise.resolve({ start: "1" }) }));
    expect(html).toContain("unsafe");
  });
});
