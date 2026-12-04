"use client";

import { upload } from "@vercel/blob/client";
import { useId, useState, type FormEvent } from "react";

import type { AllowedEvidenceMime } from "@/lib/listening-review/input";
import type { EvidenceMetadataDto } from "@/lib/listening-review/view";
import type { EvidenceKind, ReviewResult } from "@/lib/listening-review/types";

export type ReviewDraft = {
  result: ReviewResult | "";
  checklist: Readonly<Record<string, boolean>>;
  note: string;
  verifiedUploadIds: readonly string[];
  reviewIdempotencyKey: string;
  uploadIdempotencyKey: string;
  dirty: boolean;
};

export type IssuedUploadIntent = {
  uploadId: string;
  pathname: string;
  expiresAt: string;
  acceptedMimeType: AllowedEvidenceMime;
  maxBytes: number;
};

export type UploadIntentRequest = {
  sessionId: string;
  targetKind: "QUESTION" | "DELIVERY";
  targetKey: string;
  evidenceKind: EvidenceKind;
  declaredMimeType: AllowedEvidenceMime;
  idempotencyKey: string;
};

export type UploadClient = typeof upload;

const MAX_UPLOAD_ID_LENGTH = 128;
const MAX_UPLOAD_PATHNAME_LENGTH = 512;
const MAX_UPLOAD_EXPIRY_LENGTH = 64;

function issuedUploadIntent(value: unknown, request: UploadIntentRequest): IssuedUploadIntent | null {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
  const response = value as Record<string, unknown>;
  const issued = response.issuedUpload;
  if (response.kind !== "INTENT" || issued === null || typeof issued !== "object" || Array.isArray(issued)) return null;
  const record = issued as Record<string, unknown>;
  if (Object.keys(response).length !== 2 || Object.keys(record).length !== 5
    || typeof record.uploadId !== "string" || typeof record.pathname !== "string" || typeof record.expiresAt !== "string"
    || typeof record.acceptedMimeType !== "string" || typeof record.maxBytes !== "number"
    || !Number.isSafeInteger(record.maxBytes) || record.maxBytes <= 0) return null;
  const mimeType = record.acceptedMimeType;
  if (record.uploadId.length < 1 || record.uploadId.length > MAX_UPLOAD_ID_LENGTH
    || record.pathname.length < 1 || record.pathname.length > MAX_UPLOAD_PATHNAME_LENGTH
    || record.expiresAt.length < 1 || record.expiresAt.length > MAX_UPLOAD_EXPIRY_LENGTH
    || !Number.isFinite(Date.parse(record.expiresAt))
    || mimeType !== request.declaredMimeType
    || !MIME_BY_KIND[request.evidenceKind].includes(mimeType as AllowedEvidenceMime)) return null;
  return {
    uploadId: record.uploadId,
    pathname: record.pathname,
    expiresAt: record.expiresAt,
    acceptedMimeType: mimeType as AllowedEvidenceMime,
    maxBytes: record.maxBytes,
  };
}

export async function requestEvidenceUploadIntent(input: UploadIntentRequest): Promise<IssuedUploadIntent> {
  const response = await fetch("/api/admin/listening-review/evidence/upload", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ type: "review.issue-upload-intent", payload: input }),
  });
  if (!response.ok) throw new Error("Không thể cấp quyền tải tệp.");
  let body: unknown;
  try {
    body = await response.json() as unknown;
  } catch {
    throw new Error("Không thể cấp quyền tải tệp.");
  }
  const intent = issuedUploadIntent(body, input);
  if (!intent) throw new Error("Không thể cấp quyền tải tệp.");
  return intent;
}

type EvidencePanelProps = {
  sessionId: string;
  targetKind: "QUESTION" | "DELIVERY";
  targetKey: string;
  draft: ReviewDraft;
  updateDraft: (updater: (current: ReviewDraft) => ReviewDraft) => void;
  evidence: readonly EvidenceMetadataDto[];
  mutable: boolean;
  requestUploadIntent: (input: UploadIntentRequest) => Promise<IssuedUploadIntent>;
  verifyUpload: (sessionId: string, uploadId: string) => Promise<boolean>;
  uploadClient?: UploadClient;
};

const EVIDENCE_KIND_LABELS: Readonly<Record<EvidenceKind, string>> = {
  SCREENSHOT: "Ảnh chụp màn hình",
  TEXT_LOG: "Nhật ký văn bản",
  STRUCTURED_LOG: "Nhật ký có cấu trúc",
  SCREEN_RECORDING: "Bản ghi màn hình",
};

const RETENTION_LABELS = {
  ACTIVE: "Đang được lưu giữ",
  PURGED: "Đã xóa tệp theo chính sách",
} as const;

const MIME_BY_KIND: Readonly<Record<EvidenceKind, readonly AllowedEvidenceMime[]>> = {
  SCREENSHOT: ["image/png", "image/jpeg", "image/webp"],
  TEXT_LOG: ["text/plain"],
  STRUCTURED_LOG: ["application/json"],
  SCREEN_RECORDING: ["video/mp4", "video/webm"],
};

const MIME_LABELS: Readonly<Record<AllowedEvidenceMime, string>> = {
  "image/png": "Ảnh PNG",
  "image/jpeg": "Ảnh JPEG",
  "image/webp": "Ảnh WebP",
  "text/plain": "Văn bản thuần",
  "application/json": "Dữ liệu JSON",
  "video/mp4": "Video MP4",
  "video/webm": "Video WebM",
};

function clampPercentage(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function formatBytes(value: number): string {
  if (value >= 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(1)} MiB`;
  return `${Math.max(1, Math.round(value / 1024))} KiB`;
}

function formatUtc(value: string): string {
  return `${new Date(value).toLocaleString("vi-VN", { timeZone: "UTC" })} UTC`;
}

export function SubmittedEvidenceList({ evidence }: { evidence: readonly EvidenceMetadataDto[] }) {
  if (evidence.length === 0) return <p className="mt-3 text-xs text-ink-soft">Không có bằng chứng liên kết với lần nộp này.</p>;
  return (
    <ul className="mt-3 grid gap-2" aria-label="Bằng chứng liên kết với lần nộp">
      {evidence.map((item) => (
        <li key={item.id}>
          <a
            data-submitted-evidence
            href={`/api/admin/listening-review/evidence/${encodeURIComponent(item.id)}`}
            className="block rounded-lg border border-line bg-panel px-3 py-2 text-xs leading-5"
          >
            <span className="block break-all font-semibold">ID bằng chứng: {item.id}</span>
            <span className="block break-all text-ink-soft">ID tải lên: {item.uploadId}</span>
            <span className="block text-ink-soft">{EVIDENCE_KIND_LABELS[item.kind]} · {item.mimeType} · {formatBytes(item.byteLength)}</span>
            <span className="block break-all text-ink-soft">SHA-256: {item.sha256}</span>
            <span className="block text-ink-soft">{RETENTION_LABELS[item.retentionStatus]} · {formatUtc(item.uploadedAt)}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

export async function verifyEvidenceUpload(sessionId: string, uploadId: string): Promise<boolean> {
  try {
    const response = await fetch("/api/admin/listening-review/evidence/upload", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionId, uploadId }),
    });
    if (!response.ok) return false;
    const result = await response.json() as unknown;
    if (result === null || typeof result !== "object" || Array.isArray(result)) return false;
    const record = result as Record<string, unknown>;
    return record.kind === "VERIFICATION" && record.status === "VERIFIED" && record.uploadId === uploadId;
  } catch {
    return false;
  }
}

export function EvidencePanel({
  sessionId,
  targetKind,
  targetKey,
  draft,
  updateDraft,
  evidence,
  mutable,
  requestUploadIntent,
  verifyUpload,
  uploadClient = upload,
}: EvidencePanelProps) {
  const instanceId = useId();
  const kindId = `${instanceId}-evidence-kind`;
  const mimeId = `${instanceId}-evidence-mime`;
  const fileId = `${instanceId}-evidence-file`;
  const helpId = `${instanceId}-evidence-help`;
  const [kind, setKind] = useState<EvidenceKind>("SCREENSHOT");
  const [mimeType, setMimeType] = useState<AllowedEvidenceMime>("image/png");
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<"IDLE" | "UPLOADING" | "VERIFIED" | "ERROR">("IDLE");

  const markDirty = () => {
    updateDraft((current) => current.dirty ? current : { ...current, dirty: true });
  };

  const handleKindChange = (value: string) => {
    if (!(value in EVIDENCE_KIND_LABELS)) return;
    const nextKind = value as EvidenceKind;
    setKind(nextKind);
    setMimeType(MIME_BY_KIND[nextKind][0]);
    setFile(null);
    setProgress(0);
    setStatus("IDLE");
    markDirty();
  };

  const handleFileChange = (nextFile: File | null) => {
    setFile(nextFile);
    setProgress(0);
    setStatus("IDLE");
    markDirty();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!file || file.type !== mimeType) {
      setStatus("ERROR");
      return;
    }
    setStatus("UPLOADING");
    setProgress(0);
    try {
      const issuedUpload = await requestUploadIntent({
        sessionId,
        targetKind,
        targetKey,
        evidenceKind: kind,
        declaredMimeType: mimeType,
        idempotencyKey: draft.uploadIdempotencyKey,
      });
      if (issuedUpload.acceptedMimeType !== mimeType || file.size > issuedUpload.maxBytes) throw new Error("invalid-upload-intent");
      const result = await uploadClient(issuedUpload.pathname, file, {
        access: "private",
        contentType: mimeType,
        handleUploadUrl: "/api/admin/listening-review/evidence/upload",
        clientPayload: JSON.stringify({ uploadId: issuedUpload.uploadId }),
        multipart: kind === "SCREEN_RECORDING",
        onUploadProgress: ({ percentage }) => setProgress(clampPercentage(percentage)),
      });
      if (result.pathname !== issuedUpload.pathname) throw new Error("substituted-pathname");
      const verified = await verifyUpload(sessionId, issuedUpload.uploadId);
      if (!verified) throw new Error("verification-failed");
      updateDraft((current) => ({
        ...current,
        verifiedUploadIds: current.verifiedUploadIds.includes(issuedUpload.uploadId)
          ? current.verifiedUploadIds
          : [...current.verifiedUploadIds, issuedUpload.uploadId],
        dirty: true,
      }));
      setProgress(100);
      setStatus("VERIFIED");
    } catch {
      setStatus("ERROR");
    }
  };

  return (
    <aside aria-labelledby={`${instanceId}-evidence-heading`} className="surface rounded-2xl p-5 xl:sticky xl:top-5 xl:self-start">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-soft">Dấu vết kiểm chứng</p>
      <h2 id={`${instanceId}-evidence-heading`} className="mt-2 text-lg font-semibold">Bằng chứng riêng tư</h2>
      <p id={helpId} className="mt-2 text-sm leading-6 text-ink-soft">
        Tệp đi thẳng tới kho riêng tư. Chỉ ID đã được máy chủ đọc lại và xác minh mới có thể đi cùng quyết định.
      </p>

      {mutable ? <form data-upload-form onSubmit={handleSubmit} className="mt-5 grid gap-4">
        <label htmlFor={kindId} className="grid gap-2 text-sm font-medium">
          Loại bằng chứng
          <select
            id={kindId}
            data-evidence-kind
            value={kind}
            aria-describedby={helpId}
            onChange={(event) => handleKindChange(event.target.value)}
            className="field min-h-11 w-full"
          >
            {Object.entries(EVIDENCE_KIND_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label htmlFor={mimeId} className="grid gap-2 text-sm font-medium">
          Định dạng tệp
          <select
            id={mimeId}
            value={mimeType}
            onChange={(event) => {
              setMimeType(event.target.value as AllowedEvidenceMime);
              setFile(null);
              setStatus("IDLE");
              markDirty();
            }}
            className="field min-h-11 w-full"
          >
            {MIME_BY_KIND[kind].map((value) => <option key={value} value={value}>{MIME_LABELS[value]}</option>)}
          </select>
        </label>
        <label htmlFor={fileId} className="grid gap-2 text-sm font-medium">
          Chọn tệp bằng chứng
          <input
            id={fileId}
            data-evidence-file
            type="file"
            accept={MIME_BY_KIND[kind].join(",")}
            aria-describedby={helpId}
            onChange={(event) => handleFileChange(event.target.files?.[0] ?? null)}
            className="field w-full py-2 text-xs"
          />
        </label>
        {file ? <p className="break-all text-xs text-ink-soft">Tệp đã chọn: {file.name}</p> : null}
        <progress data-upload-progress aria-label="Tiến độ tải bằng chứng" max={100} value={progress} className="h-2 w-full accent-[var(--accent)]">
          {progress}%
        </progress>
        <button type="submit" disabled={!file || status === "UPLOADING"} className="min-h-11 rounded-lg bg-foreground px-4 text-sm font-semibold text-background disabled:cursor-not-allowed disabled:opacity-45">
          {status === "UPLOADING" ? "Đang tải và xác minh…" : "Tải bằng chứng riêng tư"}
        </button>
      </form> : null}

      {status === "VERIFIED" ? (
        <p role="status" aria-live="polite" className="mt-4 rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent-strong">Máy chủ đã xác minh tệp.</p>
      ) : null}
      {status === "ERROR" ? (
        <p role="alert" className="mt-4 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">Không thể xác minh tệp. Tệp này chưa đủ điều kiện để nộp.</p>
      ) : null}

      <div className="mt-6 border-t border-line pt-5">
        <h3 className="text-sm font-semibold">Bằng chứng đã khóa</h3>
        <div className="mt-3 grid gap-3">
          {evidence.length > 0 ? <SubmittedEvidenceList evidence={evidence} /> : <p className="text-sm text-ink-soft">Chưa có bằng chứng đã nộp trong phiên.</p>}
        </div>
      </div>
    </aside>
  );
}
