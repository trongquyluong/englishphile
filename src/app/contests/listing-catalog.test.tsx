import { Prisma } from "@prisma/client";
import { Children, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ContestCatalogBrowser } from "@/components/contests/ContestCatalogBrowser";
import ContestsPage, { generateMetadata } from "./page";

const mocks = vi.hoisted(() => ({ user: vi.fn(), findMany: vi.fn(), raw: vi.fn(), transaction: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: vi.fn(), useSearchParams: () => null }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/lib/prisma", () => ({ prisma: { contest: { findMany: mocks.findMany }, $queryRaw: mocks.raw, $transaction: mocks.transaction } }));

const hanoi = {
  id: "hanoi", slug: "ha-noi-test-catalog", title: "[CHUYÊN] Hà Nội 2026 – 2027",
  contestType: "PAST_EXAM", status: "ENDED", visibility: "PUBLIC",
  startsAt: null, endsAt: null, durationMinutes: 120, _count: { problems: 0, sections: 0 },
  timedMockPaper: { contestId: "hanoi" },
};
const thanhHoa = {
  ...hanoi, id: "thanh-hoa", slug: "thanh-hoa", title: "[HSG] Thanh Hoá 2025 - 2026", timedMockPaper: null,
  _count: { problems: 1, sections: 0 },
};
const paper = {
  version: "synthetic-catalog-paper", excludedListening: true,
  registration: {
    version: 1, slug: hanoi.slug, level: "THCS", kind: "CHUYEN", durationMinutes: 120, scoreScale: 1,
    originalPoints: 2, originalQuestions: 2,
    omitted: [{ category: "LISTENING", title: "OMISSION_SENTINEL", reason: "OMISSION_REASON_SENTINEL", points: 1, questions: 1 }],
  },
  source: { url: "https://example.com/", rightsBasis: "Synthetic fixture" },
  sections: [{ id: "writing", category: "WRITING", title: "SECTION_SENTINEL", instructions: "", questions: [{
    id: "essay", type: "writing", prompt: "PROMPT_SENTINEL", points: 1, originalNumber: 1,
    rubric: [{ id: "argument", label: "Argument", max: 1, anchors: "ANCHORS_SENTINEL" }],
    modelAnswer: "MODEL_ANSWER_SENTINEL", choices: [],
  }] }],
};

function browserProps(tree: ReactNode): string | undefined {
  for (const child of Children.toArray(tree)) {
    if (!isValidElement<{ children?: ReactNode }>(child)) continue;
    if (child.type === ContestCatalogBrowser) return JSON.stringify(child.props);
    const nested = browserProps(child.props.children);
    if (nested) return nested;
  }
}

function page(query: Record<string, string> = {}) {
  return ContestsPage({ searchParams: Promise.resolve({ level: "thcs", ...query }) });
}

beforeEach(() => {
  vi.stubEnv("TIMED_MOCK_ENABLED", "1");
  vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
  mocks.user.mockResolvedValue(null);
  mocks.findMany.mockImplementation(async ({ select }) => select.timedMockPaper.select.paper
    ? [{ ...hanoi, timedMockPaper: { paper } }] : [hanoi, thanhHoa]);
  mocks.raw.mockResolvedValue([{ id: "thanh-hoa", questionCount: 80, hasWriting: false, autoScored: true }]);
  mocks.transaction.mockImplementation(async fn => fn({ contest: { findMany: mocks.findMany }, $queryRaw: mocks.raw }));
});
afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); });

describe("Contests catalog on the server", () => {
  it("renders filters and exam rows in the first response for a bare URL", async () => {
    const html = renderToStaticMarkup(await ContestsPage({ searchParams: Promise.resolve({}) }));
    expect(html).toContain("Danh sách đề THPT");
    expect(html).toContain('aria-label="Tìm và lọc đề"');
    expect(html).toContain("Thanh Hoá");
  });

  it("keeps the level picker visible when the catalog tables are missing", async () => {
    mocks.findMany.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError("Missing table", {
      code: "P2021", clientVersion: "test",
    }));
    const html = renderToStaticMarkup(await ContestsPage({ searchParams: Promise.resolve({}) }));
    expect(html).toContain("Danh sách đề THPT");
    expect(html).toContain("Chưa tải được danh sách đề");
    expect(html).toContain('href="/gym"');
  });

  it("uses URL filters in the initial HTML and projects only a lightweight playable mock summary", async () => {
    const tree = await page({ q: "ha noi", kind: "CHUYEN", session: "2026-2027", format: "writing", sort: "session" });
    const html = renderToStaticMarkup(tree);
    expect(html).toContain("Hiển thị 1 / 2 đề");
    expect(html).toContain("Năm học 2026 – 2027 · 1 đề");
    expect(html).toContain(">Chuyên</span>");
    expect(html).toContain('value="writing" selected="">Có Writing</option>');
    const row = html.match(/<article\b[^>]*>.*?<\/article>/)?.[0];
    expect(row).toContain("120 phút");
    expect(row).toContain("1 câu");
    expect(row).toContain("Không có Nghe");
    expect(row).not.toMatch(/2026–2027|Có Writing|Lược Nghe/);
    expect(html).not.toContain("Thanh Hoá");
    expect(html).not.toMatch(/Trạng thái của tôi|Đã hoàn thành|Chưa làm|Chọn nhanh/);
    expect(mocks.raw.mock.calls.every(([sql]) => !sql.join("").includes("Attempt"))).toBe(true);
    expect(browserProps(tree)).toContain('"questionCount":1');
    expect(browserProps(tree)).not.toMatch(/SENTINEL|"paper"|"rubric"|"registration"/);
    expect(mocks.findMany).toHaveBeenCalledTimes(2);
    expect(mocks.raw).toHaveBeenCalledTimes(1);
  });

  it("retains the legacy ended tab and offers a local reset for empty results", async () => {
    const ended = renderToStaticMarkup(await page({ tab: "ended" }));
    expect(ended).toContain("Hà Nội");
    expect(ended).not.toContain("Thanh Hoá");
    const empty = renderToStaticMarkup(await page({ q: "không có đề này" }));
    expect(empty).toContain("Hiển thị 0 / 2 đề");
    expect(empty).toContain('class="empty-note"');
    expect(empty).toContain("Đặt lại bộ lọc");
    expect(empty).toContain("Xem đề THPT");
    expect(empty).not.toContain('href="/gym"');
  });

  it("filters the learner's own active mock attempt and keeps its resume link", async () => {
    mocks.user.mockResolvedValue({ id: "current-learner" });
    mocks.raw.mockImplementation(async (sql: TemplateStringsArray) => sql.join("").includes('FROM "TimedMockAttempt"')
      ? [{ contestId: "hanoi", openId: "my-attempt", submittedId: null, expired: false, result: null }]
      : []);
    const html = renderToStaticMarkup(await page({ progress: "in_progress" }));
    expect(html).toContain("Hiển thị 1 / 2 đề");
    expect(html).toContain("Trạng thái của tôi");
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('data-progress="in_progress"');
    expect(html).toContain('data-intent="resume"');
    expect(html).toContain("Làm tiếp");
    expect(html).not.toContain("Chọn nhanh");
    expect(html).toContain(`href="/contests/${hanoi.slug}/mock?attempt=my-attempt"`);
    expect(html).not.toContain("Thanh Hoá");
    expect(mocks.raw.mock.calls.some(call => call.includes("current-learner"))).toBe(true);
  });

  it("chooses the first public, startable unattempted paper under the current filters", async () => {
    mocks.user.mockResolvedValue({ id: "current-learner" });
    const open = { ...thanhHoa, status: "LIVE" };
    const privatePaper = { ...open, id: "private", slug: "private", visibility: "PRIVATE" };
    mocks.findMany.mockImplementation(async ({ select }) => select.timedMockPaper.select.paper
      ? [{ ...hanoi, timedMockPaper: { paper } }] : [hanoi, privatePaper, { ...thanhHoa, id: "ended", slug: "ended", contestType: "LIVE_CONTEST" }, open]);

    const html = renderToStaticMarkup(await page({ q: "thanh hoa", progress: "todo" }));
    expect(html).toContain("Hiển thị 3 / 4 đề");
    expect(html).toContain("Đã hoàn thành 0/4 đề");
    expect(html).toContain('data-progress="todo"');
    expect(html).toMatch(/<a [^>]*href="\/contests\/thanh-hoa#contest-start"[^>]*>Chọn nhanh 1 đề chưa làm<\/a>/);

    const unavailable = renderToStaticMarkup(await page({ q: "thanh hoa", tab: "ended", progress: "todo" }));
    expect(unavailable).toContain("Hiển thị 1 / 4 đề");
    expect(unavailable).not.toContain("Chọn nhanh");
  });

  it("filters completed papers, keeps their review link, and hides the quick choice", async () => {
    mocks.user.mockResolvedValue({ id: "current-learner" });
    mocks.raw.mockImplementation(async (sql: TemplateStringsArray) => sql.join("").includes('FROM "TimedMockAttempt"')
      ? [{ contestId: "hanoi", openId: null, submittedId: "my-submission", expired: false, result: null }]
      : []);
    const html = renderToStaticMarkup(await page({ progress: "completed" }));
    expect(html).toContain("Hiển thị 1 / 2 đề");
    expect(html).toContain("Đã hoàn thành 1/2 đề");
    expect(html).toContain('data-progress="completed"');
    expect(html).toContain(`href="/contests/${hanoi.slug}/mock?attempt=my-submission"`);
    expect(html).not.toMatch(/Thanh Hoá|Chọn nhanh/);
  });

  it("omits every Listening structure field and filter when disabled, including forced URL values", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.raw.mockResolvedValue([{ id: "thanh-hoa", questionCount: 80, autoScored: true, hasListening: true, excludedListening: true }]);
    const tree = await page({ format: "no_listening" });
    const html = renderToStaticMarkup(tree);
    expect(html).toContain("Hà Nội");
    expect(html).toContain("Thanh Hoá");
    expect(html).not.toMatch(/Lược Nghe|Có Nghe|Không có Nghe|Đủ kỹ năng|no_listening|OMISSION_SENTINEL/);
    expect(browserProps(tree)).not.toMatch(/listeningEnabled|hasListening|excludedListening|no_listening|SENTINEL/);
    expect(mocks.raw.mock.calls[0][0].join("")).not.toContain("hasListening");
  });

  it.each(["q", "kind", "session", "progress", "format", "sort", "tab", "province"])("sets noindex for %s without changing the level canonical", async key => {
    vi.stubEnv("VERCEL_ENV", "production");
    const query = { level: "thcs" };
    const metadata = await generateMetadata({ searchParams: Promise.resolve({ ...query, [key]: "selected" }) });
    expect(metadata.robots).toEqual({ index: false, follow: true });
    expect(metadata.alternates?.canonical).toBe("https://englishphile.vn/contests?level=thcs");
    expect((await generateMetadata({ searchParams: Promise.resolve(query) })).robots).toEqual({ index: true, follow: true });
  });
});
