import { describe, expect, it } from "vitest";
import {
  contestCatalogHref, contestCatalogProgress, defaultContestCatalogFilters as defaults, filterContestCatalog,
  getContestCatalogTitle, hasContestCatalogFilters, normalizeContestSearch, parseContestCatalogFilters,
  readContestCatalogUrl, type ContestCatalogEntry,
} from "./contest-catalog-filter";

function entry(title: string, slug = "", fields: Partial<ContestCatalogEntry> = {}): ContestCatalogEntry {
  return {
    slug, title, durationMinutes: 120, progress: "todo", state: "open", includeInEnded: false,
    ...getContestCatalogTitle(title, slug), ...fields,
  };
}

const access = { progressAvailable: true, listeningEnabled: true };

describe("contest catalog", () => {
  it("finds Vietnamese names, acronyms, fragments and years without accents", () => {
    const rows = [
      entry("[HSG] Thanh Hóa 2026–2027"), entry("[HSG] Thanh Hoá 2025 - 2026"), entry("[HSG] Hà Nội 2026–2027"),
      entry("[CHUYÊN] Phổ Thông Năng Khiếu HCM 2021 – 2022"), entry("[CHUYÊN] Phan Bội Châu 2026–2027"),
    ];
    expect(normalizeContestSearch("  ĐỀ\tTHỬ  Đà  Nẵng  ")).toBe("de thu da nang");
    expect(filterContestCatalog(rows, { ...defaults, q: "thanh hoa" })).toEqual(rows.slice(0, 2));
    expect(filterContestCatalog(rows, { ...defaults, q: "HÀ noi 2026" })).toEqual([rows[2]]);
    expect(filterContestCatalog(rows, { ...defaults, q: "ptnk" })).toEqual([rows[3]]);
    expect(filterContestCatalog(rows, { ...defaults, q: "phan boi chau" })).toEqual([rows[4]]);
    expect(filterContestCatalog(rows, { ...defaults, q: "2026" })).toHaveLength(4);
    expect(filterContestCatalog(rows, { ...defaults, q: "[chuyên]" })).toEqual(rows.slice(3));
    expect(getContestCatalogTitle("[HSG] Hà Nội", "ha-noi-2025-2026", "CHUYEN")).toMatchObject({
      examKind: "CHUYEN", displayTitle: "Hà Nội", session: "2025-2026",
    });
    expect(getContestCatalogTitle("Hà Nội", "ha-noi", "HSGQG").examKind).toBe("HSG");
  });

  it("combines kind, session, progress and format and respects unknown structure", () => {
    const writing = { questionCount: 80, hasWriting: true, autoScored: false, excludedListening: true };
    const auto = { questionCount: 90, hasWriting: false, autoScored: true, hasListening: true };
    const matching = entry("[HSG] Nghệ An 2026-2027", "", { progress: "in_progress", structure: writing });
    const rows = [matching, entry("[CHUYÊN] Nghệ An 2026-2027", "", { progress: "in_progress", structure: writing }),
      entry("[HSG] Nghệ An 2025-2026", "", { progress: "in_progress", structure: writing }),
      entry("[HSG] Hà Nội 2026-2027", "", { progress: "completed", structure: writing }),
      entry("[HSG] Hải Phòng 2026-2027", "", { progress: "in_progress", structure: auto }),
      entry("[HSG] Đà Nẵng 2026-2027", "", { progress: "in_progress" })];
    const filters = parseContestCatalogFilters({ kind: "HSG", session: "2026-2027", progress: "in_progress", format: "writing" }, access);
    expect(filterContestCatalog(rows, filters)).toEqual([matching]);
    expect(filterContestCatalog(rows, { ...filters, format: "full" })).toEqual([rows[4]]);
    expect(filterContestCatalog(rows, { ...filters, format: "no_listening" })).toEqual([matching]);
    expect(filterContestCatalog(rows, { ...filters, format: "auto" })).toEqual([rows[4]]);
    expect(contestCatalogProgress({ openId: "open", submittedId: "past" }, true)).toBe("in_progress");
    expect(contestCatalogProgress({ openId: null, submittedId: "past" }, true)).toBe("completed");
    expect(contestCatalogProgress(undefined, true)).toBe("todo");
    expect(contestCatalogProgress(undefined, false)).toBeNull();
  });

  it("keeps latest order and sorts by Vietnamese title, school year and duration", () => {
    const rows = [entry("[HSG] Đà Nẵng 2025–2026", "", { durationMinutes: 90 }),
      entry("[CHUYÊN] Bắc Ninh", "", { durationMinutes: null }), entry("[HSG] Duyên Hải 2026-2027")];
    expect(filterContestCatalog(rows, defaults)).toEqual(rows);
    expect(filterContestCatalog(rows, { ...defaults, sort: "title" })).toEqual([rows[1], rows[2], rows[0]]);
    expect(filterContestCatalog(rows, { ...defaults, sort: "session" })).toEqual([rows[2], rows[0], rows[1]]);
    expect(filterContestCatalog(rows, { ...defaults, sort: "duration" })).toEqual([rows[0], rows[2], rows[1]]);
  });

  it("round-trips supported URL values, discards unavailable ones and resets to the selected level", () => {
    const filters = parseContestCatalogFilters({ tab: "ended", q: "ha noi", kind: "CHUYEN", session: "2025–2026",
      progress: "completed", format: "no_listening", sort: "duration" }, access);
    const href = contestCatalogHref("thcs", filters);
    expect(readContestCatalogUrl(new URLSearchParams(href.split("?")[1]), access)).toEqual(filters);
    expect(hasContestCatalogFilters(filters)).toBe(true);
    expect(hasContestCatalogFilters(defaults)).toBe(false);
    expect(contestCatalogHref("thcs", defaults)).toBe("/contests?level=thcs");
    expect(parseContestCatalogFilters({ progress: "completed", format: "full", sort: "unsupported", session: ["2026-2027"] },
      { progressAvailable: false, listeningEnabled: false })).toEqual(defaults);
    expect(readContestCatalogUrl(new URLSearchParams("q=one&q=two"), access)).toEqual(defaults);
  });
});
