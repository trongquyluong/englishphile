"use client";

import { useId, useState } from "react";

import type { ReviewSubmissionActionResult } from "@/app/admin/listening-review/actions";
import { ListeningMediaPlayer } from "@/components/questions/ListeningMediaPlayer";
import { SubmittedEvidenceList, type ReviewDraft } from "@/components/admin/listening-review/EvidencePanel";
import { DELIVERY_CHECKLIST_KEYS } from "@/lib/listening-review/checklists";
import { DELIVERY_REQUIREMENTS, evaluateDeliveryCoverage } from "@/lib/listening-review/coverage";
import type { DeliveryReviewerCanonicalSourceDto, CurrentReviewRevisionDto } from "@/lib/listening-review/view";
import type { ListeningPresentationDTO } from "@/lib/questions/listening-contract";
import type {
  AssistiveTechnology,
  DeliveryEnvironment,
  DeliveryRequirementCode,
  EffectiveDeliveryCheck,
  ReviewBrowser,
  ReviewDeviceClass,
  ReviewOperatingSystem,
  ReviewResult,
} from "@/lib/listening-review/types";

type ReviewSubmissionAction = (formData: FormData) => Promise<ReviewSubmissionActionResult>;

type DeliveryCell = DeliveryReviewerCanonicalSourceDto["cells"][number];

type DeliveryReviewPanelProps = {
  sessionId: string;
  cell: DeliveryCell;
  source: DeliveryReviewerCanonicalSourceDto;
  draft: ReviewDraft;
  expectedVersion: number;
  revisions: readonly CurrentReviewRevisionDto[];
  mutable: boolean;
  updateDraft: (updater: (current: ReviewDraft) => ReviewDraft) => void;
  submitAction: ReviewSubmissionAction;
};

type DeliveryDetails = {
  browser: ReviewBrowser;
  operatingSystem: ReviewOperatingSystem;
  deviceClass: ReviewDeviceClass;
  environment: DeliveryEnvironment;
  assistiveTechnology: AssistiveTechnology;
};

const RESULT_LABELS: Readonly<Record<ReviewResult, string>> = {
  PASS: "Đạt",
  NEEDS_CHANGES: "Cần chỉnh sửa",
  BLOCKED: "Bị chặn",
};

const FLOW_LABELS = { PRACTICE: "Luyện tập", DIAGNOSTIC: "Chẩn đoán", CONTEST: "Contest" } as const;
const QUESTION_TYPE_LABELS = { LISTENING_MCQ: "Trắc nghiệm nghe", LISTENING_SHORT_ANSWER: "Trả lời ngắn nghe" } as const;
const BROWSER_LABELS = { CHROME: "Chrome", EDGE: "Edge", FIREFOX: "Firefox", SAFARI: "Safari" } as const;
const OS_LABELS = { WINDOWS: "Windows", MACOS: "macOS", ANDROID: "Android", IOS: "iOS" } as const;
const DEVICE_LABELS = { DESKTOP: "Máy tính", PHONE: "Điện thoại", TABLET: "Máy tính bảng" } as const;
const ENVIRONMENT_LABELS = { PHYSICAL: "Thiết bị vật lý", CLOUD_DEVICE: "Thiết bị đám mây", EMULATED: "Môi trường mô phỏng" } as const;
const AT_LABELS = { NONE: "Không dùng công nghệ hỗ trợ", NVDA: "NVDA", VOICEOVER: "VoiceOver", TALKBACK: "TalkBack" } as const;

const CHECKLIST_LABELS = {
  USER_INITIATED_NO_AUTOPLAY: "Chỉ phát sau thao tác của người dùng, không tự động phát",
  PLAYER_LABEL_ANNOUNCED: "Nhãn và mô tả trình phát được thông báo có nghĩa",
  KEYBOARD_OR_TOUCH_OPERABLE: "Điều khiển được bằng bàn phím hoặc cảm ứng",
  ANSWER_CONTROLS_AVAILABLE_WHEN_READY: "Điều khiển trả lời dùng được khi âm thanh sẵn sàng",
  RUNTIME_FAILURE_FAILS_CLOSED: "Lỗi phát khi chạy làm ẩn điều khiển trả lời",
  TRANSCRIPT_HIDDEN_DURING_ATTEMPT: "Bản chép lời không xuất hiện trong lượt làm bài",
  POST_SUBMISSION_TRANSCRIPT_BOUNDED: "Bản chép lời sau khi nộp tuân thủ phạm vi đã duyệt",
  NO_PRIVATE_DISCLOSURE: "Không lộ đáp án, bản chép lời, bằng chứng hoặc dữ liệu nhà cung cấp",
} as const;

export const DELIVERY_REQUIREMENT_LABELS: Readonly<Record<DeliveryRequirementCode, string>> = {
  ASSET_01: "Tệp nghe 01",
  ASSET_02: "Tệp nghe 02",
  LISTENING_MCQ: "Câu hỏi trắc nghiệm nghe",
  LISTENING_SHORT_ANSWER: "Câu trả lời ngắn nghe",
  FLOW_PRACTICE: "Luồng luyện tập",
  FLOW_DIAGNOSTIC: "Luồng chẩn đoán",
  FLOW_CONTEST: "Luồng contest",
  BROWSER_CHROME: "Trình duyệt Chrome",
  BROWSER_EDGE: "Trình duyệt Edge",
  BROWSER_FIREFOX: "Trình duyệt Firefox",
  BROWSER_SAFARI: "Trình duyệt Safari",
  OS_ANDROID: "Hệ điều hành Android",
  OS_IOS: "Hệ điều hành iOS",
  PHYSICAL_ANDROID: "Thiết bị Android vật lý",
  PHYSICAL_IOS: "Thiết bị iOS vật lý",
  CLOUD_DEVICE: "Thiết bị đám mây",
  AT_NVDA_WINDOWS: "NVDA trên Windows",
  AT_VOICEOVER_MACOS_OR_IOS: "VoiceOver trên macOS hoặc iOS",
  AT_TALKBACK_ANDROID: "TalkBack trên Android",
};

const BROWSERS = new Set<ReviewBrowser>(["CHROME", "EDGE", "FIREFOX", "SAFARI"]);
const OPERATING_SYSTEMS = new Set<ReviewOperatingSystem>(["WINDOWS", "MACOS", "ANDROID", "IOS"]);
const DEVICE_CLASSES = new Set<ReviewDeviceClass>(["DESKTOP", "PHONE", "TABLET"]);
const ENVIRONMENTS = new Set<DeliveryEnvironment>(["PHYSICAL", "CLOUD_DEVICE", "EMULATED"]);
const ASSISTIVE_TECHNOLOGIES = new Set<AssistiveTechnology>(["NONE", "NVDA", "VOICEOVER", "TALKBACK"]);

export function parseDeliveryCell(cellKey: string): DeliveryDetails | null {
  const parts = cellKey.split("|");
  if (parts.length !== 8) return null;
  const browser = parts[3] as ReviewBrowser;
  const operatingSystem = parts[4] as ReviewOperatingSystem;
  const deviceClass = parts[5] as ReviewDeviceClass;
  const environment = parts[6] as DeliveryEnvironment;
  const assistiveTechnology = parts[7] as AssistiveTechnology;
  if (!BROWSERS.has(browser) || !OPERATING_SYSTEMS.has(operatingSystem) || !DEVICE_CLASSES.has(deviceClass)
    || !ENVIRONMENTS.has(environment) || !ASSISTIVE_TECHNOLOGIES.has(assistiveTechnology)) return null;
  return { browser, operatingSystem, deviceClass, environment, assistiveTechnology };
}

function presentationFor(cell: DeliveryCell, source: DeliveryReviewerCanonicalSourceDto): ListeningPresentationDTO {
  const asset = source.snapshot.questions.find((question) => question.assetRef === cell.assetId || question.assetRef.includes(cell.assetId.split(":").at(-1) ?? ""));
  const src = asset?.assetRef ?? source.snapshot.questions.find((question) => question.type === cell.questionType)?.assetRef;
  if (!src) return { state: "UNAVAILABLE", messageCode: "LISTENING_MEDIA_UNAVAILABLE" };
  return {
    state: "READY",
    src,
    mimeType: "audio/mpeg",
    durationMs: 5_000,
    partLabel: `Kiểm tra phân phối · ${FLOW_LABELS[cell.flow]}`,
    attributionText: "Tệp âm thanh chuẩn của gói duyệt Listening.",
    transcriptPolicy: "AFTER_SUBMISSION",
    transcript: null,
  };
}

function completeChecklist(draft: ReviewDraft): boolean {
  return DELIVERY_CHECKLIST_KEYS.every((key) => draft.checklist[key] === true);
}

function canSubmit(draft: ReviewDraft): boolean {
  if (!draft.result) return false;
  if (draft.result === "PASS") return completeChecklist(draft) && draft.verifiedUploadIds.length > 0;
  return draft.note.trim().length > 0 && draft.note.length <= 2_000;
}

function formatSubmittedAt(value: string): string {
  return `${new Date(value).toLocaleString("vi-VN", { timeZone: "UTC" })} UTC`;
}

function effectiveChecks(source: DeliveryReviewerCanonicalSourceDto, revisions: readonly CurrentReviewRevisionDto[]): EffectiveDeliveryCheck[] {
  const checks: EffectiveDeliveryCheck[] = [];
  for (const cell of source.cells) {
    const details = parseDeliveryCell(cell.cellKey);
    const revision = [...revisions].reverse().find((item) => item.targetKind === "DELIVERY" && item.targetKey === cell.cellKey);
    if (!details || !revision) continue;
    checks.push({ ...cell, ...details, result: revision.result, stale: revision.stale });
  }
  return checks;
}

export function DeliveryReviewPanel({
  sessionId,
  cell,
  source,
  draft,
  expectedVersion,
  revisions,
  mutable,
  updateDraft,
  submitAction,
}: DeliveryReviewPanelProps) {
  const instanceId = useId();
  const details = parseDeliveryCell(cell.cellKey);
  const [sampleAnswer, setSampleAnswer] = useState("");
  const [submissionFailure, setSubmissionFailure] = useState<Awaited<ReturnType<ReviewSubmissionAction>> | null>(null);
  if (!details) {
    return <p role="alert" className="surface rounded-2xl p-5 text-sm text-danger">Ô kiểm tra phân phối không hợp lệ.</p>;
  }
  const history = revisions.filter((revision) => revision.targetKind === "DELIVERY" && revision.targetKey === cell.cellKey);
  const stale = history.at(-1)?.stale === true;
  const coverage = evaluateDeliveryCoverage(effectiveChecks(source, revisions));
  const payload = JSON.stringify({
    sessionId,
    cellKey: cell.cellKey,
    assetId: cell.assetId,
    questionType: cell.questionType,
    flow: cell.flow,
    ...details,
    result: draft.result,
    checklist: draft.checklist,
    note: draft.note.trim() || null,
    verifiedUploadIds: draft.verifiedUploadIds,
    expectedVersion,
    idempotencyKey: draft.reviewIdempotencyKey,
  });

  const handleSubmit = async (formData: FormData): Promise<void> => {
    const result = await submitAction(formData);
    setSubmissionFailure(result);
  };

  return (
    <article aria-labelledby={`${instanceId}-delivery-heading`} className="surface rounded-2xl p-5 sm:p-6">
      <div className="border-b border-line pb-4">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-soft">Kiểm chứng phân phối</p>
        <h2 id={`${instanceId}-delivery-heading`} className="mt-2 text-xl font-semibold">{QUESTION_TYPE_LABELS[cell.questionType]} · {FLOW_LABELS[cell.flow]}</h2>
      </div>

      {stale ? <p role="alert" className="mt-4 rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning">Kết quả đã nộp đang cũ và không được tính vào độ phủ hiện tại.</p> : null}

      <dl className="mt-5 grid gap-x-5 gap-y-3 rounded-xl bg-panel-muted p-4 text-sm sm:grid-cols-2">
        <div><dt className="text-xs text-ink-soft">Trình duyệt</dt><dd className="mt-1 font-semibold">{BROWSER_LABELS[details.browser]}</dd></div>
        <div><dt className="text-xs text-ink-soft">Hệ điều hành</dt><dd className="mt-1 font-semibold">{OS_LABELS[details.operatingSystem]}</dd></div>
        <div><dt className="text-xs text-ink-soft">Thiết bị</dt><dd className="mt-1 font-semibold">{DEVICE_LABELS[details.deviceClass]}</dd></div>
        <div><dt className="text-xs text-ink-soft">Môi trường cố định</dt><dd className="mt-1 font-semibold">{ENVIRONMENT_LABELS[details.environment]}</dd></div>
        <div className="sm:col-span-2"><dt className="text-xs text-ink-soft">Công nghệ hỗ trợ</dt><dd className="mt-1 font-semibold">{AT_LABELS[details.assistiveTechnology]}</dd></div>
      </dl>

      <div className="mt-5">
        <ListeningMediaPlayer presentation={presentationFor(cell, source)}>
          {mutable && cell.questionType === "LISTENING_MCQ" ? (
            <button data-playback-answer type="button" onClick={() => setSampleAnswer("selected")} className="min-h-11 rounded-lg bg-panel-muted px-4 text-sm font-semibold">
              {sampleAnswer ? "Đã thử điều khiển chọn đáp án" : "Thử điều khiển chọn đáp án"}
            </button>
          ) : mutable ? (
            <label htmlFor={`${instanceId}-delivery-answer`} className="grid gap-2 text-sm font-medium">
              Điều khiển trả lời ngắn thử nghiệm
              <input id={`${instanceId}-delivery-answer`} data-playback-answer value={sampleAnswer} onChange={(event) => setSampleAnswer(event.target.value)} className="field min-h-11 w-full" />
            </label>
          ) : null}
        </ListeningMediaPlayer>
      </div>

      <section className="mt-6 border-t border-line pt-5" aria-labelledby={`${instanceId}-coverage-heading`}>
        <div className="flex items-center justify-between gap-3">
          <h3 id={`${instanceId}-coverage-heading`} className="text-sm font-semibold">Độ phủ 19 yêu cầu</h3>
          <span role="status" className="text-xs font-semibold text-ink-soft">{coverage.satisfied.length}/19 đã đạt</span>
        </div>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {DELIVERY_REQUIREMENTS.map((requirement) => (
            <li key={requirement} className="flex gap-2 text-xs leading-5">
              <span aria-hidden="true" className={coverage.satisfied.includes(requirement) ? "text-accent" : "text-ink-soft"}>{coverage.satisfied.includes(requirement) ? "✓" : "○"}</span>
              <span>{DELIVERY_REQUIREMENT_LABELS[requirement]}</span>
            </li>
          ))}
        </ul>
      </section>

      {submissionFailure ? (
        <p data-submission-failure={submissionFailure.code} role="alert" className="mt-5 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
          {submissionFailure.message}
        </p>
      ) : null}

      {mutable ? <form data-review-form="DELIVERY" action={handleSubmit} className="mt-6 grid gap-5 border-t border-line pt-5">
        <input type="hidden" name="payload" value={payload} />
        <fieldset className="grid gap-3">
          <legend className="text-sm font-semibold">Kết quả kiểm tra phân phối</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {(Object.keys(RESULT_LABELS) as ReviewResult[]).map((result) => (
              <label key={result} className="flex min-h-11 items-center gap-2 rounded-lg bg-panel-muted px-3 text-sm font-medium">
                <input type="radio" name={`${instanceId}-delivery-result`} data-result-value={result} checked={draft.result === result} onChange={() => updateDraft((current) => ({ ...current, result, dirty: true }))} />
                {RESULT_LABELS[result]}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="grid gap-3">
          <legend className="text-sm font-semibold">Danh sách kiểm tra phân phối</legend>
          {DELIVERY_CHECKLIST_KEYS.map((key) => (
            <label key={key} className="flex items-start gap-3 text-sm leading-6">
              <input
                type="checkbox"
                data-checklist-key={key}
                checked={draft.checklist[key] === true}
                onChange={(event) => updateDraft((current) => ({ ...current, checklist: { ...current.checklist, [key]: event.target.checked }, dirty: true }))}
                className="mt-1 size-4 accent-[var(--accent)]"
              />
              <span>{CHECKLIST_LABELS[key]}</span>
            </label>
          ))}
        </fieldset>

        <label htmlFor={`${instanceId}-delivery-note`} className="grid gap-2 text-sm font-medium">
          Ghi chú quyết định
          <textarea
            id={`${instanceId}-delivery-note`}
            data-review-note={cell.cellKey}
            value={draft.note}
            maxLength={2_000}
            rows={4}
            aria-describedby={`${instanceId}-delivery-note-help`}
            onChange={(event) => updateDraft((current) => ({ ...current, note: event.target.value, dirty: true }))}
            className="field min-h-28 w-full resize-y"
          />
          <span id={`${instanceId}-delivery-note-help`} className="text-xs font-normal text-ink-soft">Bắt buộc khi chọn Cần chỉnh sửa hoặc Bị chặn; tối đa 2.000 ký tự.</span>
        </label>

        <button type="submit" data-submit-review disabled={!canSubmit(draft)} className="min-h-11 rounded-lg bg-foreground px-4 text-sm font-semibold text-background disabled:cursor-not-allowed disabled:opacity-45">
          Nộp kiểm tra phân phối
        </button>
      </form> : null}

      <section className="mt-6 border-t border-line pt-5">
        <h3 className="text-sm font-semibold">Lịch sử đã nộp · chỉ đọc</h3>
        <div className="mt-3 grid gap-2">
          {history.length > 0 ? history.map((revision) => (
            <div key={revision.id} data-submitted-revision className="rounded-lg bg-panel-muted p-3 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-semibold">{RESULT_LABELS[revision.result]} · {ENVIRONMENT_LABELS[details.environment]}</span>
                <span className="text-xs text-ink-soft">{formatSubmittedAt(revision.submittedAt)}</span>
              </div>
              {revision.stale ? <span className="mt-1 block text-warning">Kết quả cũ</span> : null}
              <dl className="mt-3 grid gap-2 border-t border-line pt-3 text-xs">
                {DELIVERY_CHECKLIST_KEYS.map((key) => (
                  <div key={key} className="flex items-start justify-between gap-3">
                    <dt className="leading-5 text-ink-soft">{CHECKLIST_LABELS[key]}</dt>
                    <dd className="shrink-0 font-semibold">{revision.checklist[key] === true ? "Đã xác nhận" : "Chưa xác nhận"}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-3 border-t border-line pt-3">
                <p className="text-xs font-semibold">Ghi chú đã nộp</p>
                <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-5 text-ink-soft">{revision.note ?? "Không có ghi chú."}</p>
              </div>
              <SubmittedEvidenceList evidence={revision.evidence} />
            </div>
          )) : <p className="text-sm text-ink-soft">Ô này chưa có kết quả đã nộp.</p>}
        </div>
      </section>
    </article>
  );
}
