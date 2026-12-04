import fs from "node:fs";
import path from "node:path";
import {
  Children,
  cloneElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { REPRESENTATIVE_DELIVERY_CELLS } from "@/lib/listening-review/coverage";
import type { ReviewDraft } from "@/components/admin/listening-review/EvidencePanel";
import { getListeningReviewSessionView, type ListeningReviewSessionView } from "@/lib/listening-review/view";

const hooks = vi.hoisted(() => ({
  cursor: 0,
  values: [] as unknown[],
  effects: [] as Array<() => void | (() => void)>,
  id: 0,
  doubleInvokeFunctional: false,
}));

const blobMocks = vi.hoisted(() => ({ upload: vi.fn() }));
const actionMocks = vi.hoisted(() => ({
  create: vi.fn(), assign: vi.fn(), start: vi.fn(), content: vi.fn(), delivery: vi.fn(),
  advance: vi.fn(), finalize: vi.fn(), void: vi.fn(),
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useId: () => `review-test-${hooks.id++}`,
    useEffect: (effect: () => void | (() => void)) => {
      hooks.effects.push(effect);
      effect();
    },
    useState: <T,>(initial: T | (() => T)) => {
      const index = hooks.cursor++;
      if (!(index in hooks.values)) {
        hooks.values[index] = typeof initial === "function" ? (initial as () => T)() : initial;
      }
      const setValue = (next: T | ((previous: T) => T)) => {
        const previous = hooks.values[index] as T;
        if (typeof next !== "function") {
          hooks.values[index] = next;
          return;
        }
        const updater = next as (current: T) => T;
        if (hooks.doubleInvokeFunctional) updater(previous);
        hooks.values[index] = updater(previous);
      };
      return [hooks.values[index] as T, setValue] as const;
    },
  };
});

vi.mock("@vercel/blob/client", () => ({ upload: blobMocks.upload }));
vi.mock("@/app/admin/listening-review/actions", () => ({
  createListeningReviewSessionAction: actionMocks.create,
  assignListeningReviewerAction: actionMocks.assign,
  startListeningReviewSessionAction: actionMocks.start,
  submitContentReviewAction: actionMocks.content,
  submitDeliveryCheckAction: actionMocks.delivery,
  advanceListeningReviewSessionAction: actionMocks.advance,
  finalizeListeningReviewSessionAction: actionMocks.finalize,
  voidListeningReviewSessionAction: actionMocks.void,
}));

import { CreateReviewSessionForm, ListeningReviewDesk } from "@/components/admin/listening-review/ListeningReviewDesk";

const HASHES = Array.from({ length: 8 }, (_, index) => `${index + 1}`.repeat(64));
const QUESTION_IDS = [
  "phase2-listening-pilot-001-conversation-strategies:q1",
  "phase2-listening-pilot-001-conversation-strategies:q2",
  "phase2-listening-pilot-001-conversation-strategies:q3",
  "phase2-listening-pilot-001-conversation-strategies:q4",
  "phase2-listening-pilot-001-living-science-exhibit:q1",
  "phase2-listening-pilot-001-living-science-exhibit:q2",
  "phase2-listening-pilot-001-living-science-exhibit:q3",
  "phase2-listening-pilot-001-living-science-exhibit:q4",
] as const;

const CONTENT_CHECKLIST = {
  LINGUISTICALLY_CORRECT: true,
  ANSWER_UNIQUELY_DEFENSIBLE: true,
  DISTRACTORS_OR_VARIANTS_BOUNDED: true,
  EXPLANATION_SUPPORTED_BY_AUDIO: true,
  DIFFICULTY_AND_NATURALNESS_REVIEWED: true,
} as const;

const DELIVERY_CHECKLIST = {
  USER_INITIATED_NO_AUTOPLAY: true,
  PLAYER_LABEL_ANNOUNCED: true,
  KEYBOARD_OR_TOUCH_OPERABLE: true,
  ANSWER_CONTROLS_AVAILABLE_WHEN_READY: true,
  RUNTIME_FAILURE_FAILS_CLOSED: true,
  TRANSCRIPT_HIDDEN_DURING_ATTEMPT: true,
  POST_SUBMISSION_TRANSCRIPT_BOUNDED: true,
  NO_PRIVATE_DISCLOSURE: true,
} as const;

const SNAPSHOT = {
  contractVersion: 1 as const,
  packId: "phase2-listening-pilot-001" as const,
  gitCommitSha: "a".repeat(40),
  packHash: "b".repeat(64),
  questions: QUESTION_IDS.map((questionId, index) => ({
    questionId,
    problemSlug: questionId.split(":")[0],
    orderIndex: index,
    type: index < 4 ? "LISTENING_MCQ" as const : "LISTENING_SHORT_ANSWER" as const,
    assetRef: index < 4
      ? "/media/listening/phase2-listening-pilot-001/asset-one-v1.mp3"
      : "/media/listening/phase2-listening-pilot-001/asset-two-v1.mp3",
    questionHash: HASHES[index],
  })),
};

function contentView(): Extract<ListeningReviewSessionView, { kind: "CURRENT" }> {
  return {
    kind: "CURRENT",
    sessionId: "session-1",
    state: "IN_REVIEW",
    version: 7,
    canManageLifecycle: true,
    historyTruncated: false,
    audience: "CONTENT_REVIEWER",
    source: {
      snapshot: SNAPSHOT,
      questions: SNAPSHOT.questions.map((question, index) => ({
        questionId: question.questionId,
        questionHash: question.questionHash,
        type: question.type,
        assetRef: question.assetRef,
        prompt: index === 0 ? "Câu hỏi <img src=x onerror=alert(1)>" : `Câu hỏi ${index + 1}`,
        transcript: `Bản chép lời ${index + 1}`,
        explanation: index === 0 ? "Giải thích riêng không dành cho delivery" : `Giải thích ${index + 1}`,
        options: question.type === "LISTENING_MCQ"
          ? ["A", "B", "C", "D"].map((id) => ({ id, text: `Lựa chọn ${id}` }))
          : [],
        answer: question.type === "LISTENING_MCQ"
          ? { kind: "MCQ" as const, correctOptionId: "B" }
          : { kind: "SHORT_ANSWER" as const, acceptedAnswers: ["câu trả lời chuẩn"] },
      })),
    },
    revisions: [
      {
        id: "revision-<img>.png", targetKind: "QUESTION", targetKey: QUESTION_IDS[0], result: "PASS",
        checklist: CONTENT_CHECKLIST, note: "<img src=x onerror=alert('submitted-note')>",
        submittedAt: "2026-08-22T01:00:00.000Z", stale: true,
        evidence: [{
          id: "evidence-<script>.png", uploadId: "upload-exact-1", kind: "SCREENSHOT", mimeType: "image/png",
          byteLength: 1234, sha256: "c".repeat(64), uploadedAt: "2026-08-22T01:01:00.000Z", retentionStatus: "ACTIVE",
        }],
      },
    ],
  };
}

function deliveryView(): Extract<ListeningReviewSessionView, { kind: "CURRENT" }> {
  return {
    kind: "CURRENT",
    sessionId: "session-1",
    state: "IN_REVIEW",
    version: 7,
    canManageLifecycle: true,
    historyTruncated: false,
    audience: "DELIVERY_REVIEWER",
    source: {
      snapshot: SNAPSHOT,
      cells: REPRESENTATIVE_DELIVERY_CELLS.map(({ cellKey, assetId, questionType, flow }) => ({
        cellKey, assetId, questionType, flow,
      })),
    },
    revisions: [
      {
        id: "delivery-1", targetKind: "DELIVERY", targetKey: REPRESENTATIVE_DELIVERY_CELLS[0].cellKey, result: "PASS",
        checklist: DELIVERY_CHECKLIST, note: "Dấu vết phân phối đã khóa", submittedAt: "2026-08-22T01:00:00.000Z", stale: true,
        evidence: [{
          id: "delivery-evidence-1", uploadId: "delivery-upload-1", kind: "SCREEN_RECORDING", mimeType: "video/mp4",
          byteLength: 4096, sha256: "d".repeat(64), uploadedAt: "2026-08-22T01:02:00.000Z", retentionStatus: "ACTIVE",
        }],
      },
    ],
  };
}

type DeskProps = Parameters<typeof ListeningReviewDesk>[0];

it("generates independent browser correlation metadata and logs only the client submission receipt", () => {
  vi.stubEnv("VERCEL_ENV", "preview");
  const log = vi.spyOn(console, "info").mockImplementation(() => {});
  try {
    const form = CreateReviewSessionForm({ initialIdempotencyKey: "private-browser-key" }) as ReactElement<Record<string, unknown>>;
    const field = { value: "" };
    const submit = form.props.onSubmit as (event: unknown) => void;
    expect(submit).toBeTypeOf("function");
    submit({ currentTarget: { elements: { namedItem: () => field } } });
    expect(field.value).toMatch(/^[a-f0-9-]{36}$/);
    const entry = JSON.parse(log.mock.calls[0][0] as string);
    expect(entry).toMatchObject({ stage: "CLIENT_SUBMISSION", success: true, correlationId: field.value });
    expect(Object.keys(entry).sort()).toEqual(["correlationId", "stage", "success", "timestamp"]);
    expect(JSON.stringify(entry)).not.toContain("private-browser-key");
    const metadata = one(form, (element) => element.type === "input" && element.props.name === "diagnosticCorrelationId");
    expect(metadata.props.type).toBe("hidden");
    const payload = one(form, (element) => element.type === "input" && element.props.name === "payload");
    expect(JSON.parse(payload.props.value as string)).toEqual({ idempotencyKey: "private-browser-key" });
  } finally { log.mockRestore(); vi.unstubAllEnvs(); }
});

function defaultProps(view: ListeningReviewSessionView = contentView()): DeskProps {
  return {
    view,
    flashMessage: null,
    createIdempotencyKey: () => crypto.randomUUID(),
    requestUploadIntent: vi.fn(),
    verifyUpload: vi.fn(),
    confirmNavigation: vi.fn(() => true),
  };
}

function resetHooks(): void {
  hooks.cursor = 0;
  hooks.values.length = 0;
  hooks.effects.length = 0;
  hooks.id = 0;
  hooks.doubleInvokeFunctional = false;
}

function beginRender(): void {
  hooks.cursor = 0;
  hooks.effects.length = 0;
  hooks.id = 0;
}

function expand(node: ReactNode): ReactNode {
  if (!isValidElement<Record<string, unknown>>(node)) return node;
  if (typeof node.type === "function") {
    return expand((node.type as (props: Record<string, unknown>) => ReactNode)(node.props));
  }
  const children = Children.toArray(node.props.children as ReactNode).map(expand);
  return cloneElement(node, node.props, ...children);
}

function renderHost(props: DeskProps): ReactNode {
  beginRender();
  return expand(ListeningReviewDesk(props));
}

function elements(
  node: ReactNode,
  predicate: (element: ReactElement<Record<string, unknown>>) => boolean,
): Array<ReactElement<Record<string, unknown>>> {
  if (!isValidElement<Record<string, unknown>>(node)) return [];
  const current = predicate(node) ? [node] : [];
  return [
    ...current,
    ...Children.toArray(node.props.children as ReactNode).flatMap((child) => elements(child, predicate)),
  ];
}

function one(node: ReactNode, predicate: (element: ReactElement<Record<string, unknown>>) => boolean) {
  const matches = elements(node, predicate);
  expect(matches).toHaveLength(1);
  return matches[0];
}

function visibleMarkup(props: DeskProps): string {
  beginRender();
  return renderToStaticMarkup(<ListeningReviewDesk {...props} />);
}

beforeEach(() => {
  resetHooks();
  vi.clearAllMocks();
  blobMocks.upload.mockResolvedValue({ pathname: "server/path.mp4" });
});

describe("bàn duyệt Listening ba vùng", () => {
  it("kết xuất đúng tám câu theo thứ tự, trạng thái, stale, hash và ma trận tách biệt", () => {
    const tree = renderHost(defaultProps());
    const questionItems = elements(tree, (element) => typeof element.props["data-question-key"] === "string");
    expect(questionItems.map((item) => item.props["data-question-key"])).toEqual(QUESTION_IDS);

    const html = visibleMarkup(defaultProps());
    expect(html).toContain("Bản duyệt cũ");
    expect(html).toContain(HASHES[0].slice(0, 10));
    expect(html).toContain("Câu hỏi chuẩn");
    expect(html).toContain("Ma trận phân phối");
    expect(html).toContain("xl:grid-cols-[minmax(15rem,0.8fr)_minmax(0,1.65fr)_minmax(17rem,0.95fr)]");
  });

  it("chỉ dùng revision mới nhất để hiển thị trạng thái stale trong navigator và workspace", () => {
    const content = contentView();
    const freshContent = {
      ...content,
      revisions: [
        ...content.revisions,
        { ...content.revisions[0], id: "revision-2", submittedAt: "2026-08-22T01:05:00.000Z", stale: false },
      ],
    };
    expect(visibleMarkup(defaultProps(freshContent))).not.toContain("Bản duyệt cũ không còn khớp");

    resetHooks();
    const delivery = deliveryView();
    const freshDelivery = {
      ...delivery,
      revisions: [
        ...delivery.revisions,
        { ...delivery.revisions[0], id: "delivery-2", submittedAt: "2026-08-22T01:05:00.000Z", stale: false },
      ],
    };
    const html = visibleMarkup(defaultProps(freshDelivery));
    expect(html).not.toContain("Kết quả đã nộp đang cũ");
    expect(html).toContain("7/19 đã đạt");
  });

  it("giữ trạng thái và stale mới nhất của câu bị hơn 200 revision câu khác đẩy khỏi cửa sổ", async () => {
    const canonical = contentView().source;
    if (!("questions" in canonical)) throw new Error("Expected content source.");
    const crowdedQuestionId = canonical.snapshot.questions[0].questionId;
    const evictedQuestionId = canonical.snapshot.questions[7].questionId;
    const crowdedWindow = Array.from({ length: 200 }, (_, index) => ({
      id: `crowded-question-${index}`,
      targetKind: "QUESTION" as const,
      targetKey: crowdedQuestionId,
      result: "NEEDS_CHANGES" as const,
      checklistJson: CONTENT_CHECKLIST,
      note: `Lần sửa đông ${index}`,
      submittedAt: new Date(1_800_000_000_000 + index),
      stale: false,
    }));
    const latestEvicted = {
      id: "latest-evicted-question",
      targetKind: "QUESTION" as const,
      targetKey: evictedQuestionId,
      result: "BLOCKED" as const,
      checklistJson: CONTENT_CHECKLIST,
      note: "Cần chặn câu bị đẩy khỏi lịch sử gần nhất",
      submittedAt: new Date(1_700_000_000_000),
      stale: true,
    };
    const repository = {
      readSessionForView: vi.fn().mockResolvedValue({
        id: "session-skewed-content", state: "IN_REVIEW", version: 7, creatorUserId: "admin-a",
        snapshotJson: canonical.snapshot,
        assignments: [{ role: "CONTENT_REVIEWER", reviewerUserId: "admin-a" }],
      }),
      listRevisionsForView: vi.fn().mockResolvedValue({ items: crowdedWindow, truncated: true }),
      listLatestRevisionsByTargetForView: vi.fn().mockResolvedValue([crowdedWindow[199], latestEvicted]),
      listEvidenceForView: vi.fn().mockResolvedValue({ items: [], truncated: false }),
    };
    const view = await getListeningReviewSessionView(
      { actorUserId: "admin-a", sessionId: "session-skewed-content" },
      { readCanonicalSource: async () => ({ snapshot: canonical.snapshot, reviewDto: canonical }), repository },
    );
    expect(view.kind).toBe("CURRENT");
    if (view.kind !== "CURRENT") return;

    const props = defaultProps(view);
    let tree = renderHost(props);
    const evictedButton = one(tree, (element) => element.props["data-question-key"] === evictedQuestionId);
    expect(renderToStaticMarkup(evictedButton)).toContain("Bị chặn");
    expect(renderToStaticMarkup(evictedButton)).toContain("Bản duyệt cũ");
    (evictedButton.props.onClick as () => void)();
    tree = renderHost(props);
    expect(renderToStaticMarkup(tree)).toContain("Bản duyệt cũ không còn khớp");
  });

  it("giữ latest của mọi ô để coverage đủ 19 yêu cầu dù một ô có hơn 200 revision mới hơn", async () => {
    const canonical = contentView().source;
    if (!("questions" in canonical)) throw new Error("Expected content source.");
    const crowdedCell = REPRESENTATIVE_DELIVERY_CELLS[0];
    const crowdedWindow = Array.from({ length: 200 }, (_, index) => ({
      id: `crowded-delivery-${index}`,
      targetKind: "DELIVERY" as const,
      targetKey: crowdedCell.cellKey,
      result: "PASS" as const,
      checklistJson: DELIVERY_CHECKLIST,
      note: null,
      submittedAt: new Date(1_800_000_000_000 + index),
      stale: false,
    }));
    const latestByCell = REPRESENTATIVE_DELIVERY_CELLS.map((cell, index) => index === 0
      ? crowdedWindow[199]
      : {
        id: `latest-cell-${index}`,
        targetKind: "DELIVERY" as const,
        targetKey: cell.cellKey,
        result: "PASS" as const,
        checklistJson: DELIVERY_CHECKLIST,
        note: null,
        submittedAt: new Date(1_700_000_000_000 + index),
        stale: false,
      });
    const repository = {
      readSessionForView: vi.fn().mockResolvedValue({
        id: "session-skewed-delivery", state: "IN_REVIEW", version: 7, creatorUserId: "admin-a",
        snapshotJson: canonical.snapshot,
        assignments: [{ role: "DELIVERY_REVIEWER", reviewerUserId: "admin-a" }],
      }),
      listRevisionsForView: vi.fn().mockResolvedValue({ items: crowdedWindow, truncated: true }),
      listLatestRevisionsByTargetForView: vi.fn().mockResolvedValue(latestByCell),
      listEvidenceForView: vi.fn().mockResolvedValue({ items: [], truncated: false }),
    };
    const view = await getListeningReviewSessionView(
      { actorUserId: "admin-a", sessionId: "session-skewed-delivery" },
      { readCanonicalSource: async () => ({ snapshot: canonical.snapshot, reviewDto: canonical }), repository },
    );
    expect(view.kind).toBe("CURRENT");
    if (view.kind !== "CURRENT") return;

    const html = visibleMarkup(defaultProps(view));
    expect(html).toContain("19/19 đã đạt");
    expect(repository.listLatestRevisionsByTargetForView).toHaveBeenCalledWith({
      sessionId: "session-skewed-delivery",
      targetKind: "DELIVERY",
      targetKeys: REPRESENTATIVE_DELIVERY_CELLS.map((cell) => cell.cellKey),
    });
  });

  it("thông báo rõ khi lịch sử chi tiết đã bị giới hạn nhưng bản ghi cũ vẫn tồn tại", () => {
    const html = visibleMarkup(defaultProps({ ...contentView(), historyTruncated: true }));
    expect(html).toContain("Còn các lần nộp cũ hơn");
    expect(html).toContain("vẫn được lưu trong hệ thống");
  });

  it("dùng nhãn/mô tả ổn định, thông báo ngữ nghĩa và không tự động phát", () => {
    const tree = renderHost(defaultProps());
    const ids = elements(tree, (element) => typeof element.props.id === "string").map((element) => element.props.id);
    expect(new Set(ids).size).toBe(ids.length);

    const html = visibleMarkup(defaultProps());
    expect(html).toContain('role="status"');
    expect(html).toContain('role="alert"');
    expect(html).toContain("Trình phát âm thanh bài nghe");
    expect(html).not.toContain("autoplay");
    expect(html).toContain("Kết quả duyệt câu hỏi");
    expect(html).toContain("Ghi chú quyết định");
  });

  it("xếp ma trận hữu hạn từ DTO và hiển thị đủ 19 yêu cầu bằng tiếng Việt", () => {
    const props = defaultProps(deliveryView());
    const tree = renderHost(props);
    expect(elements(tree, (element) => typeof element.props["data-delivery-key"] === "string")).toHaveLength(REPRESENTATIVE_DELIVERY_CELLS.length);

    const html = visibleMarkup(props);
    for (const label of [
      "Tệp nghe 01", "Tệp nghe 02", "Câu hỏi trắc nghiệm nghe", "Câu trả lời ngắn nghe",
      "Luồng luyện tập", "Luồng chẩn đoán", "Luồng contest", "Trình duyệt Chrome",
      "Trình duyệt Edge", "Trình duyệt Firefox", "Trình duyệt Safari", "Hệ điều hành Android",
      "Hệ điều hành iOS", "Thiết bị Android vật lý", "Thiết bị iOS vật lý", "Thiết bị đám mây",
      "NVDA trên Windows", "VoiceOver trên macOS hoặc iOS", "TalkBack trên Android",
    ]) expect(html).toContain(label);
    expect(html).not.toContain(">PHYSICAL<");
    expect(html).not.toContain(">SCREEN_RECORDING<");
  });

  it("không tiết lộ nội dung riêng cho delivery hoặc admin chưa được phân công", () => {
    const deliveryHtml = visibleMarkup(defaultProps(deliveryView()));
    expect(deliveryHtml).not.toContain("Giải thích riêng không dành cho delivery");
    expect(deliveryHtml).not.toContain("câu trả lời chuẩn");
    expect(deliveryHtml).not.toContain("Ghi chú quyết định nội dung");

    resetHooks();
    const summaryHtml = visibleMarkup(defaultProps({ kind: "SUMMARY_ONLY", sessionId: "session-1", state: "DRAFT", version: 2, canManageLifecycle: false }));
    expect(summaryHtml).toContain("Bạn chưa được phân công");
    expect(summaryHtml).not.toContain("Bản chép lời");
    expect(summaryHtml).not.toContain("Giải thích");
  });

  it("giữ draft riêng theo câu và xác nhận trước khi thay draft bẩn", () => {
    const keys = ["review-1", "upload-1", "review-2", "upload-2", "review-3", "upload-3"];
    const createKey = vi.fn(() => keys.shift() ?? "unexpected-key");
    const confirmNavigation = vi.fn(() => false);
    const props = { ...defaultProps(), createIdempotencyKey: createKey, confirmNavigation };

    let tree = renderHost(props);
    expect(createKey).toHaveBeenCalledTimes(2);
    const firstQuestion = one(tree, (element) => element.props["data-question-key"] === QUESTION_IDS[0]);
    (firstQuestion.props.onClick as () => void)();
    expect(createKey).toHaveBeenCalledTimes(2);

    const secondQuestion = one(tree, (element) => element.props["data-question-key"] === QUESTION_IDS[1]);
    (secondQuestion.props.onClick as () => void)();
    expect(createKey).toHaveBeenCalledTimes(4);

    tree = renderHost(props);
    const note = one(tree, (element) => element.props["data-review-note"] === QUESTION_IDS[1]);
    (note.props.onChange as (event: { target: { value: string } }) => void)({ target: { value: "Draft riêng câu 2" } });

    tree = renderHost(props);
    const thirdQuestion = one(tree, (element) => element.props["data-question-key"] === QUESTION_IDS[2]);
    (thirdQuestion.props.onClick as () => void)();
    expect(confirmNavigation).toHaveBeenCalledTimes(1);
    tree = renderHost(props);
    expect(one(tree, (element) => element.props["data-review-note"] === QUESTION_IDS[1]).props.value).toBe("Draft riêng câu 2");

    confirmNavigation.mockReturnValue(true);
    (one(tree, (element) => element.props["data-question-key"] === QUESTION_IDS[2]).props.onClick as () => void)();
    expect(createKey).toHaveBeenCalledTimes(6);
    tree = renderHost(props);
    expect(one(tree, (element) => element.props["data-review-note"] === QUESTION_IDS[2]).props.value).toBe("");
  });

  it("áp dụng cùng vòng đời draft và khóa riêng cho từng ô phân phối", () => {
    const keys = ["delivery-review-1", "delivery-upload-1", "delivery-review-2", "delivery-upload-2", "delivery-review-3", "delivery-upload-3"];
    const createKey = vi.fn(() => keys.shift() ?? "unexpected-delivery-key");
    const confirmNavigation = vi.fn(() => false);
    const props = { ...defaultProps(deliveryView()), createIdempotencyKey: createKey, confirmNavigation };
    const firstCell = REPRESENTATIVE_DELIVERY_CELLS[0].cellKey;
    const secondCell = REPRESENTATIVE_DELIVERY_CELLS[1].cellKey;
    const thirdCell = REPRESENTATIVE_DELIVERY_CELLS[2].cellKey;

    let tree = renderHost(props);
    expect(createKey).toHaveBeenCalledTimes(2);
    (one(tree, (element) => element.props["data-delivery-key"] === firstCell).props.onClick as () => void)();
    expect(createKey).toHaveBeenCalledTimes(2);
    (one(tree, (element) => element.props["data-delivery-key"] === secondCell).props.onClick as () => void)();
    expect(createKey).toHaveBeenCalledTimes(4);

    tree = renderHost(props);
    (one(tree, (element) => element.props["data-review-note"] === secondCell).props.onChange as (event: { target: { value: string } }) => void)({ target: { value: "Draft ô thứ hai" } });
    tree = renderHost(props);
    (one(tree, (element) => element.props["data-delivery-key"] === thirdCell).props.onClick as () => void)();
    expect(confirmNavigation).toHaveBeenCalledTimes(1);
    tree = renderHost(props);
    expect(one(tree, (element) => element.props["data-review-note"] === secondCell).props.value).toBe("Draft ô thứ hai");

    confirmNavigation.mockReturnValue(true);
    (one(tree, (element) => element.props["data-delivery-key"] === thirdCell).props.onClick as () => void)();
    expect(createKey).toHaveBeenCalledTimes(6);
    tree = renderHost(props);
    expect(one(tree, (element) => element.props["data-review-note"] === thirdCell).props.value).toBe("");
  });

  it("tạo khóa ngoài updater nên Strict Mode gọi lặp không sinh thêm UUID", () => {
    const createKey = vi.fn()
      .mockReturnValueOnce("review-1")
      .mockReturnValueOnce("upload-1")
      .mockReturnValueOnce("review-2")
      .mockReturnValueOnce("upload-2");
    const props = { ...defaultProps(), createIdempotencyKey: createKey };
    hooks.doubleInvokeFunctional = true;

    const tree = renderHost(props);
    expect(createKey).toHaveBeenCalledTimes(2);
    (one(tree, (element) => element.props["data-question-key"] === QUESTION_IDS[1]).props.onClick as () => void)();

    expect(createKey).toHaveBeenCalledTimes(4);
    const rerendered = renderHost(props);
    const payload = JSON.parse(one(
      one(rerendered, (element) => element.props["data-review-form"] === "QUESTION"),
      (element) => element.props.name === "payload",
    ).props.value as string);
    expect(payload.idempotencyKey).toBe("review-2");
  });

  it("bỏ draft nguồn bẩn, giữ nguyên draft đích và tạo draft sạch khi quay lại", () => {
    const keys = [
      "review-1", "upload-1", "review-2", "upload-2",
      "review-3", "upload-3", "review-4", "upload-4",
    ];
    const createKey = vi.fn(() => keys.shift() ?? "unexpected-key");
    const confirmNavigation = vi.fn(() => false);
    const props = { ...defaultProps(), createIdempotencyKey: createKey, confirmNavigation };
    hooks.doubleInvokeFunctional = true;

    let tree = renderHost(props);
    (one(tree, (element) => element.props["data-question-key"] === QUESTION_IDS[1]).props.onClick as () => void)();
    tree = renderHost(props);
    const draftsIndex = hooks.values.findIndex((value) => value !== null
      && typeof value === "object"
      && QUESTION_IDS[0] in (value as Record<string, unknown>)
      && QUESTION_IDS[1] in (value as Record<string, unknown>));
    expect(draftsIndex).toBeGreaterThanOrEqual(0);
    const storedDrafts = hooks.values[draftsIndex] as Record<string, ReviewDraft>;
    hooks.values[draftsIndex] = {
      ...storedDrafts,
      [QUESTION_IDS[0]]: { ...storedDrafts[QUESTION_IDS[0]], note: "Draft đích đang bẩn", dirty: true },
    };
    (one(tree, (element) => element.props["data-review-note"] === QUESTION_IDS[1]).props.onChange as (event: { target: { value: string } }) => void)({ target: { value: "Draft nguồn sẽ bỏ" } });
    tree = renderHost(props);

    (one(tree, (element) => element.props["data-question-key"] === QUESTION_IDS[0]).props.onClick as () => void)();
    expect(confirmNavigation).toHaveBeenCalledTimes(1);
    expect(createKey).toHaveBeenCalledTimes(4);
    tree = renderHost(props);
    expect(one(tree, (element) => element.props["data-review-note"] === QUESTION_IDS[1]).props.value).toBe("Draft nguồn sẽ bỏ");

    confirmNavigation.mockReturnValue(true);
    (one(tree, (element) => element.props["data-question-key"] === QUESTION_IDS[0]).props.onClick as () => void)();
    expect(createKey).toHaveBeenCalledTimes(4);
    tree = renderHost(props);
    expect(one(tree, (element) => element.props["data-review-note"] === QUESTION_IDS[0]).props.value).toBe("Draft đích đang bẩn");

    (one(tree, (element) => element.props["data-question-key"] === QUESTION_IDS[1]).props.onClick as () => void)();
    expect(createKey).toHaveBeenCalledTimes(6);
    tree = renderHost(props);
    expect(one(tree, (element) => element.props["data-review-note"] === QUESTION_IDS[1]).props.value).toBe("");
    expect(JSON.parse(one(
      one(tree, (element) => element.props["data-review-form"] === "QUESTION"),
      (element) => element.props.name === "payload",
    ).props.value as string).idempotencyKey).toBe("review-3");

    (one(tree, (element) => element.props["data-question-key"] === QUESTION_IDS[0]).props.onClick as () => void)();
    expect(createKey).toHaveBeenCalledTimes(8);
    tree = renderHost(props);
    expect(one(tree, (element) => element.props["data-review-note"] === QUESTION_IDS[0]).props.value).toBe("");
  });

  it("giữ draft và khóa qua pending, retry, failure; chỉ remount sau redirect tạo ranh giới sạch", async () => {
    const addEventListener = vi.fn();
    const removeEventListener = vi.fn();
    vi.stubGlobal("window", { addEventListener, removeEventListener, confirm: vi.fn(() => true) });
    const keys = ["review-before", "upload-before", "review-after", "upload-after"];
    const createKey = vi.fn(() => keys.shift() ?? "unexpected-key");
    let rejectPending: ((reason: Error) => void) | undefined;
    const submitContent = vi.fn()
      .mockImplementationOnce(() => new Promise<void>((_resolve, reject) => { rejectPending = reject; }))
      .mockRejectedValueOnce(new Error("retry-failure"));
    const props = { ...defaultProps(), createIdempotencyKey: createKey, submitContentReview: submitContent };

    let tree = renderHost(props);
    expect(addEventListener).not.toHaveBeenCalledWith("beforeunload", expect.any(Function));
    const note = one(tree, (element) => element.props["data-review-note"] === QUESTION_IDS[0]);
    (note.props.onChange as (event: { target: { value: string } }) => void)({ target: { value: "Cần sửa" } });
    tree = renderHost(props);
    expect(addEventListener).toHaveBeenCalledWith("beforeunload", expect.any(Function));

    const result = one(tree, (element) => element.props["data-result-value"] === "NEEDS_CHANGES");
    (result.props.onChange as () => void)();
    tree = renderHost(props);
    const form = one(tree, (element) => element.props["data-review-form"] === "QUESTION");
    const payloadInput = one(form, (element) => element.props.name === "payload");
    const formData = new FormData();
    formData.set("payload", payloadInput.props.value as string);
    const pending = (form.props.action as (value: FormData) => Promise<void>)(formData);

    expect(submitContent).toHaveBeenCalledWith(formData);
    const submittedPayload = JSON.parse(formData.get("payload") as string);
    expect(submittedPayload).toEqual(expect.objectContaining({
      sessionId: "session-1",
      questionId: QUESTION_IDS[0],
      result: "NEEDS_CHANGES",
      note: "Cần sửa",
      expectedVersion: 7,
      idempotencyKey: "review-before",
    }));

    tree = renderHost(props);
    expect(one(tree, (element) => element.props["data-review-note"] === QUESTION_IDS[0]).props.value).toBe("Cần sửa");
    expect(JSON.parse(one(
      one(tree, (element) => element.props["data-review-form"] === "QUESTION"),
      (element) => element.props.name === "payload",
    ).props.value as string).idempotencyKey).toBe("review-before");

    rejectPending?.(new Error("redirect-or-server-failure"));
    await expect(pending).rejects.toThrow("redirect-or-server-failure");
    tree = renderHost(props);
    const retryForm = one(tree, (element) => element.props["data-review-form"] === "QUESTION");
    const retryPayload = one(retryForm, (element) => element.props.name === "payload").props.value as string;
    expect(JSON.parse(retryPayload)).toEqual(submittedPayload);
    const retryFormData = new FormData();
    retryFormData.set("payload", retryPayload);
    await expect((retryForm.props.action as (value: FormData) => Promise<void>)(retryFormData)).rejects.toThrow("retry-failure");
    expect(submitContent).toHaveBeenCalledTimes(2);
    expect(JSON.parse(retryFormData.get("payload") as string).idempotencyKey).toBe("review-before");

    resetHooks();
    const remounted = renderHost({ ...props, initialDraftKeys: { review: "review-after", upload: "upload-after" } });
    expect(one(remounted, (element) => element.props["data-review-note"] === QUESTION_IDS[0]).props.value).toBe("");
    expect(JSON.parse(one(
      one(remounted, (element) => element.props["data-review-form"] === "QUESTION"),
      (element) => element.props.name === "payload",
    ).props.value as string).idempotencyKey).toBe("review-after");
    vi.unstubAllGlobals();
  });

  it("không tự thay khóa hoặc xóa draft từ callback sau action", async () => {
    const redirectBoundary = new Error("NEXT_REDIRECT");
    const submitContent = vi.fn(async (): Promise<never> => { throw redirectBoundary; });
    const props = {
      ...defaultProps(),
      initialDraftKeys: { review: "stable-review-key", upload: "stable-upload-key" },
      submitContentReview: submitContent,
    };
    let tree = renderHost(props);
    (one(tree, (element) => element.props["data-review-note"] === QUESTION_IDS[0]).props.onChange as (event: { target: { value: string } }) => void)({ target: { value: "Giữ đến redirect" } });
    tree = renderHost(props);
    const form = one(tree, (element) => element.props["data-review-form"] === "QUESTION");
    const formData = new FormData();
    formData.set("payload", one(form, (element) => element.props.name === "payload").props.value as string);

    await expect((form.props.action as (value: FormData) => Promise<void>)(formData)).rejects.toBe(redirectBoundary);

    tree = renderHost(props);
    expect(one(tree, (element) => element.props["data-review-note"] === QUESTION_IDS[0]).props.value).toBe("Giữ đến redirect");
    expect(JSON.parse(one(
      one(tree, (element) => element.props["data-review-form"] === "QUESTION"),
      (element) => element.props.name === "payload",
    ).props.value as string).idempotencyKey).toBe("stable-review-key");
  });

  it("hiển thị lỗi action hữu hạn và giữ nguyên draft cùng khóa để thử lại", async () => {
    const submitContent = vi.fn(async () => ({
      kind: "FAILURE" as const,
      code: "CONFLICT" as const,
      message: "Phiên duyệt đã thay đổi. Vui lòng tải lại." as const,
    }));
    const requestUploadIntent = vi.fn(async () => ({
      uploadId: "retry-upload-id",
      pathname: "listening-review/session-1/retry.png",
      expiresAt: "2026-08-22T02:00:00.000Z",
      acceptedMimeType: "image/png" as const,
      maxBytes: 10 * 1024 * 1024,
    }));
    const props = {
      ...defaultProps(),
      initialDraftKeys: { review: "retry-review-key", upload: "retry-upload-key" },
      submitContentReview: submitContent,
      requestUploadIntent,
      verifyUpload: vi.fn(async () => true),
    };
    let tree = renderHost(props);
    (one(tree, (element) => element.props["data-review-note"] === QUESTION_IDS[0]).props.onChange as (event: { target: { value: string } }) => void)({ target: { value: "Bản nháp cần giữ" } });
    tree = renderHost(props);
    (one(tree, (element) => element.props["data-result-value"] === "NEEDS_CHANGES").props.onChange as () => void)();
    tree = renderHost(props);
    const form = one(tree, (element) => element.props["data-review-form"] === "QUESTION");
    const formData = new FormData();
    formData.set("payload", one(form, (element) => element.props.name === "payload").props.value as string);

    await (form.props.action as (value: FormData) => Promise<void>)(formData);
    tree = renderHost(props);

    const failure = one(tree, (element) => element.props["data-submission-failure"] === "CONFLICT");
    expect(failure.props.role).toBe("alert");
    expect(renderToStaticMarkup(failure)).toContain("Phiên duyệt đã thay đổi. Vui lòng tải lại.");
    expect(one(tree, (element) => element.props["data-review-note"] === QUESTION_IDS[0]).props.value).toBe("Bản nháp cần giữ");
    const retryPayload = JSON.parse(one(
      one(tree, (element) => element.props["data-review-form"] === "QUESTION"),
      (element) => element.props.name === "payload",
    ).props.value as string);
    expect(retryPayload).toEqual(expect.objectContaining({
      idempotencyKey: "retry-review-key",
      note: "Bản nháp cần giữ",
    }));

    const file = new File(["png"], "retry.png", { type: "image/png" });
    (one(tree, (element) => element.props["data-evidence-file"] === true).props.onChange as (event: { target: { files: File[] } }) => void)({ target: { files: [file] } });
    tree = renderHost(props);
    await (one(tree, (element) => element.props["data-upload-form"] === true).props.onSubmit as (event: { preventDefault: () => void }) => Promise<void>)({ preventDefault: vi.fn() });
    expect(requestUploadIntent).toHaveBeenCalledWith(expect.objectContaining({ idempotencyKey: "retry-upload-key" }));
  });

  it("đưa đúng version lưu trữ vào mọi FormData vòng đời, phân công và quyết định", () => {
    const parsedPayloads = (tree: ReactNode) => elements(
      tree,
      (element) => element.type === "input" && element.props.name === "payload",
    ).map((input) => JSON.parse(input.props.value as string) as Record<string, unknown>);

    let tree = renderHost(defaultProps({ kind: "SUMMARY_ONLY", sessionId: "session-1", state: "DRAFT", version: 9, canManageLifecycle: true }));
    let payloads = parsedPayloads(tree);
    expect(payloads.filter((payload) => "role" in payload)).toEqual([
      expect.objectContaining({ role: "CONTENT_REVIEWER", expectedVersion: 9 }),
      expect.objectContaining({ role: "DELIVERY_REVIEWER", expectedVersion: 9 }),
    ]);
    expect(payloads).toEqual(expect.arrayContaining([
      expect.objectContaining({ action: "START", expectedVersion: 9 }),
      expect.objectContaining({ action: "VOID", expectedVersion: 9 }),
    ]));

    resetHooks();
    tree = renderHost(defaultProps());
    payloads = parsedPayloads(tree);
    expect(payloads).toEqual(expect.arrayContaining([
      expect.objectContaining({ action: "READY_FOR_SIGN_OFF", expectedVersion: 7 }),
      expect.objectContaining({ action: "VOID", expectedVersion: 7 }),
      expect.objectContaining({ questionId: QUESTION_IDS[0], expectedVersion: 7 }),
    ]));

    resetHooks();
    tree = renderHost(defaultProps(deliveryView()));
    expect(parsedPayloads(tree)).toEqual(expect.arrayContaining([
      expect.objectContaining({ cellKey: REPRESENTATIVE_DELIVERY_CELLS[0].cellKey, expectedVersion: 7 }),
    ]));

    resetHooks();
    tree = renderHost(defaultProps({ kind: "SUMMARY_ONLY", sessionId: "session-1", state: "READY_FOR_SIGN_OFF", version: 11, canManageLifecycle: true }));
    expect(parsedPayloads(tree)).toEqual(expect.arrayContaining([
      expect.objectContaining({ action: "FINALIZED", expectedVersion: 11 }),
      expect.objectContaining({ action: "VOID", expectedVersion: 11 }),
    ]));
  });

  it.each([
    ["DRAFT", ["START", "VOID"]],
    ["READY_FOR_SIGN_OFF", ["FINALIZED", "VOID"]],
    ["FINALIZED", []],
    ["VOID", []],
  ] as const)("chỉ hiển thị trạng thái đọc và thao tác vòng đời hợp lệ cho %s", (state, expectedActions) => {
    const tree = renderHost(defaultProps({ ...contentView(), state, canManageLifecycle: true }));
    const actions = elements(tree, (element) => element.type === "input" && element.props.name === "payload")
      .map((input) => JSON.parse(input.props.value as string) as Record<string, unknown>)
      .flatMap((payload) => typeof payload.action === "string" ? [payload.action] : []);

    expect(actions).toEqual(expectedActions);
    expect(elements(tree, (element) => element.props["data-review-form"] === "QUESTION")).toHaveLength(0);
    expect(elements(tree, (element) => element.props["data-upload-form"] === true)).toHaveLength(0);
    expect(elements(tree, (element) => element.props["data-playback-answer"] === true)).toHaveLength(0);
    expect(elements(tree, (element) => element.props["data-read-only-review"] === true)).toHaveLength(1);
    expect(elements(tree, (element) => element.props["data-submitted-revision"] === true)).toHaveLength(1);
  });

  it("cho người duyệt IN_REVIEW thao tác quyết định nhưng không trao quyền vòng đời của người tạo", () => {
    const tree = renderHost(defaultProps({ ...contentView(), canManageLifecycle: false }));
    const payloads = elements(tree, (element) => element.type === "input" && element.props.name === "payload")
      .map((input) => JSON.parse(input.props.value as string) as Record<string, unknown>);

    expect(elements(tree, (element) => element.props["data-review-form"] === "QUESTION")).toHaveLength(1);
    expect(elements(tree, (element) => element.props["data-upload-form"] === true)).toHaveLength(1);
    expect(elements(tree, (element) => element.props["data-playback-answer"] === true).length).toBeGreaterThan(0);
    expect(payloads.some((payload) => "action" in payload || "role" in payload)).toBe(false);
  });

  it("không hiển thị điều khiển vòng đời cho quản trị viên không phải người tạo", () => {
    const tree = renderHost(defaultProps({
      kind: "SUMMARY_ONLY", sessionId: "session-1", state: "DRAFT", version: 9, canManageLifecycle: false,
    }));
    expect(elements(tree, (element) => element.type === "form")).toHaveLength(0);
    expect(visibleMarkup(defaultProps({
      kind: "SUMMARY_ONLY", sessionId: "session-1", state: "DRAFT", version: 9, canManageLifecycle: false,
    }))).toContain("Chỉ người tạo phiên");
  });

  it("chặn PASS đến khi checklist và upload đã được server xác minh", async () => {
    const requestUploadIntent = vi.fn(async () => ({
      uploadId: "verified-upload-1",
      pathname: "listening-review/session-1/server-issued.mp4",
      expiresAt: "2026-08-22T02:00:00.000Z",
      acceptedMimeType: "video/mp4" as const,
      maxBytes: 100 * 1024 * 1024,
    }));
    const verifyUpload = vi.fn(async () => true);
    const props = { ...defaultProps(), requestUploadIntent, verifyUpload };

    let tree = renderHost(props);
    (one(tree, (element) => element.props["data-result-value"] === "PASS").props.onChange as () => void)();
    tree = renderHost(props);
    for (const checkbox of elements(tree, (element) => typeof element.props["data-checklist-key"] === "string")) {
      (checkbox.props.onChange as (event: { target: { checked: boolean } }) => void)({ target: { checked: true } });
      tree = renderHost(props);
    }
    expect(one(tree, (element) => element.props["data-submit-review"] === true).props.disabled).toBe(true);

    const kind = one(tree, (element) => element.props["data-evidence-kind"] === true);
    (kind.props.onChange as (event: { target: { value: string } }) => void)({ target: { value: "SCREEN_RECORDING" } });
    tree = renderHost(props);
    const file = new File(["video"], "client-name-must-not-be-path.mp4", { type: "video/mp4" });
    (one(tree, (element) => element.props["data-evidence-file"] === true).props.onChange as (event: { target: { files: File[] } }) => void)({ target: { files: [file] } });
    tree = renderHost(props);
    blobMocks.upload.mockImplementation(async (_pathname, _file, options) => {
      options.onUploadProgress?.({ loaded: 10, total: 5, percentage: 240 });
      return { pathname: "listening-review/session-1/server-issued.mp4" };
    });
    const uploadForm = one(tree, (element) => element.props["data-upload-form"] === true);
    await (uploadForm.props.onSubmit as (event: { preventDefault: () => void }) => Promise<void>)({ preventDefault: vi.fn() });

    expect(requestUploadIntent).toHaveBeenCalledWith(expect.objectContaining({
      sessionId: "session-1",
      targetKind: "QUESTION",
      targetKey: QUESTION_IDS[0],
      evidenceKind: "SCREEN_RECORDING",
      declaredMimeType: "video/mp4",
    }));
    expect(blobMocks.upload).toHaveBeenCalledWith(
      "listening-review/session-1/server-issued.mp4",
      file,
      expect.objectContaining({ access: "private", multipart: true }),
    );
    expect(blobMocks.upload.mock.calls[0][0]).not.toBe(file.name);
    expect(verifyUpload).toHaveBeenCalledWith("session-1", "verified-upload-1");

    tree = renderHost(props);
    expect(one(tree, (element) => element.props["data-upload-progress"] === true).props.value).toBe(100);
    expect(one(tree, (element) => element.props["data-submit-review"] === true).props.disabled).toBe(false);
    const reviewForm = one(tree, (element) => element.props["data-review-form"] === "QUESTION");
    const payload = JSON.parse(one(reviewForm, (element) => element.props.name === "payload").props.value as string);
    expect(payload.verifiedUploadIds).toEqual(["verified-upload-1"]);
  });

  it("không đưa upload xác minh thất bại vào payload đủ điều kiện", async () => {
    const props = {
      ...defaultProps(),
      requestUploadIntent: vi.fn(async () => ({
        uploadId: "rejected-upload",
        pathname: "listening-review/session-1/server-issued.png",
        expiresAt: "2026-08-22T02:00:00.000Z",
        acceptedMimeType: "image/png" as const,
        maxBytes: 10 * 1024 * 1024,
      })),
      verifyUpload: vi.fn(async () => false),
    };
    let tree = renderHost(props);
    const file = new File(["png"], "hostile<script>.png", { type: "image/png" });
    (one(tree, (element) => element.props["data-evidence-file"] === true).props.onChange as (event: { target: { files: File[] } }) => void)({ target: { files: [file] } });
    tree = renderHost(props);
    await (one(tree, (element) => element.props["data-upload-form"] === true).props.onSubmit as (event: { preventDefault: () => void }) => Promise<void>)({ preventDefault: vi.fn() });
    tree = renderHost(props);
    const reviewForm = one(tree, (element) => element.props["data-review-form"] === "QUESTION");
    expect(JSON.parse(one(reviewForm, (element) => element.props.name === "payload").props.value as string).verifiedUploadIds).toEqual([]);
    expect(visibleMarkup(props)).toContain("hostile&lt;script&gt;.png");
  });

  it("loại bỏ điều khiển trả lời sau lỗi phát và giữ lịch sử đã nộp bất biến", () => {
    const props = defaultProps();
    let tree = renderHost(props);
    expect(elements(tree, (element) => element.props["data-playback-answer"] === true).length).toBeGreaterThan(0);
    const audio = one(tree, (element) => element.type === "audio");
    (audio.props.onError as () => void)();
    tree = renderHost(props);
    expect(elements(tree, (element) => element.props["data-playback-answer"] === true)).toHaveLength(0);
    expect(elements(tree, (element) => element.props["data-submitted-revision"] === true)).toHaveLength(1);
    const history = one(tree, (element) => element.props["data-submitted-revision"] === true);
    expect(elements(history, (element) => element.props["data-submitted-evidence"] === true)).toHaveLength(1);
    const historyHtml = renderToStaticMarkup(history);
    expect(historyHtml).toContain("Ngôn ngữ chính xác và tự nhiên");
    expect(historyHtml).toContain("Đã xác nhận");
    expect(historyHtml).toContain("&lt;img src=x onerror=alert(&#x27;submitted-note&#x27;)&gt;");
    expect(historyHtml).toContain("upload-exact-1");
    expect(historyHtml).toContain("evidence-&lt;script&gt;.png");
    expect(elements(history, (element) => ["input", "select", "textarea", "button"].includes(String(element.type)))).toHaveLength(0);
    expect(historyHtml).not.toContain("objectPathname");
    expect(visibleMarkup(props)).toContain("Bằng chứng đã khóa");
  });

  it("không cho sửa nhãn thiết bị vật lý của check đã nộp", () => {
    const tree = renderHost(defaultProps(deliveryView()));
    const history = one(tree, (element) => element.props["data-submitted-revision"] === true);
    expect(elements(history, (element) => element.type === "select" || element.type === "input")).toHaveLength(0);
    const html = renderToStaticMarkup(history);
    expect(html).toContain("Thiết bị vật lý");
    expect(html).toContain("Chỉ phát sau thao tác của người dùng");
    expect(html).toContain("Dấu vết phân phối đã khóa");
    expect(html).toContain("delivery-upload-1");
  });

  it("chỉ hiển thị bằng chứng đã khóa của đúng target đang chọn", () => {
    const props = defaultProps();
    let tree = renderHost(props);
    expect(elements(tree, (element) => element.props["data-submitted-evidence"] === true).length).toBeGreaterThan(0);

    (one(tree, (element) => element.props["data-question-key"] === QUESTION_IDS[1]).props.onClick as () => void)();
    tree = renderHost(props);

    expect(elements(tree, (element) => element.props["data-submitted-evidence"] === true)).toHaveLength(0);
    expect(renderToStaticMarkup(tree)).not.toContain("upload-exact-1");
  });

  it("giữ đồ thị import component một chiều, không có vòng tròn", () => {
    const root = path.join(process.cwd(), "src", "components", "admin", "listening-review");
    const names = ["ListeningReviewDesk", "ReviewNavigator", "ContentReviewPanel", "DeliveryReviewPanel", "EvidencePanel"];
    const graph = new Map<string, string[]>();
    for (const name of names) {
      const source = fs.readFileSync(path.join(root, `${name}.tsx`), "utf8");
      graph.set(name, names.filter((candidate) => source.includes(`listening-review/${candidate}`)));
    }
    const visit = (name: string, pathNames: readonly string[]): void => {
      expect(pathNames).not.toContain(name);
      for (const next of graph.get(name) ?? []) visit(next, [...pathNames, name]);
    };
    for (const name of names) visit(name, []);
  });
});
