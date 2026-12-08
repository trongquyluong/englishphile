import { describe, expect, it } from "vitest";
import { summarizeContestScore } from "@/lib/contest-card-score";
import { summarizeMockScore } from "@/lib/timed-mock/published-score";

describe("personal Contest card scores", () => {
  it.each([
    ["ha-noi", 125, 170, 10],
    ["nghe-an", 146, 200, 1],
    ["hai-phong", 58, 65, 1],
    ["hai-phong", 58, 70, 1],
    ["hai-phong", 0, 70, 1],
  ])("uses the stored %s scale and maximum for %d / %d", (edition, total, max, scale) => {
    expect(summarizeMockScore({ edition, excludedListening: true, result: { total, max, pending: null, sections: [] } }, true))
      .toEqual({ total, max, scale, sections: [] });
  });

  it("keeps disclosed sections with pending writing and omits disabled Listening points and total", () => {
    const snapshot = {
      edition: "nghe-an",
      excludedListening: false,
      result: {
        max: 200, total: 146, pending: null,
        sections: [
          { category: "LISTENING", points: 50, max: 50 },
          { category: "READING", points: 55, max: 70 },
          { category: "WRITING", points: 41, max: 60 },
        ],
      },
    } as const;
    const result = { ...snapshot.result, sections: [...snapshot.result.sections] };
    const hidden = summarizeMockScore({ ...snapshot, result }, false);
    expect(hidden).toMatchObject({ total: null, max: null, note: "Điểm sơ bộ",
      sections: [{ label: "Đọc", points: 55 }, { label: "Viết", points: 41 }] });
    expect(summarizeMockScore({ ...snapshot, result: { ...result, pending: "waiting", total: null } }, false))
      .toMatchObject({ sections: [{ label: "Đọc", points: 55 }, { label: "Viết", points: null, note: "Chờ chấm" }] });
  });

  it("supports total-only legacy results without disclosing unrelated or unfinalized payloads", () => {
    const legacy = { status: "SUBMITTED", submittedAt: new Date(), score: 0, total: 20, answersJson: null };
    expect(summarizeContestScore(legacy)).toEqual({ total: 0, max: 20, scale: 1, sections: [] });
    expect(summarizeContestScore({ ...legacy, status: "IN_PROGRESS" })).toBeNull();
    expect(summarizeContestScore({ ...legacy, answersJson: { version: 99 } })).toBeNull();
  });
});
