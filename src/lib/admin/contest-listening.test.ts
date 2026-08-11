import { describe, expect, it } from "vitest";
import {
  getContestListeningFormValues,
  parseContestListeningMetadataFormData,
} from "@/lib/admin/contest-listening";

function completeForm() {
  const form = new FormData();
  form.set("assetRef", " /media/listening/pilot-001/dialogue-01-v1.mp3 ");
  form.set("availability", "AVAILABLE");
  form.set("mimeType", "audio/mpeg");
  form.set("byteLength", "2457600");
  form.set("durationMs", "92000");
  form.set("transcriptText", " Speaker A: Hello.\r\nSpeaker B: Hi. ");
  form.set("transcriptLanguageTag", "en");
  form.set("transcriptPolicy", "AFTER_SUBMISSION");
  form.set("attributionText", " Produced by Englishphile. ");
  form.set("rightsClassification", "OWNED");
  form.set("evidenceRef", "rights:listening/pilot-001/dialogue-01/v1");
  form.set("partLabel", " Part 1 ");
  form.set("unavailableBehavior", "BLOCK_PROBLEM");
  return form;
}

describe("standalone contest Listening metadata form boundary", () => {
  it("builds a complete canonical descriptor with bounded numeric coercion", () => {
    expect(parseContestListeningMetadataFormData(completeForm())).toEqual({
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
          text: "Speaker A: Hello.\nSpeaker B: Hi.",
          languageTag: "en",
          availabilityPolicy: "AFTER_SUBMISSION",
        },
        attribution: { displayText: "Produced by Englishphile." },
        rights: {
          classification: "OWNED",
          evidenceRef: "rights:listening/pilot-001/dialogue-01/v1",
        },
        unavailableBehavior: "BLOCK_PROBLEM",
      },
    });
  });

  it("keeps an incomplete canonical object for later DRAFT repair and removes blank fields", () => {
    const form = new FormData();
    form.set("assetRef", " /media/listening/pilot-001/dialogue-01-v1.mp3 ");
    form.set("transcriptText", "   ");
    form.set("byteLength", "");
    form.set("partLabel", "\t");

    expect(parseContestListeningMetadataFormData(form)).toEqual({
      listening: {
        version: 1,
        audio: { assetRef: "/media/listening/pilot-001/dialogue-01-v1.mp3" },
      },
    });
  });

  it.each([
    ["byteLength", "0"],
    ["byteLength", "15728641"],
    ["byteLength", "1.5"],
    ["durationMs", "4999"],
    ["durationMs", "900001"],
    ["durationMs", "Infinity"],
  ])("drops out-of-contract numeric input %s=%s instead of storing or clamping it", (field, value) => {
    const form = new FormData();
    form.set(field, value);
    expect(JSON.stringify(parseContestListeningMetadataFormData(form))).not.toContain(value);
  });

  it("never copies legacy repair hints into canonical metadata", () => {
    const form = new FormData();
    form.set("audioUrl", "/media/listening/legacy-should-not-copy-v1.mp3");
    form.set("transcript", "LEGACY_TRANSCRIPT_SENTINEL");

    const result = parseContestListeningMetadataFormData(form);
    expect(result).toEqual({ listening: { version: 1 } });
    expect(JSON.stringify(result)).not.toMatch(/legacy-should-not-copy|LEGACY_TRANSCRIPT_SENTINEL/);
  });

  it("projects only bounded own data fields without invoking inherited or accessor values", () => {
    let getterCalls = 0;
    const inherited = {
      transcript: { text: "INHERITED_TRANSCRIPT_SENTINEL" },
      rights: { evidenceRef: "INHERITED_EVIDENCE_SENTINEL" },
    };
    const listening = Object.create(inherited) as Record<string, unknown>;
    Object.defineProperty(listening, "audio", {
      enumerable: true,
      get() {
        getterCalls += 1;
        return { assetRef: "ACCESSOR_ASSET_SENTINEL" };
      },
    });
    listening.version = 1;
    listening.partLabel = "Part 1";
    listening.unknown = "RAW_METADATA_SENTINEL";
    const metadata = { listening, topSecret: "RAW_TOP_LEVEL_SENTINEL" };

    expect(getContestListeningFormValues(metadata)).toEqual({
      assetRef: "",
      availability: "",
      mimeType: "",
      byteLength: "",
      durationMs: "",
      transcriptText: "",
      transcriptLanguageTag: "",
      transcriptPolicy: "",
      attributionText: "",
      rightsClassification: "",
      evidenceRef: "",
      partLabel: "Part 1",
      unavailableBehavior: "",
    });
    expect(getterCalls).toBe(0);
    expect(JSON.stringify(getContestListeningFormValues(metadata))).not.toMatch(
      /RAW_|INHERITED_|ACCESSOR_/,
    );
  });

  it("does not mutate caller-owned metadata while projecting form values", () => {
    const metadata = parseContestListeningMetadataFormData(completeForm()) as Record<string, unknown>;
    const before = structuredClone(metadata);

    const values = getContestListeningFormValues(metadata);

    expect(metadata).toEqual(before);
    expect(values).toMatchObject({ byteLength: "2457600", durationMs: "92000" });
    values.assetRef = "changed by caller";
    expect(metadata).toEqual(before);
  });
});
