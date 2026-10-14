import type { ReactElement, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  calls: [] as string[],
  feature: vi.fn(),
  requireAdmin: vi.fn(),
  getView: vi.fn(),
  notFound: vi.fn(),
  parseUploadIntent: vi.fn(),
  createUploadIntent: vi.fn(),
  createStore: vi.fn(() => ({ kind: "private-store" })),
}));

vi.mock("@/lib/listening-review/feature", () => ({
  requireListeningReviewFeature: mocks.feature,
}));
vi.mock("@/lib/auth/session", () => ({ requireAdmin: mocks.requireAdmin }));
vi.mock("@/lib/listening-review/view", () => ({
  getListeningReviewSessionView: mocks.getView,
}));
vi.mock("next/navigation", () => ({ notFound: mocks.notFound }));
vi.mock("@/lib/listening-review/evidence-service", () => ({
  ListeningEvidenceService: class {
    createUploadIntent = mocks.createUploadIntent;
  },
}));
vi.mock("@/lib/listening-review/evidence-store.vercel", () => ({
  createVercelPrivateEvidenceStore: mocks.createStore,
}));
vi.mock("@/lib/listening-review/input", () => ({ parseUploadIntentPayload: mocks.parseUploadIntent }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import ListeningReviewSessionPage, {
  createListeningEvidenceUploadIntentAction,
} from "@/app/admin/listening-review/[sessionId]/page";
import { ListeningReviewDesk } from "@/components/admin/listening-review/ListeningReviewDesk";

function findElement(node: ReactNode, type: unknown): ReactElement<Record<string, unknown>> | null {
  if (!node || typeof node !== "object" || !("type" in node) || !("props" in node)) return null;
  const element = node as ReactElement<{ children?: ReactNode }>;
  if (element.type === type) return element as ReactElement<Record<string, unknown>>;
  const children = Array.isArray(element.props.children) ? element.props.children : [element.props.children];
  for (const child of children) {
    const match = findElement(child, type);
    if (match) return match;
  }
  return null;
}

const SUMMARY_VIEW = { kind: "SUMMARY_ONLY", sessionId: "session-1", state: "DRAFT", version: 5, canManageLifecycle: true } as const;

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("biên trang phiên duyệt Listening", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.calls.length = 0;
    mocks.feature.mockImplementation(() => { mocks.calls.push("feature"); });
    mocks.requireAdmin.mockImplementation(async () => {
      mocks.calls.push("admin");
      return { id: "admin-1", role: "ADMIN" };
    });
    mocks.getView.mockImplementation(async () => {
      mocks.calls.push("view");
      return SUMMARY_VIEW;
    });
    mocks.notFound.mockImplementation(() => { throw new Error("NOT_FOUND"); });
    mocks.parseUploadIntent.mockImplementation((input) => {
      mocks.calls.push("parse");
      return input;
    });
    mocks.createUploadIntent.mockImplementation(async () => {
      mocks.calls.push("service");
      return {
        uploadId: "upload-1",
        pathname: "listening-review/session-1/upload-1.mp4",
        clientPayload: { uploadId: "upload-1" },
        expiresAt: "2026-08-22T02:00:00.000Z",
        acceptedMimeType: "video/mp4",
        maxBytes: 100 * 1024 * 1024,
        providerToken: "không được truyền",
      };
    });
  });

  it("trả 404 trước admin và trước truy vấn view khi feature guard từ chối", async () => {
    mocks.feature.mockImplementation(() => {
      mocks.calls.push("feature");
      throw new Error("production");
    });

    await expect(ListeningReviewSessionPage({
      params: Promise.resolve({ sessionId: "session-1" }),
      searchParams: Promise.resolve({}),
    })).rejects.toThrow("NOT_FOUND");

    expect(mocks.calls).toEqual(["feature"]);
    expect(mocks.getView).not.toHaveBeenCalled();
  });

  it("xác thực rồi tải đúng một view phân vai và chỉ truyền DTO hữu hạn", async () => {
    const page = await ListeningReviewSessionPage({
      params: Promise.resolve({ sessionId: "session-1" }),
      searchParams: Promise.resolve({ message: "Đã lưu.", ignored: "không truyền" }),
    });

    expect(mocks.calls).toEqual(["feature", "admin", "view"]);
    expect(mocks.getView).toHaveBeenCalledWith(
      { actorUserId: "admin-1", sessionId: "session-1" },
      { diagnostics: expect.objectContaining({ success: expect.any(Function), failure: expect.any(Function) }) },
    );
    const desk = findElement(page, ListeningReviewDesk);
    expect(desk).not.toBeNull();
    expect(desk?.props.view).toEqual(SUMMARY_VIEW);
    expect(desk?.props.flashMessage).toBe("Đã lưu.");
    expect(desk?.props).not.toHaveProperty("expectedVersion");
    expect(JSON.stringify(desk?.props)).not.toContain("ignored");
  });

  it("ghi các biên trang trong Preview mà không ghi dữ liệu riêng hoặc đổi hành vi đọc", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    const page = await ListeningReviewSessionPage({
      params: Promise.resolve({ sessionId: "session-secret" }),
      searchParams: Promise.resolve({ message: "query-secret" }),
    });

    const entries = log.mock.calls.map(([line]) => JSON.parse(String(line)) as Record<string, unknown>);
    expect(entries.map((entry) => entry.stage)).toEqual([
      "DETAIL_ADMIN_AUTHORIZATION", "DETAIL_ROUTE_PARAMETER", "DETAIL_RSC_SERIALIZATION", "DETAIL_RSC_RENDER",
    ]);
    expect(new Set(entries.map((entry) => entry.correlationSuffix)).size).toBe(1);
    expect(entries.every((entry) => entry.success === true)).toBe(true);
    expect(mocks.calls).toEqual(["feature", "admin", "view"]);
    expect(findElement(page, ListeningReviewDesk)?.props.view).toEqual(SUMMARY_VIEW);
    expect(log.mock.calls.join()).not.toMatch(/session-secret|query-secret|admin-1|DRAFT/);
  });

  it("ghi lý do cố định khi quyền admin thất bại và giữ nguyên lỗi", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    const failure = new Error("account@example.com secret-error");
    mocks.requireAdmin.mockRejectedValue(failure);

    await expect(ListeningReviewSessionPage({
      params: Promise.resolve({ sessionId: "session-secret" }),
      searchParams: Promise.resolve({}),
    })).rejects.toBe(failure);

    expect(log.mock.calls.map(([line]) => JSON.parse(String(line)))).toEqual([
      expect.objectContaining({ stage: "DETAIL_ADMIN_AUTHORIZATION", success: false, reason: "ADMIN_AUTHORIZATION_FAILED" }),
    ]);
    expect(log.mock.calls.join()).not.toMatch(/account@example.com|secret-error|session-secret/);
    expect(mocks.getView).not.toHaveBeenCalled();
  });

  it("không ghi chẩn đoán chi tiết từ action tải lên", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    await createListeningEvidenceUploadIntentAction({
      sessionId: "session-secret", targetKind: "QUESTION", targetKey: "question-secret",
      evidenceKind: "SCREENSHOT", declaredMimeType: "image/png", idempotencyKey: "key-secret",
    });
    expect(log).not.toHaveBeenCalled();
    expect(mocks.calls).toEqual(["feature", "admin", "parse", "service"]);
  });

  it("cấp pathname máy chủ qua feature, admin, parser và service rồi trả DTO upload hữu hạn", async () => {
    const input = {
      sessionId: "session-1",
      targetKind: "QUESTION" as const,
      targetKey: "question-1",
      evidenceKind: "SCREEN_RECORDING" as const,
      declaredMimeType: "video/mp4" as const,
      idempotencyKey: "upload-key-1",
    };

    const result = await createListeningEvidenceUploadIntentAction(input);

    expect(mocks.calls).toEqual(["feature", "admin", "parse", "service"]);
    expect(mocks.createUploadIntent).toHaveBeenCalledWith({ actorUserId: "admin-1", ...input });
    expect(result).toEqual({
      uploadId: "upload-1",
      pathname: "listening-review/session-1/upload-1.mp4",
      expiresAt: "2026-08-22T02:00:00.000Z",
      acceptedMimeType: "video/mp4",
      maxBytes: 100 * 1024 * 1024,
    });
    expect(JSON.stringify(result)).not.toContain("providerToken");
    expect(JSON.stringify(result)).not.toContain("clientPayload");
  });

  it("không đọc payload intent khi feature guard từ chối", async () => {
    mocks.feature.mockImplementation(() => {
      mocks.calls.push("feature");
      throw new Error("disabled");
    });

    await expect(createListeningEvidenceUploadIntentAction({
      sessionId: "session-1",
      targetKind: "QUESTION",
      targetKey: "question-1",
      evidenceKind: "SCREENSHOT",
      declaredMimeType: "image/png",
      idempotencyKey: "upload-key-1",
    })).rejects.toThrow("disabled");

    expect(mocks.calls).toEqual(["feature"]);
    expect(mocks.requireAdmin).not.toHaveBeenCalled();
    expect(mocks.parseUploadIntent).not.toHaveBeenCalled();
    expect(mocks.createUploadIntent).not.toHaveBeenCalled();
  });
});
