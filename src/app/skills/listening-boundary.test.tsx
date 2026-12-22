import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ groupBy: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { problem: { groupBy: mocks.groupBy } } }));
import SkillsPage from "./page";

describe("skill discovery Listening boundary", () => {
  beforeEach(() => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.groupBy.mockResolvedValue([{ skillType: "LISTENING", _count: { _all: 9 } }]);
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

  it("hides Listening and avoids unverified counts for mixed parents when disabled", async () => {
    const html = renderToStaticMarkup(await SkillsPage());
    expect(html).not.toContain("skill=LISTENING");
    expect(html).not.toContain("9 bài");
    expect(html).toContain("Số lượng bài tạm thời chưa khả dụng");
    expect(mocks.groupBy).not.toHaveBeenCalled();
  });

  it("preserves the skill list and counts when enabled", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    const html = renderToStaticMarkup(await SkillsPage());
    expect(html).toContain('href="/gym/listening"');
    expect(html).toContain("9 bài");
    expect(mocks.groupBy).toHaveBeenCalledOnce();
  });
});
