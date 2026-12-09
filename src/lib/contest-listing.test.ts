import { describe, expect, it } from "vitest";
import { contestListingState, contestTabs } from "./contest-listing";

describe("contest listing state", () => {
  const start = new Date("2026-12-09T05:00:00Z");
  const end = new Date("2026-12-09T06:00:00Z");
  const live = { contestType: "LIVE_CONTEST", status: "SCHEDULED", startsAt: start, endsAt: end } as const;

  it("uses half-open boundaries and keeps four distinct filters", () => {
    expect(contestTabs.map(tab => tab.id)).toEqual(["all", "open", "ongoing", "ended"]);
    expect(contestListingState(live, new Date(+start - 1), true, false)).toBe("upcoming");
    expect(contestListingState(live, start, true, false)).toBe("ongoing");
    expect(contestListingState(live, new Date(+end - 1), true, false)).toBe("ongoing");
    expect(contestListingState(live, end, true, false)).toBe("ended");
    expect(contestListingState(live, start, false, false)).toBe("unavailable");
  });

  it("keeps playable ended exams open and closed live contests ended", () => {
    const ended = { ...live, startsAt: null, endsAt: null, status: "ENDED" } as const;
    expect(contestListingState({ ...ended, contestType: "PAST_EXAM" }, end, false, true)).toBe("open");
    expect(contestListingState({ ...ended, contestType: "PAST_EXAM" }, end, true, false)).toBe("open");
    expect(contestListingState(ended, end, true, false)).toBe("ended");
  });
});
