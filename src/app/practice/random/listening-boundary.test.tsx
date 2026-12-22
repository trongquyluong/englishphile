import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findMany: vi.fn(), transaction: vi.fn(), dto: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ requireUser: vi.fn().mockResolvedValue({ id: "user" }) }));
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: mocks.transaction, question: { findMany: mocks.findMany } } }));
vi.mock("@/lib/dto/learner-writing-rubric.server", () => ({ getLearnerWritingRubrics: vi.fn().mockResolvedValue(new Map()) }));
vi.mock("@/lib/dto/learner-question", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/dto/learner-question")>();
  return { ...actual, toLearnerQuestionDTO: mocks.dto };
});
vi.mock("@/components/practice/PracticeClient", () => ({ PracticeClient: ({ questions }: { questions: Array<{ id: string }> }) => <p>{questions.map((q) => q.id).join(",")}</p> }));
import RandomPracticePage from "@/app/practice/random/page";

const candidate = (id: string, skillType: string) => ({ id, problem: { skillType, questionType: "MCQ", questions: [{ skillType, type: "MCQ", metadata: null }] } });

describe("random practice Listening boundary", () => {
  beforeEach(() => { vi.stubEnv("LISTENING_LEARNER_ENABLED", "0"); mocks.transaction.mockImplementation(async (callback) => callback({ question: { findMany: mocks.findMany } })); mocks.dto.mockImplementation((value) => ({ id: value.id })); mocks.findMany.mockImplementation(async (query) => query.take ? [{ id: "safe" }] : [candidate("safe", "READING"), candidate("unsafe", "LISTENING")]); });
  afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

  it("uses the database safety predicate and does not render an excluded Listening question", async () => {
    const html = renderToStaticMarkup(await RandomPracticePage({ searchParams: Promise.resolve({ start: "1" }) }));
    expect(html).toContain("safe");
    expect(html).not.toContain("unsafe");
    expect(mocks.findMany.mock.calls[0][0].where.AND).toEqual(expect.arrayContaining([{ skillType: { not: "LISTENING" } }]));
    expect(mocks.transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: "RepeatableRead" });
  });

  it("preserves Listening candidates when explicitly enabled", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    const html = renderToStaticMarkup(await RandomPracticePage({ searchParams: Promise.resolve({ start: "1" }) }));
    expect(html).toContain("unsafe");
  });

  it("omits metadata and parent relations from the disabled learner projection", async () => {
    const actual = await vi.importActual<typeof import("@/lib/dto/learner-question")>("@/lib/dto/learner-question");
    await RandomPracticePage({ searchParams: Promise.resolve({ start: "1" }) });
    const query = mocks.findMany.mock.calls[0][0];
    const { metadata: _metadata, ...metadataFree } = actual.learnerQuestionPresentationSelect;
    void _metadata;
    expect(query.select).toEqual({ ...metadataFree, reviewRevision: true });
    expect(query.select).not.toHaveProperty("metadata");
    expect(query.select).not.toHaveProperty("problem");
    expect(query.select).not.toHaveProperty("answer");
    expect(query.select).not.toHaveProperty("explanation");
    expect(mocks.dto).toHaveBeenCalledTimes(1);
    expect(mocks.dto.mock.calls[0][0]).not.toHaveProperty("problem");
  });

  it("keeps the existing enabled presentation projection and strips its parent relation", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    const actual = await vi.importActual<typeof import("@/lib/dto/learner-question")>("@/lib/dto/learner-question");
    await RandomPracticePage({ searchParams: Promise.resolve({ start: "1" }) });
    expect(mocks.findMany.mock.calls[0][0].select).toEqual({
      ...actual.learnerQuestionPresentationSelect,
      reviewRevision: true,
      problem: { select: { skillType: true, questionType: true, questions: { select: { skillType: true, type: true, metadata: true } } } },
    });
    expect(mocks.dto.mock.calls.every(([value]) => !("problem" in value))).toBe(true);
  });
});
