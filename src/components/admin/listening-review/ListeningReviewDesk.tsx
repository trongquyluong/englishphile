"use client";

import { useEffect, useState } from "react";

import { ContentReviewPanel } from "@/components/admin/listening-review/ContentReviewPanel";
import { DeliveryReviewPanel } from "@/components/admin/listening-review/DeliveryReviewPanel";
import {
  EvidencePanel,
  verifyEvidenceUpload,
  type IssuedUploadIntent,
  type ReviewDraft,
  type UploadClient,
  type UploadIntentRequest,
} from "@/components/admin/listening-review/EvidencePanel";
import { ReviewNavigator } from "@/components/admin/listening-review/ReviewNavigator";
import {
  advanceListeningReviewSessionAction,
  assignListeningReviewerAction,
  createListeningReviewSessionAction,
  finalizeListeningReviewSessionAction,
  startListeningReviewSessionAction,
  submitContentReviewAction,
  submitDeliveryCheckAction,
  voidListeningReviewSessionAction,
} from "@/app/admin/listening-review/actions";
import type { ReviewSubmissionActionResult } from "@/app/admin/listening-review/actions";
import type { ListeningReviewSessionView } from "@/lib/listening-review/view";
import type { ReviewSessionState } from "@/lib/listening-review/types";
import { createListeningCreateDiagnostics } from "@/lib/listening-review/create-diagnostics";

type FormAction = (formData: FormData) => Promise<void>;
export type ReviewSubmissionAction = (formData: FormData) => Promise<ReviewSubmissionActionResult>;

export type ListeningReviewDeskProps = {
  view: ListeningReviewSessionView;
  flashMessage?: string | null;
  flashError?: string | null;
  initialDraftKeys?: { review: string; upload: string };
  createIdempotencyKey?: () => string;
  confirmNavigation?: (message: string) => boolean;
  requestUploadIntent?: (input: UploadIntentRequest) => Promise<IssuedUploadIntent>;
  verifyUpload?: (sessionId: string, uploadId: string) => Promise<boolean>;
  uploadClient?: UploadClient;
  submitContentReview?: ReviewSubmissionAction;
  submitDeliveryCheck?: ReviewSubmissionAction;
};

type CreateReviewSessionFormProps = {
  createAction?: FormAction;
  initialIdempotencyKey?: string;
  createIdempotencyKey?: () => string;
};

const STATE_LABELS: Readonly<Record<ReviewSessionState, string>> = {
  DRAFT: "Đang chuẩn bị",
  IN_REVIEW: "Đang duyệt",
  READY_FOR_SIGN_OFF: "Sẵn sàng ký duyệt",
  FINALIZED: "Đã hoàn tất",
  VOID: "Đã hủy",
};

function createBrowserKey(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") return globalThis.crypto.randomUUID();
  throw new Error("Không thể tạo khóa thao tác an toàn.");
}

function freshDraft(createIdempotencyKey: () => string, initialKeys?: { review: string; upload: string }): ReviewDraft {
  return {
    result: "",
    checklist: {},
    note: "",
    verifiedUploadIds: [],
    reviewIdempotencyKey: initialKeys?.review ?? createIdempotencyKey(),
    uploadIdempotencyKey: initialKeys?.upload ?? createIdempotencyKey(),
    dirty: false,
  };
}

function defaultConfirmNavigation(message: string): boolean {
  return typeof window === "undefined" ? false : window.confirm(message);
}

function transitionPayload(sessionId: string, action: "START" | "READY_FOR_SIGN_OFF" | "FINALIZED" | "VOID", expectedVersion: number, idempotencyKey: string): string {
  return JSON.stringify({ sessionId, action, expectedVersion, idempotencyKey });
}

function lifecycleKey(sessionId: string, action: string, expectedVersion: number): string {
  return `lifecycle:${action}:${expectedVersion}:${sessionId.slice(0, 48)}`;
}

function ActionForm({ action, payload, label, tone = "quiet" }: { action: FormAction; payload: string; label: string; tone?: "quiet" | "strong" | "danger" }) {
  const className = tone === "strong"
    ? "min-h-10 rounded-lg bg-foreground px-3 text-xs font-semibold text-background"
    : tone === "danger"
      ? "min-h-10 rounded-lg bg-danger-soft px-3 text-xs font-semibold text-danger"
      : "min-h-10 rounded-lg bg-panel-muted px-3 text-xs font-semibold text-foreground";
  return (
    <form action={action}>
      <input type="hidden" name="payload" value={payload} />
      <button type="submit" className={className}>{label}</button>
    </form>
  );
}

function LifecyclePanel({ sessionId, state, expectedVersion, canManage }: { sessionId: string; state: ReviewSessionState; expectedVersion: number; canManage: boolean }) {
  const [contentUserId, setContentUserId] = useState("");
  const [contentCode, setContentCode] = useState("");
  const [deliveryUserId, setDeliveryUserId] = useState("");
  const [deliveryCode, setDeliveryCode] = useState("");
  const contentAssignmentKey = lifecycleKey(sessionId, "assign-content", expectedVersion);
  const deliveryAssignmentKey = lifecycleKey(sessionId, "assign-delivery", expectedVersion);
  const startKey = lifecycleKey(sessionId, "start", expectedVersion);
  const readyKey = lifecycleKey(sessionId, "ready", expectedVersion);
  const finalizeKey = lifecycleKey(sessionId, "finalize", expectedVersion);
  const voidKey = lifecycleKey(sessionId, "void", expectedVersion);

  return (
    <section className="surface rounded-2xl p-5" aria-labelledby="review-lifecycle-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-soft">Điều phối có kiểm soát</p>
          <h2 id="review-lifecycle-heading" className="mt-2 text-lg font-semibold">Vòng đời phiên</h2>
        </div>
        <span role="status" className="rounded-md bg-panel-muted px-2.5 py-1 text-xs font-semibold">{STATE_LABELS[state]}</span>
      </div>
      <p className="mt-3 text-xs leading-5 text-ink-soft">Phiên bản đồng bộ dùng cho thao tác này: {expectedVersion}. Xung đột sẽ giữ nguyên bản nháp và yêu cầu tải lại.</p>

      {!canManage ? (
        <p role="status" className="mt-4 rounded-xl bg-panel-muted px-4 py-3 text-sm text-ink-soft">
          Chỉ người tạo phiên mới có thể phân công, chuyển trạng thái hoặc hủy phiên.
        </p>
      ) : null}

      {canManage && state === "DRAFT" ? (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <form action={assignListeningReviewerAction} className="grid gap-3 rounded-xl bg-panel-muted p-4">
            <input type="hidden" name="payload" value={JSON.stringify({ sessionId, role: "CONTENT_REVIEWER", reviewerUserId: contentUserId, reviewerCode: contentCode, expectedVersion, idempotencyKey: contentAssignmentKey })} />
            <h3 className="text-sm font-semibold">Phân công duyệt nội dung</h3>
            <label className="grid gap-1 text-xs font-medium">ID quản trị viên duyệt nội dung<input value={contentUserId} onChange={(event) => setContentUserId(event.target.value)} maxLength={128} className="field min-h-10 w-full" /></label>
            <label className="grid gap-1 text-xs font-medium">Mã công khai của người duyệt nội dung<input value={contentCode} onChange={(event) => setContentCode(event.target.value.toUpperCase())} pattern="[A-Z][A-Z0-9_-]{2,31}" maxLength={32} className="field min-h-10 w-full" /></label>
            <button type="submit" className="min-h-10 rounded-lg bg-foreground px-3 text-xs font-semibold text-background">Lưu người duyệt nội dung</button>
          </form>
          <form action={assignListeningReviewerAction} className="grid gap-3 rounded-xl bg-panel-muted p-4">
            <input type="hidden" name="payload" value={JSON.stringify({ sessionId, role: "DELIVERY_REVIEWER", reviewerUserId: deliveryUserId, reviewerCode: deliveryCode, expectedVersion, idempotencyKey: deliveryAssignmentKey })} />
            <h3 className="text-sm font-semibold">Phân công duyệt phân phối</h3>
            <label className="grid gap-1 text-xs font-medium">ID quản trị viên duyệt phân phối<input value={deliveryUserId} onChange={(event) => setDeliveryUserId(event.target.value)} maxLength={128} className="field min-h-10 w-full" /></label>
            <label className="grid gap-1 text-xs font-medium">Mã công khai của người duyệt phân phối<input value={deliveryCode} onChange={(event) => setDeliveryCode(event.target.value.toUpperCase())} pattern="[A-Z][A-Z0-9_-]{2,31}" maxLength={32} className="field min-h-10 w-full" /></label>
            <button type="submit" className="min-h-10 rounded-lg bg-foreground px-3 text-xs font-semibold text-background">Lưu người duyệt phân phối</button>
          </form>
        </div>
      ) : null}

      {canManage ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {state === "DRAFT" ? <ActionForm action={startListeningReviewSessionAction} payload={transitionPayload(sessionId, "START", expectedVersion, startKey)} label="Bắt đầu phiên duyệt" tone="strong" /> : null}
          {state === "IN_REVIEW" ? <ActionForm action={advanceListeningReviewSessionAction} payload={transitionPayload(sessionId, "READY_FOR_SIGN_OFF", expectedVersion, readyKey)} label="Đánh dấu sẵn sàng ký duyệt" tone="strong" /> : null}
          {state === "READY_FOR_SIGN_OFF" ? <ActionForm action={finalizeListeningReviewSessionAction} payload={transitionPayload(sessionId, "FINALIZED", expectedVersion, finalizeKey)} label="Hoàn tất phiên duyệt" tone="strong" /> : null}
          {state === "DRAFT" || state === "IN_REVIEW" || state === "READY_FOR_SIGN_OFF" ? <ActionForm action={voidListeningReviewSessionAction} payload={transitionPayload(sessionId, "VOID", expectedVersion, voidKey)} label="Hủy phiên duyệt" tone="danger" /> : null}
        </div>
      ) : null}
    </section>
  );
}

export function CreateReviewSessionForm({
  createAction = createListeningReviewSessionAction,
  initialIdempotencyKey,
  createIdempotencyKey = createBrowserKey,
}: CreateReviewSessionFormProps) {
  const [idempotencyKey] = useState(() => initialIdempotencyKey ?? createIdempotencyKey());
  return (
    <form action={createAction} onSubmit={(event) => {
      const diagnostics = createListeningCreateDiagnostics();
      const field = event.currentTarget.elements.namedItem("diagnosticCorrelationId");
      if (field && "value" in field) field.value = diagnostics.correlationId;
      diagnostics.emit("CLIENT_SUBMISSION", true);
    }} className="surface mt-6 grid gap-4 rounded-2xl p-5 sm:p-6">
      <input type="hidden" name="payload" value={JSON.stringify({ idempotencyKey })} />
      <input type="hidden" name="diagnosticCorrelationId" defaultValue="" />
      <div>
        <h2 className="text-lg font-semibold">Tạo phiên duyệt Listening</h2>
        <p className="mt-2 text-sm leading-6 text-ink-soft">Bắt đầu từ đúng tám câu hỏi chuẩn và hai tệp nghe trong gói thử nghiệm đã khóa.</p>
      </div>
      <button type="submit" className="min-h-11 w-fit rounded-lg bg-foreground px-4 text-sm font-semibold text-background">Tạo phiên từ nguồn chuẩn</button>
    </form>
  );
}

function CurrentReviewDesk({
  view,
  flashMessage,
  flashError,
  initialDraftKeys,
  createIdempotencyKey,
  confirmNavigation,
  requestUploadIntent,
  verifyUpload,
  uploadClient,
  submitContentReview,
  submitDeliveryCheck,
}: ListeningReviewDeskProps & { view: Extract<ListeningReviewSessionView, { kind: "CURRENT" }> }) {
  const contentSource = "questions" in view.source ? view.source : null;
  const deliverySource = "cells" in view.source ? view.source : null;
  const initialTarget = view.audience === "CONTENT_REVIEWER"
    ? contentSource?.questions[0]?.questionId ?? null
    : deliverySource?.cells[0]?.cellKey ?? null;
  const [selectedTarget, setSelectedTarget] = useState<string | null>(initialTarget);
  const [drafts, setDrafts] = useState<Readonly<Record<string, ReviewDraft>>>(() => initialTarget
    ? { [initialTarget]: freshDraft(createIdempotencyKey ?? createBrowserKey, initialDraftKeys) }
    : {});
  const dirty = Object.values(drafts).some((draft) => draft.dirty);
  const mutable = view.state === "IN_REVIEW";

  useEffect(() => {
    if (!dirty || typeof window === "undefined") return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [dirty]);

  if (!initialTarget || !selectedTarget) {
    return <p role="alert" className="surface rounded-2xl p-5 text-sm text-danger">Nguồn duyệt không có mục hợp lệ.</p>;
  }

  const createKey = createIdempotencyKey ?? createBrowserKey;
  const currentDraft = drafts[selectedTarget];
  if (!currentDraft) {
    return <p role="alert" className="surface rounded-2xl p-5 text-sm text-danger">Không thể mở bản nháp cho mục đã chọn.</p>;
  }
  const updateDraft = (updater: (current: ReviewDraft) => ReviewDraft) => {
    setDrafts((current) => {
      const selected = current[selectedTarget];
      if (!selected) return current;
      return { ...current, [selectedTarget]: updater(selected) };
    });
  };
  const chooseTarget = (target: string) => {
    if (target === selectedTarget) return;
    const selectedDraft = drafts[selectedTarget];
    if (selectedDraft?.dirty && !(confirmNavigation ?? defaultConfirmNavigation)("Bản nháp hiện tại chưa được nộp. Thay bản nháp và chuyển mục?")) return;
    const discardSource = selectedDraft?.dirty === true;
    const replacementDraft = drafts[target] ? null : freshDraft(createKey);
    if (discardSource || replacementDraft) {
      setDrafts((current) => {
        const next = { ...current };
        if (discardSource) delete next[selectedTarget];
        if (!next[target] && replacementDraft) next[target] = replacementDraft;
        return next;
      });
    }
    setSelectedTarget(target);
  };

  const question = contentSource?.questions.find((candidate) => candidate.questionId === selectedTarget) ?? null;
  const cell = deliverySource?.cells.find((candidate) => candidate.cellKey === selectedTarget) ?? null;
  const selectedEvidence = view.revisions
    .filter((revision) => revision.targetKey === selectedTarget)
    .flatMap((revision) => revision.evidence);

  return (
    <div className="grid gap-5">
      {flashMessage ? <p role="status" aria-live="polite" className="rounded-xl bg-accent-soft px-4 py-3 text-sm text-accent-strong">{flashMessage}</p> : null}
      {flashError ? <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{flashError}</p> : null}
      <LifecyclePanel sessionId={view.sessionId} state={view.state} expectedVersion={view.version} canManage={view.canManageLifecycle} />
      {view.historyTruncated ? (
        <p role="status" className="rounded-xl bg-warning-soft px-4 py-3 text-sm leading-6 text-warning">
          Còn các lần nộp cũ hơn không hiển thị tại đây; các bản ghi đó vẫn được lưu trong hệ thống.
        </p>
      ) : null}
      {!mutable ? (
        <p data-read-only-review role="status" className="rounded-xl bg-panel-muted px-4 py-3 text-sm leading-6 text-ink-soft">
          Phiên đang ở trạng thái {STATE_LABELS[view.state].toLowerCase()}. Nội dung chuẩn và lịch sử vẫn hiển thị chỉ đọc; quyết định, tải bằng chứng và điều khiển trả lời thử đã được khóa.
        </p>
      ) : null}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(15rem,0.8fr)_minmax(0,1.65fr)_minmax(17rem,0.95fr)]">
        <ReviewNavigator
          snapshot={view.source.snapshot}
          cells={deliverySource?.cells ?? []}
          revisions={view.revisions}
          audience={view.audience}
          selectedQuestionId={view.audience === "CONTENT_REVIEWER" ? selectedTarget : null}
          selectedCellKey={view.audience === "DELIVERY_REVIEWER" ? selectedTarget : null}
          onSelectQuestion={chooseTarget}
          onSelectCell={chooseTarget}
        />
        <main>
          {question ? (
            <ContentReviewPanel
              key={currentDraft.reviewIdempotencyKey}
              sessionId={view.sessionId}
              question={question}
              draft={currentDraft}
              expectedVersion={view.version}
              revisions={view.revisions}
              mutable={mutable}
              updateDraft={updateDraft}
              submitAction={submitContentReview ?? submitContentReviewAction}
            />
          ) : null}
          {cell && deliverySource ? (
            <DeliveryReviewPanel
              key={currentDraft.reviewIdempotencyKey}
              sessionId={view.sessionId}
              cell={cell}
              source={deliverySource}
              draft={currentDraft}
              expectedVersion={view.version}
              revisions={view.revisions}
              mutable={mutable}
              updateDraft={updateDraft}
              submitAction={submitDeliveryCheck ?? submitDeliveryCheckAction}
            />
          ) : null}
        </main>
        <EvidencePanel
          key={currentDraft.uploadIdempotencyKey}
          sessionId={view.sessionId}
          targetKind={view.audience === "CONTENT_REVIEWER" ? "QUESTION" : "DELIVERY"}
          targetKey={selectedTarget}
          draft={currentDraft}
          updateDraft={updateDraft}
          evidence={selectedEvidence}
          mutable={mutable}
          requestUploadIntent={requestUploadIntent ?? (async () => { throw new Error("Không thể cấp quyền tải tệp."); })}
          verifyUpload={verifyUpload ?? verifyEvidenceUpload}
          uploadClient={uploadClient}
        />
      </div>
    </div>
  );
}

export function ListeningReviewDesk(props: ListeningReviewDeskProps) {
  const { view, flashMessage = null, flashError = null } = props;
  if (view.kind === "STALE") {
    return (
      <div className="grid gap-5">
        {flashError ? <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{flashError}</p> : null}
        <section className="surface rounded-2xl p-6">
          <p role="alert" className="rounded-xl bg-warning-soft px-4 py-3 text-sm leading-6 text-warning">
            Nguồn Listening chuẩn đã thay đổi. Phiên này chỉ hiển thị trạng thái cũ; hãy tải lại hoặc tạo phiên duyệt mới trước khi nộp.
          </p>
        </section>
      </div>
    );
  }
  if (view.kind === "SUMMARY_ONLY") {
    return (
      <div className="grid gap-5">
        {flashMessage ? <p role="status" aria-live="polite" className="rounded-xl bg-accent-soft px-4 py-3 text-sm text-accent-strong">{flashMessage}</p> : null}
        {flashError ? <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{flashError}</p> : null}
        <LifecyclePanel sessionId={view.sessionId} state={view.state} expectedVersion={view.version} canManage={view.canManageLifecycle} />
        <section className="surface rounded-2xl p-6">
          <h2 className="text-lg font-semibold">Phiên duyệt được bảo vệ theo vai trò</h2>
          <p role="status" className="mt-3 text-sm leading-6 text-ink-soft">Bạn chưa được phân công duyệt nội dung hoặc duyệt phân phối, nên dữ liệu riêng của phiên không được hiển thị.</p>
        </section>
      </div>
    );
  }
  return <CurrentReviewDesk {...props} view={view} flashMessage={flashMessage} flashError={flashError} />;
}
