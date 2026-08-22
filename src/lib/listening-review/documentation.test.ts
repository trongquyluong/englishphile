import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

function readDocument(path: string): string {
  return readFileSync(resolve(process.cwd(), path), "utf8").replace(/\r\n/g, "\n");
}

describe("Listening review documentation contract", () => {
  it("records the implemented PR21A boundary without claiming real approval", () => {
    const workflow = readDocument("docs/PHASE_2_LISTENING_REVIEW_WORKFLOW.md");
    const qa = readDocument("docs/PHASE_2_CONTENT_QA_WORKFLOW.md");
    const audit = readDocument("docs/PHASE_2_PRODUCT_CONTENT_AUDIT.md");
    const handoff = readDocument("handoff.md");
    const all = [workflow, qa, audit, handoff].join("\n");

    for (const text of ["LISTENING_REVIEW_WORKFLOW_ENABLED=1", "mặc định tắt", "production", "404", "phase2-listening-pilot-001", "8 câu hỏi", "CONTENT_REVIEWER", "DELIVERY_REVIEWER", "không công khai tên thật", "append-only", "CANONICAL_SOURCE_CHANGED", "ASSET_01", "AT_TALKBACK_ANDROID", "thiết bị vật lý", "10 MiB", "5 MiB", "100 MiB", "Cache-Control: private, no-store", "12 tháng lịch", "PR21B", "PR22", "20/20", "608", "14 skip", "Private Blob", "không truy cập kho", "chưa áp dụng vào cơ sở dữ liệu thật"] as const) {
      expect(all).toContain(text);
    }

    expect(all).toMatch(/chỉ.*synthetic|synthetic.*chỉ/i);
    expect(all).toMatch(/không.*(migration|import|publication|deploy)/i);
    expect(all).not.toMatch(/tất cả\s+8\s+câu hỏi\s+(đã )?được phê duyệt/i);
    expect(all).not.toMatch(/sẵn sàng phát hành|release-ready/i);
  });
});
