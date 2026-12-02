import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { ProblemListItem } from "@/lib/problem-types";

vi.mock("@/components/problems/ProblemStatusIcon", () => ({ ProblemStatusIcon: () => <span>TEST_PROGRESS_ICON</span> }));
import { ProblemTable } from "./ProblemTable";

const problem = {
  id: "fixture", slug: "fixture", title: "Bài luyện", skillType: "READING", difficulty: "B2",
  status: "NOT_ATTEMPTED", contentStatus: "PUBLISHED", acceptanceRate: null,
  sourceCollection: null, problemTopics: [],
} as unknown as ProblemListItem;

describe("problem table progress boundary", () => {
  it("does not present fabricated progress when history is unavailable", () => {
    expect(renderToStaticMarkup(<ProblemTable problems={[problem]} showProgress={false} />)).not.toContain("TEST_PROGRESS_ICON");
    expect(renderToStaticMarkup(<ProblemTable problems={[problem]} showProgress />)).toContain("TEST_PROGRESS_ICON");
  });
});
