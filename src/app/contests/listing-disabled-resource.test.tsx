import { Prisma } from "@prisma/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ user: vi.fn(), findMany: vi.fn(), transaction: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", async importOriginal => ({
  ...await importOriginal<typeof import("next/navigation")>(),
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/lib/prisma", () => ({ prisma: { contest: { findMany: mocks.findMany }, $transaction: mocks.transaction } }));
import ContestsPage from "./page";

afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

describe("disabled Listening contest discovery resource boundary", () => {
  it("uses a bounded metadata-free conservative query in one snapshot", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.user.mockResolvedValue({ id: "fixture-user" });
    mocks.findMany.mockResolvedValue([]);
    mocks.transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn({ contest: { findMany: mocks.findMany } }));

    const html = renderToStaticMarkup(await ContestsPage({ searchParams: Promise.resolve({ level: "thcs" }) }));

    expect(mocks.transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: "RepeatableRead" });
    const query = mocks.findMany.mock.calls[0][0];
    expect(query.take).toBe(51);
    expect(query.select.problems).toBeUndefined();
    expect(query.select.sections).toBeUndefined();
    expect(query.select.attempts).toBeUndefined();
    expect(query.where.AND).toEqual(expect.arrayContaining([
      { problems: { none: { problem: { is: { OR: [
        { skillType: "LISTENING" },
        { questionType: { in: ["LISTENING_MCQ", "LISTENING_SHORT_ANSWER"] } },
        { questions: { some: { OR: [
          { skillType: "LISTENING" },
          { type: { in: ["LISTENING_MCQ", "LISTENING_SHORT_ANSWER"] } },
          { metadata: { not: Prisma.AnyNull } },
        ] } } },
      ] } } } } },
      { sections: { none: { OR: [
        { skillType: "LISTENING" },
        { audioUrl: { not: null } },
        { transcript: { not: null } },
        { metadata: { not: Prisma.AnyNull } },
        { questions: { some: { OR: [
          { type: { in: ["LISTENING_MCQ", "LISTENING_SHORT_ANSWER"] } },
          { metadata: { not: Prisma.AnyNull } },
        ] } } },
      ] } } },
    ]));
    expect(html).toContain("Danh sách có thể chưa đầy đủ");
    expect(html).not.toContain("Chưa có contest đang mở");
  });

  it("never renders the 51st sentinel or a fabricated attempt status", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.user.mockResolvedValue({ id: "fixture-user" });
    mocks.transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn({ contest: { findMany: mocks.findMany } }));
    const rows = Array.from({ length: 51 }, (_, i) => ({
      id: `contest-${i}`, slug: `contest-${i}`, title: `Đề ${i}`, contestType: "PAST_EXAM", status: "LIVE", visibility: "PUBLIC",
      startsAt: null, endsAt: null, provinceCode: i === 50 ? "hai-phong" : "ha-noi", _count: { problems: 1, sections: 0 },
    }));
    mocks.findMany.mockResolvedValueOnce(rows).mockResolvedValueOnce(rows.slice(50));

    const html = renderToStaticMarkup(await ContestsPage({ searchParams: Promise.resolve({ level: "thcs" }) }));
    expect(html).not.toContain("Đề 50");
    expect(html).toContain('<option value="hai-phong">Hải Phòng</option>');
    expect(mocks.findMany.mock.calls[1][0].cursor).toEqual({ id: "contest-50" });
    expect(html).toContain("Danh sách có thể chưa đầy đủ");
    expect(html).not.toContain("Chưa làm");

    mocks.findMany.mockResolvedValueOnce(rows).mockResolvedValueOnce(rows.slice(50));
    const filtered = renderToStaticMarkup(await ContestsPage({
      searchParams: Promise.resolve({ level: "thcs", province: "hai-phong", tab: "open" }),
    }));
    expect(filtered).toContain("Đề 50");
    expect(filtered).not.toContain("Đề 49");
  });
});
