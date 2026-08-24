"use client";

import type { CanonicalListeningSnapshot, ReviewResult } from "@/lib/listening-review/types";
import type { CurrentReviewRevisionDto, DeliveryReviewerCanonicalSourceDto } from "@/lib/listening-review/view";
import { parseDeliveryCell } from "@/components/admin/listening-review/DeliveryReviewPanel";

type DeliveryCell = DeliveryReviewerCanonicalSourceDto["cells"][number];

type ReviewNavigatorProps = {
  snapshot: CanonicalListeningSnapshot;
  cells: readonly DeliveryCell[];
  revisions: readonly CurrentReviewRevisionDto[];
  audience: "CONTENT_REVIEWER" | "DELIVERY_REVIEWER";
  selectedQuestionId: string | null;
  selectedCellKey: string | null;
  onSelectQuestion: (questionId: string) => void;
  onSelectCell: (cellKey: string) => void;
};

const RESULT_LABELS: Readonly<Record<ReviewResult, string>> = {
  PASS: "Đạt",
  NEEDS_CHANGES: "Cần chỉnh sửa",
  BLOCKED: "Bị chặn",
};

const FLOW_LABELS = { PRACTICE: "Luyện tập", DIAGNOSTIC: "Chẩn đoán", CONTEST: "Contest" } as const;
const BROWSER_LABELS = { CHROME: "Chrome", EDGE: "Edge", FIREFOX: "Firefox", SAFARI: "Safari" } as const;
const ENVIRONMENT_LABELS = { PHYSICAL: "Thiết bị vật lý", CLOUD_DEVICE: "Thiết bị đám mây", EMULATED: "Môi trường mô phỏng" } as const;

function latestRevision(
  revisions: readonly CurrentReviewRevisionDto[],
  targetKind: "QUESTION" | "DELIVERY",
  targetKey: string,
): CurrentReviewRevisionDto | null {
  return [...revisions].reverse().find((revision) => revision.targetKind === targetKind && revision.targetKey === targetKey) ?? null;
}

function ReviewStatus({ revision }: { revision: CurrentReviewRevisionDto | null }) {
  if (!revision) return <span role="status" className="text-xs text-ink-soft">Chưa duyệt</span>;
  return (
    <span role="status" className="flex flex-wrap items-center gap-2 text-xs">
      <span className="font-semibold text-foreground">{RESULT_LABELS[revision.result]}</span>
      {revision.stale ? <span className="rounded bg-warning-soft px-1.5 py-0.5 font-semibold text-warning">Bản duyệt cũ</span> : null}
    </span>
  );
}

export function ReviewNavigator({
  snapshot,
  cells,
  revisions,
  audience,
  selectedQuestionId,
  selectedCellKey,
  onSelectQuestion,
  onSelectCell,
}: ReviewNavigatorProps) {
  return (
    <nav aria-label="Điều hướng bàn duyệt Listening" className="surface rounded-2xl p-4 xl:sticky xl:top-5 xl:max-h-[calc(100vh-2.5rem)] xl:overflow-y-auto xl:self-start">
      <section aria-labelledby="review-question-navigation-heading">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-soft">Trình tự chuẩn</p>
        <h2 id="review-question-navigation-heading" className="mt-2 text-sm font-semibold">Câu hỏi chuẩn</h2>
        <div className="mt-3 grid gap-2">
          {snapshot.questions.map((question, index) => {
            const revision = latestRevision(revisions, "QUESTION", question.questionId);
            const selected = question.questionId === selectedQuestionId;
            return (
              <button
                key={question.questionId}
                type="button"
                data-question-key={question.questionId}
                aria-current={selected ? "step" : undefined}
                aria-label={`Câu ${index + 1}: ${question.questionId}`}
                disabled={audience !== "CONTENT_REVIEWER"}
                onClick={() => onSelectQuestion(question.questionId)}
                className={`grid gap-1 rounded-xl px-3 py-3 text-left shadow-[inset_0_0_0_1px_var(--line)] transition-colors ${selected ? "bg-accent-soft" : "bg-panel-muted hover:bg-panel"} disabled:cursor-not-allowed disabled:opacity-60`}
              >
                <span className="text-xs font-semibold">Câu {index + 1}</span>
                <span className="break-all text-[11px] leading-4 text-ink-soft">{question.questionId}</span>
                <span className="font-mono text-[10px] text-ink-soft">{question.questionHash.slice(0, 10)}…</span>
                <ReviewStatus revision={revision} />
              </button>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="review-delivery-navigation-heading" className="mt-5 border-t border-line pt-5">
        <h2 id="review-delivery-navigation-heading" className="text-sm font-semibold">Ma trận phân phối</h2>
        <p className="mt-1 text-xs leading-5 text-ink-soft">Tách khỏi tám câu hỏi; mỗi ô đại diện một cấu hình cần kiểm chứng.</p>
        {cells.length > 0 ? (
          <div className="mt-3 grid gap-2">
            {cells.map((cell, index) => {
              const details = parseDeliveryCell(cell.cellKey);
              const revision = latestRevision(revisions, "DELIVERY", cell.cellKey);
              const selected = cell.cellKey === selectedCellKey;
              return (
                <button
                  key={cell.cellKey}
                  type="button"
                  data-delivery-key={cell.cellKey}
                  aria-current={selected ? "step" : undefined}
                  aria-label={`Ô phân phối ${index + 1}`}
                  disabled={audience !== "DELIVERY_REVIEWER"}
                  onClick={() => onSelectCell(cell.cellKey)}
                  className={`grid gap-1 rounded-xl px-3 py-3 text-left shadow-[inset_0_0_0_1px_var(--line)] transition-colors ${selected ? "bg-accent-soft" : "bg-panel-muted hover:bg-panel"} disabled:cursor-not-allowed disabled:opacity-60`}
                >
                  <span className="text-xs font-semibold">Ô {index + 1} · {FLOW_LABELS[cell.flow]}</span>
                  {details ? <span className="text-[11px] leading-4 text-ink-soft">{BROWSER_LABELS[details.browser]} · {ENVIRONMENT_LABELS[details.environment]}</span> : null}
                  <ReviewStatus revision={revision} />
                </button>
              );
            })}
          </div>
        ) : <p className="mt-3 rounded-lg bg-panel-muted p-3 text-xs text-ink-soft">Ma trận chỉ mở cho người duyệt phân phối được phân công.</p>}
      </section>
    </nav>
  );
}
