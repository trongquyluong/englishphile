import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const DOCUMENTS = {
  workflow: "docs/PHASE_2_LISTENING_REVIEW_WORKFLOW.md",
  qa: "docs/PHASE_2_CONTENT_QA_WORKFLOW.md",
  audit: "docs/PHASE_2_PRODUCT_CONTENT_AUDIT.md",
  handoff: "handoff.md",
  humanReview: "docs/PHASE_2_LISTENING_HUMAN_REVIEW.md",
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

const EVIDENCE_MAPPING_LINE = "Bằng chứng chấp nhận đúng mapping: `SCREENSHOT` → `image/png`, `image/jpeg`, `image/webp`; `TEXT_LOG` → `text/plain`; `STRUCTURED_LOG` → `application/json`; `SCREEN_RECORDING` → `video/mp4`, `video/webm`. Giới hạn là `SCREENSHOT` 10 MiB, `TEXT_LOG` 5 MiB, `STRUCTURED_LOG` 5 MiB và `SCREEN_RECORDING` 100 MiB.";
const PR21A1_LINE = "PR21A.1 chỉ sửa hai browser trong ma trận đại diện: iOS vật lý + VoiceOver dùng Safari; Windows vật lý + NVDA dùng Edge. Bốn cell khả thi vẫn phủ đúng 19 mã; bước này không phải review người thật hoặc bằng chứng PR21B.";
const PR21B_LINE = "PR21B phải thực hiện review người thật với evidence thật, quyền/chính sách vận hành đã phê duyệt, thiết bị/browser/accessibility thực tế và quyết định nội dung độc lập.";
const PR22_LINE = "PR22 chỉ được staging có kiểm soát sau PR21B, migration an toàn, provisioning store, import và publication được cấp quyền riêng; không suy diễn bất kỳ bước nào đã hoàn tất.";
const PR21A_HISTORY_LINE = "PR21A vẫn là bằng chứng lịch sử synthetic; không phải review người thật, không phải bằng chứng Preview/provider thật.";
const PR21A1_CORRECTION_LINE = "PR21A.1 chỉ là correction của ma trận khả thi; không phải review người thật hoặc kết quả PR21B.";
const PR21B_BLOCKED_LINE = "PR21B checkpoint ngày 2026-08-25 ghi nhận kết quả Preview thực tế `BLOCKED_OTHER` vì các checkpoint người thật bắt buộc chưa hoàn tất; đây không phải phiên review người thật đã hoàn tất.";
const PR22_BLOCKED_LINE = "PR22 vẫn cần ủy quyền riêng và chưa hoàn tất; `BLOCKED_OTHER` không mở khóa PR22.";
const PRODUCTION_BOUNDARY_LINE = "Không truy cập hoặc thay đổi Englishphile Production hiện hữu; mã nguồn vẫn fail-closed nên workflow không khả dụng ở Production.";

function assertWorkflowContract(text: string): void {
  expectText(text, [
    EVIDENCE_MAPPING_LINE,
    "`npm.cmd run --silent review:listening:export -- --actor-user-id <id> --session-id <id>` ghi registry ra stdout.",
    "`npm.cmd run --silent review:listening:export -- --actor-user-id <id> --session-id <id> --output <tệp>` ghi ra tệp an toàn.",
    "`npm.cmd run --silent review:listening:export -- --help` chỉ in hướng dẫn giới hạn.",
    "`npm.cmd run review:listening:retention` mặc định là dry-run.",
    "`npm.cmd run review:listening:retention -- --dry-run` chạy dry-run tường minh.",
    PR21A1_LINE, PR21B_LINE, PR22_LINE,
    "PR21A chỉ là synthetic; không có review người thật, human sign-off hay kết quả thiết bị thật.",
    "Không có bằng chứng tương tác DB thành công; DB đã cấu hình có thể đã nhận lần đọc, nhưng không có lệnh DB/query/migration/seed/import/publication rõ ràng nào được chạy.",
    "Không có kho Blob được provisioned hoặc truy cập, migration được áp dụng, import, publication hay deploy.",
    "PR21A không release-ready và không có 8/8 câu hỏi đã được duyệt.",
  ]);
  for (const affirmative of ["\n8/8 câu hỏi đã được duyệt.", "\n8/8 câu hỏi đã phê duyệt.", "\nListening pilot is release ready.", "\nListening pilot release-ready.", "\nPR21A is release ready.", "\nPR21A sẵn sàng phát hành."]) {
    if (text.includes(affirmative)) throw new Error("Affirmative workflow claim is forbidden.");
  }
}

function assertNoAffirmativeApprovalClaim(text: string): void {
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    const claim = /(?:8\/8|tất cả 8)\s+câu hỏi (?:đã )?(?:được )?(?:duyệt|phê duyệt)|all eight questions approved|all 8 questions approved|Listening pilot is release[-\s]+ready|release readiness|(?:real\s+)?human sign[-\s]?off is complete|sẵn sàng phát hành/i.test(sentence);
    const negated = /\b(?:không|chưa|not|no|never)\b/i.test(sentence);
    if (claim && !negated) throw new Error("Affirmative approval/release claim is forbidden.");
  }
}

describe("Listening review documentation contract", () => {
  const workflow = readDocument(DOCUMENTS.workflow);
  const qa = readDocument(DOCUMENTS.qa);
  const audit = readDocument(DOCUMENTS.audit);
  const handoff = readDocument(DOCUMENTS.handoff);
  const humanReview = readDocument(DOCUMENTS.humanReview);

  it("records the human-gated blocked PR21B checkpoint without unlocking PR22", () => {
    expectText(humanReview, [
      "Outcome: `BLOCKED`",
      "Category: `BLOCKED_OTHER`",
      "The mandatory human gates—distinct Preview-account registration and the physical-device/continuous review session—remain incomplete.",
      "PR22 remains separately authorized and blocked.",
      "No human-review, account, question, coverage, registry, or retention result is claimed.",
    ]);

    for (const document of [workflow, qa, audit, handoff]) {
      expectText(document, [
        PR21A_HISTORY_LINE,
        PR21A1_CORRECTION_LINE,
        PR21B_BLOCKED_LINE,
        PR22_BLOCKED_LINE,
        PRODUCTION_BOUNDARY_LINE,
      ]);
      expect(document).not.toContain("PR22 đã được mở khóa");
      expect(document).not.toContain("PR22 is unlocked");
      expect(document).not.toContain("PR21B FINALIZED + PASS");
      expect(document).not.toContain("BLOCKED_PROVIDER");
    }
    expect(humanReview).not.toContain("BLOCKED_PROVIDER");
    expect(humanReview).not.toContain("provider-isolation");
  });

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

  it("binds complete workflow sentences and rejects claim mutations", () => {
    assertWorkflowContract(workflow);
    for (const mutated of [
      workflow.replace("`SCREENSHOT` 10 MiB", "`SCREENSHOT` 5 MiB"),
      workflow.replace(/npm\.cmd run --silent review:listening:export/g, "npm.cmd run review:listening:export"),
      workflow.replace(PR21B_LINE, PR22_LINE),
      workflow.replace("PR21A không release-ready và không có 8/8 câu hỏi đã được duyệt.", ""),
      `${workflow}\nListening pilot is release ready.`,
      `${workflow}\n8/8 câu hỏi đã được duyệt.`,
    ]) expect(() => assertWorkflowContract(mutated)).toThrow();
  });

  it("rejects affirmative claims and accepts sentence-scoped negations in every document", () => {
    for (const document of [workflow, qa, audit, handoff]) {
      assertNoAffirmativeApprovalClaim(document);
      for (const affirmative of ["8/8 câu hỏi đã được duyệt.", "8/8 câu hỏi đã phê duyệt.", "Tất cả 8 câu hỏi đã được phê duyệt.", "all eight questions approved.", "Listening pilot is release ready.", "Listening pilot is release-ready.", "release readiness is complete.", "real human sign-off is complete.", "PR21A sẵn sàng phát hành."]) {
        expect(() => assertNoAffirmativeApprovalClaim(`${document}\n${affirmative}`)).toThrow();
      }
      for (const negated of ["Không đúng khi nói tất cả 8 câu hỏi đã được phê duyệt.", "Chưa có 8/8 câu hỏi được duyệt.", "All eight questions are not approved.", "Listening pilot is not release ready.", "Listening pilot is not release-ready.", "No release readiness is claimed.", "real human sign-off is not complete.", "no human signoff is complete."]) {
        expect(() => assertNoAffirmativeApprovalClaim(negated)).not.toThrow();
        expect(() => assertNoAffirmativeApprovalClaim(`${document}\n${negated}`)).not.toThrow();
      }
    }
    expect(() => {
      assertWorkflowContract(`${workflow}\nKhông đúng khi nói tất cả 8 câu hỏi đã được phê duyệt.`);
      assertNoAffirmativeApprovalClaim(`${workflow}\nKhông đúng khi nói tất cả 8 câu hỏi đã được phê duyệt.`);
    }).not.toThrow();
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
  });

  it("keeps each Task 15 document free of mixed line endings", () => {
    for (const path of Object.values(DOCUMENTS)) {
      const bytes = documentBytes(path).toString("utf8");
      expect(bytes.includes("\r\n") && /(^|[^\r])\n/.test(bytes)).toBe(false);
    }
  });
});
