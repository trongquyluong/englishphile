import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={typeof href === "string" ? href : "#"} {...props}>{children}</a>
  ),
}));
vi.mock("@/app/admin/contests-builder/actions", () => ({
  createSectionWithQuestionsAction: vi.fn(),
  updateSectionAction: vi.fn(),
  deleteSectionAction: vi.fn(),
  createQuestionAction: vi.fn(),
  updateQuestionAction: vi.fn(),
  deleteQuestionAction: vi.fn(),
  updateContestMetaAction: vi.fn(),
  publishContestAction: vi.fn(),
  archiveContestAction: vi.fn(),
}));

import { ContestListeningMetadataFields } from "@/app/admin/contests-builder/[id]/edit/ContestBuilderEdit";

describe("standalone contest Listening repair fields", () => {
  it("renders canonical allowlisted values and labels legacy fields as non-publication evidence", () => {
    const html = renderToStaticMarkup(
      <ContestListeningMetadataFields
        metadata={{
          listening: {
            version: 1,
            partLabel: "Part 1",
            audio: {
              assetRef: "/media/listening/pilot-001/dialogue-01-v1.mp3",
              availability: "AVAILABLE",
              mimeType: "audio/mpeg",
              byteLength: 2457600,
              durationMs: 92000,
            },
            transcript: {
              text: "Canonical transcript",
              languageTag: "en",
              availabilityPolicy: "AFTER_SUBMISSION",
            },
            attribution: { displayText: "Produced by Englishphile." },
            rights: {
              classification: "OWNED",
              evidenceRef: "rights:listening/pilot-001/dialogue-01/v1",
            },
            unavailableBehavior: "BLOCK_PROBLEM",
            rawSecret: "RAW_METADATA_SENTINEL",
          },
          topSecret: "RAW_TOP_LEVEL_SENTINEL",
        }}
        legacyAudioUrl="/legacy/audio.mp3"
        legacyTranscript="LEGACY_TRANSCRIPT_SENTINEL"
      />,
    );

    expect(html).toContain('name="assetRef"');
    expect(html).toContain('/media/listening/pilot-001/dialogue-01-v1.mp3');
    expect(html).toContain('name="transcriptText"');
    expect(html).toContain("Canonical transcript");
    expect(html).toContain('name="audioUrl"');
    expect(html).toContain('name="transcript"');
    expect(html).toContain("Dữ liệu cũ để sửa; không phải bằng chứng xuất bản");
    expect(html).not.toMatch(/RAW_METADATA_SENTINEL|RAW_TOP_LEVEL_SENTINEL/);
  });
});
