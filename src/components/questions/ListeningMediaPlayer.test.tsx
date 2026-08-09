import {
  Children,
  createElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ListeningMediaPlayer } from "@/components/questions/ListeningMediaPlayer";
import type { ListeningPresentationDTO } from "@/lib/questions/listening-contract";

const hookState = vi.hoisted(() => ({
  failedSource: null as string | null,
  nextId: 0,
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useId: () => `listening-test-${hookState.nextId++}`,
    useState: () => [
      hookState.failedSource,
      (source: string | null) => {
        hookState.failedSource = source;
      },
    ],
  };
});

const SOURCE = "/media/listening/synthetic/dialogue-v1.mp3";
const UNAVAILABLE_NOTICE =
  "Nội dung nghe chưa sẵn sàng. Bạn chưa thể trả lời câu hỏi này.";

function readyPresentation(
  overrides: Partial<Extract<ListeningPresentationDTO, { state: "READY" }>> = {},
): ListeningPresentationDTO {
  return {
    state: "READY",
    src: SOURCE,
    mimeType: "audio/mpeg",
    durationMs: 92_000,
    partLabel: "Phần 1",
    attributionText: "Âm thanh thử nghiệm của Englishphile.",
    transcriptPolicy: "AFTER_SUBMISSION",
    transcript: null,
    ...overrides,
  };
}

function elements(
  node: ReactNode,
  predicate: (element: ReactElement<Record<string, unknown>>) => boolean,
): Array<ReactElement<Record<string, unknown>>> {
  if (!isValidElement<Record<string, unknown>>(node)) return [];
  const current = predicate(node) ? [node] : [];
  return [
    ...current,
    ...Children.toArray(node.props.children as ReactNode).flatMap((child) =>
      elements(child, predicate),
    ),
  ];
}

beforeEach(() => {
  hookState.failedSource = null;
  hookState.nextId = 0;
});

describe("ListeningMediaPlayer", () => {
  it("renders one labelled native player with metadata preload and linked Vietnamese guidance", () => {
    const html = renderToStaticMarkup(
      <ListeningMediaPlayer presentation={readyPresentation()}>
        <button type="button">Trả lời</button>
      </ListeningMediaPlayer>,
    );

    expect(html).toContain("<audio");
    expect(html).toContain("controls");
    expect(html).toContain('preload="metadata"');
    expect(html).toContain('aria-label="Trình phát âm thanh bài nghe"');
    expect(html).toMatch(/aria-describedby="([^"]+)"/);
    const descriptionId = html.match(/aria-describedby="([^"]+)"/)?.[1];
    expect(html).toContain(`id="${descriptionId}"`);
    expect(html).toContain("Không tự động phát.");
    expect(html).toContain(`<source src="${SOURCE}" type="audio/mpeg"`);
    expect(html).not.toContain("autoplay");
    expect(html).toContain("Phần 1");
    expect(html).toContain("Nguồn âm thanh: Âm thanh thử nghiệm của Englishphile.");
    expect(html).toContain("Trả lời");
  });

  it("fails closed with a fixed polite status and omits children for unavailable input", () => {
    const html = renderToStaticMarkup(
      <ListeningMediaPlayer
        presentation={{
          state: "UNAVAILABLE",
          messageCode: "LISTENING_MEDIA_UNAVAILABLE",
        }}
      >
        <input aria-label="Câu trả lời không được hiển thị" />
      </ListeningMediaPlayer>,
    );

    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    const headingId = html.match(/aria-labelledby="([^"]+)"/)?.[1];
    expect(headingId).toBeTruthy();
    expect(html).toContain(`id="${headingId}"`);
    expect(html).toContain("Bài nghe");
    expect(html).toContain(UNAVAILABLE_NOTICE);
    expect(html).not.toContain("<audio");
    expect(html).not.toContain("<input");
  });

  it("fails closed for a forged ready presentation instead of leaking transcript data", () => {
    const presentation = {
      ...readyPresentation(),
      transcript: { text: "TRANSCRIPT_MUST_STAY_PRIVATE" },
    } as unknown as ListeningPresentationDTO;
    const html = renderToStaticMarkup(
      <ListeningMediaPlayer presentation={presentation}>
        <button type="button">Trả lời</button>
      </ListeningMediaPlayer>,
    );

    expect(html).toContain(UNAVAILABLE_NOTICE);
    expect(html).not.toContain("TRANSCRIPT_MUST_STAY_PRIVATE");
    expect(html).not.toContain("<button");
  });

  it("uses unique description IDs across player instances", () => {
    const html = renderToStaticMarkup(
      <div>
        <ListeningMediaPlayer presentation={readyPresentation()} />
        <ListeningMediaPlayer presentation={readyPresentation()} />
      </div>,
    );
    const describedBy = [...html.matchAll(/aria-describedby="([^"]+)"/g)].map(
      (match) => match[1],
    );

    expect(describedBy).toHaveLength(2);
    expect(new Set(describedBy).size).toBe(2);
    for (const id of describedBy) expect(html).toContain(`id="${id}"`);
  });

  it("marks playback unavailable to interaction while disabled without removing native controls", () => {
    const html = renderToStaticMarkup(
      <ListeningMediaPlayer presentation={readyPresentation()} disabled>
        <input value="B" disabled readOnly />
      </ListeningMediaPlayer>,
    );

    expect(html).toContain("<audio");
    expect(html).toContain("controls");
    expect(html).toContain('aria-disabled="true"');
    expect(html).toContain('tabindex="-1"');
    expect(html).toContain('value="B"');
    expect(html).toContain("disabled");
  });

  it("removes the failed player and its child answer controls after a runtime source error", () => {
    const renderTree = () =>
      ListeningMediaPlayer({
        presentation: readyPresentation(),
        children: createElement("input", { "aria-label": "Câu trả lời" }),
      });
    const initialTree = renderTree();
    const audio = elements(initialTree, (element) => element.type === "audio")[0];

    expect(audio).toBeDefined();
    expect(elements(initialTree, (element) => element.type === "input")).toHaveLength(1);
    (audio.props.onError as () => void)();

    const failedTree = renderTree();
    const failedHtml = renderToStaticMarkup(failedTree);
    expect(failedHtml).toContain(UNAVAILABLE_NOTICE);
    expect(elements(failedTree, (element) => element.type === "audio")).toHaveLength(0);
    expect(elements(failedTree, (element) => element.type === "input")).toHaveLength(0);
  });
});
