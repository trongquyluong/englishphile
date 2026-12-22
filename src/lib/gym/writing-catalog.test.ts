import { expect, it } from "vitest";
import { writingMinimumWords } from "@/lib/writing-grader-shared";
import { filterWritingRows, readWritingFilters, writingCatalogHref, writingRowStatus, type WritingCatalogRow } from "./writing-catalog";

const row: WritingCatalogRow = {
  slug: "one", level: "THPT", format: "essay", difficulty: "hard",
  title: "Đọc sâu", topic: "Reading habits", essayType: "Opinion essay", target: "300–350 từ", examOrigin: "Chuyên Hà Nội · Sở GD&ĐT",
  progress: { draftKey: "draft", status: "graded", submittedAt: 40 },
};

it("filters across school, format, difficulty, status and unaccented metadata", () => {
  const rows: WritingCatalogRow[] = [row, { ...row, slug: "two", level: "THCS" }, { ...row, slug: "three", difficulty: "medium" }];
  const params = { level: "THPT", format: "essay", difficulty: "hard", status: "draft", q: "doc sau ha noi opinion reading gddt" };
  const filters = readWritingFilters(params);
  expect(writingCatalogHref(filters)).toContain("level=THPT&format=essay");
  expect(filterWritingRows(rows, filters, new Map([["one", 50]]))).toEqual([row]);
  expect(filterWritingRows(rows, filters, new Map([["one", 40]]))).toEqual([]);
  expect(writingRowStatus(row, 39)).toBe("graded");
  expect(readWritingFilters({ level: "THCS", format: "report" }).format).toBe("all");
});

it("honors the minimum of a short authored summary and preserves the general minimum", () => {
  expect(writingMinimumWords("60–75 từ")).toBe(60);
  expect(writingMinimumWords("150–200 từ")).toBe(80);
  expect(writingMinimumWords()).toBe(80);
});
