import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const DOCUMENTS = {
  workflow: "docs/PHASE_2_LISTENING_REVIEW_WORKFLOW.md",
  qa: "docs/PHASE_2_CONTENT_QA_WORKFLOW.md",
  audit: "docs/PHASE_2_PRODUCT_CONTENT_AUDIT.md",
  handoff: "handoff.md",
} as const;

function documentBytes(path: string): Buffer {
  return readFileSync(resolve(process.cwd(), path));
}

function readDocument(path: string): string {
  return documentBytes(path).toString("utf8").replace(/\r\n/g, "\n");
}

function expectText(text: string, values: readonly string[]): void {
  for (const value of values) expect(text).toContain(value);
}

describe("Listening review documentation contract", () => {
  const workflow = readDocument(DOCUMENTS.workflow);
  const qa = readDocument(DOCUMENTS.qa);
  const audit = readDocument(DOCUMENTS.audit);
  const handoff = readDocument(DOCUMENTS.handoff);

  it("binds feature hiding to every admin page and API surface", () => {
    expectText(workflow, [
      "LISTENING_REVIEW_WORKFLOW_ENABLED=1", "mặc định tắt",
      "Trang admin và toàn bộ API Listening review đều trả 404 khi tính năng tắt hoặc ở production.",
    ]);
    expectText(qa, ["trang admin và toàn bộ API Listening review trả 404 khi tắt hoặc ở production"]);
    expectText(audit, ["trang admin và toàn bộ API review 404 khi tắt/production"]);
    expectText(handoff, ["Admin pages and every Listening review API return a generic 404 when disabled or in Production"]);
  });

  it("records the canonical review, roles, revisions, and exact delivery matrix", () => {
    expectText(workflow, [
      "phase2-listening-pilot-001", "8 câu hỏi", "CONTENT_REVIEWER", "DELIVERY_REVIEWER",
      "không công khai tên thật", "append-only", "CANONICAL_SOURCE_CHANGED", "thiết bị vật lý",
      "ASSET_01`, `ASSET_02`, `LISTENING_MCQ`, `LISTENING_SHORT_ANSWER`, `FLOW_PRACTICE`, `FLOW_DIAGNOSTIC`, `FLOW_CONTEST`, `BROWSER_CHROME`, `BROWSER_EDGE`, `BROWSER_FIREFOX`, `BROWSER_SAFARI`, `OS_ANDROID`, `OS_IOS`, `PHYSICAL_ANDROID`, `PHYSICAL_IOS`, `CLOUD_DEVICE`, `AT_NVDA_WINDOWS`, `AT_VOICEOVER_MACOS_OR_IOS`, `AT_TALKBACK_ANDROID",
    ]);
  });

  it("records exact evidence, retention, callback, and command boundaries", () => {
    expectText(workflow, [
      "SCREENSHOT` → `image/png`, `image/jpeg`, `image/webp`", "TEXT_LOG` → `text/plain`",
      "STRUCTURED_LOG` → `application/json`", "SCREEN_RECORDING` → `video/mp4`, `video/webm`",
      "10 MiB", "5 MiB", "100 MiB", "Cache-Control: private, no-store", "X-Content-Type-Options: nosniff",
      "PENDING` → `READY_FOR_VERIFICATION", "PATCH xác thực tách riêng", "đọc lại Blob private", "VERIFIED",
      "24 giờ", "12 tháng lịch", "review:listening:retention -- --dry-run", "mặc định là dry-run",
      "review:listening:export -- --actor-user-id <id> --session-id <id> [--output <tệp>]",
    ]);
  });

  it("keeps measured evidence and non-claims scoped to their owning sections", () => {
    expectText(workflow, [
      "20260813010000_add_listening_review_workflow", "20260822102000_add_listening_evidence_ready_state",
      "generated/inspected", "chưa áp dụng vào cơ sở dữ liệu thật", "Private Blob", "không truy cập kho Blob",
      "20/20", "608 test với 14 skip", "Ordinary local builds", "có thể đã nhận các lần đọc", "PR21B", "PR22",
    ]);
    expectText(qa, ["PR20 audit giữ nguyên là lịch sử"]);
    expectText(audit, ["các số PR20 ở trên vẫn là lịch sử"]);
    expectText(handoff, ["Task 14 measured only a synthetic 20/20 focused run", "PR21B", "PR22"]);
    for (const document of [workflow, qa, audit, handoff]) {
      expect(document).not.toMatch(/tất cả\s+8\s+câu hỏi\s+(đã )?được phê duyệt/i);
      expect(document).not.toMatch(/Listening pilot (is )?release-ready/i);
      expect(document).not.toMatch(/real human sign-off (is )?complete/i);
    }
  });

  it("keeps each Task 15 document free of mixed line endings", () => {
    for (const path of Object.values(DOCUMENTS)) {
      const bytes = documentBytes(path).toString("utf8");
      expect(bytes.includes("\r\n") && /(^|[^\r])\n/.test(bytes)).toBe(false);
    }
  });
});
