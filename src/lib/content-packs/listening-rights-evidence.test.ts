import { describe, expect, it } from "vitest";

import { parseListeningRightsEvidence } from "./listening-rights-evidence";

const POLICY_URL = "https://learningenglish.voanews.com/p/6861.html";
const TERMS_URL = "https://learningenglish.voanews.com/p/6021.html";

type MutableRecord = {
  sourcePageUrl: string;
  sourceAudioUrl: string;
  reusePolicyUrl: string;
  termsUrl: string;
  checkedAt: string;
  media: Record<string, unknown>;
  thirdPartyAssessment: Record<string, unknown>;
  transcript: Record<string, unknown>;
};

function validEvidence() {
  return {
    version: 1,
    records: [
      {
        id: "voa-learning-english-001",
        sourcePageUrl: "https://learningenglish.voanews.com/example",
        sourceAudioUrl: "https://learningenglish.voanews.com/audio/example.mp3",
        reusePolicyUrl: POLICY_URL,
        termsUrl: TERMS_URL,
        checkedAt: "2026-08-09",
        creditText: "VOA Learning English",
        thirdPartyAssessment: { status: "CLEAR", notes: "No third-party material identified." },
        media: {
          repositoryPath: "public/media/listening/phase2-listening-pilot-001/example-v1.mp3",
          mimeType: "audio/mpeg",
          byteLength: 12_345,
          durationMs: 92_000,
          sha256: "a".repeat(64),
        },
        transcript: {
          source: "OFFICIAL_VOA",
          normalization: "CRLF_TO_LF_TRIM_LINE_ENDS_COLLAPSE_BLANK_LINES_FINAL_LF",
          sha256: "b".repeat(64),
          listenCheck: "VERIFIED_FULL_AUDIO",
          discrepancies: [],
        },
      },
    ],
  };
}

describe("parseListeningRightsEvidence", () => {
  it("accepts the exact versioned registry and preserves record order", () => {
    const source = validEvidence();
    source.records.push({ ...structuredClone(source.records[0]), id: "voa-learning-english-002", media: { ...source.records[0].media, repositoryPath: "public/media/listening/phase2-listening-pilot-001/example-2-v1.mp3" } });
    expect(parseListeningRightsEvidence(source)).toEqual(source);
  });

  it("rejects duplicate IDs and repository paths", () => {
    const duplicateId = validEvidence();
    duplicateId.records.push(structuredClone(duplicateId.records[0]));
    expect(() => parseListeningRightsEvidence(duplicateId)).toThrow(/không hợp lệ/i);

    const duplicatePath = validEvidence();
    duplicatePath.records.push({ ...structuredClone(duplicatePath.records[0]), id: "voa-learning-english-002" });
    expect(() => parseListeningRightsEvidence(duplicatePath)).toThrow(/không hợp lệ/i);
  });

  it("accepts only the exact PR20 calendar date format for checkedAt", () => {
    expect(parseListeningRightsEvidence(validEvidence()).records[0].checkedAt).toBe("2026-08-09");

    for (const checkedAt of [
      "2026-08-09T00:00:00.000Z",
      "2026-02-29",
      "2026-8-09",
      "2026-08-9",
      " 2026-08-09",
      "2026-08-09 ",
    ]) {
      const input = validEvidence();
      input.records[0].checkedAt = checkedAt;
      expect(() => parseListeningRightsEvidence(input)).toThrow(Error);
    }
  });

  it("accepts valid zero-padded calendar dates in low years", () => {
    const input = validEvidence();
    input.records[0].checkedAt = "0001-01-01";

    expect(parseListeningRightsEvidence(input).records[0].checkedAt).toBe("0001-01-01");
  });

  it("rejects non-HTTPS sources, wrong fixed URLs, invalid dates and hashes", () => {
    for (const mutate of [
      (record: MutableRecord) => { record.sourcePageUrl = "http://example.test/page"; },
      (record: MutableRecord) => { record.sourceAudioUrl = "http://example.test/audio.mp3"; },
      (record: MutableRecord) => { record.reusePolicyUrl = "https://example.test/policy"; },
      (record: MutableRecord) => { record.termsUrl = "https://example.test/terms"; },
      (record: MutableRecord) => { record.checkedAt = "not-a-date"; },
      (record: MutableRecord) => { record.media.sha256 = "bad"; },
      (record: MutableRecord) => { record.transcript.sha256 = "B".repeat(64); },
    ]) {
      const input = validEvidence();
      mutate(input.records[0] as unknown as MutableRecord);
      expect(() => parseListeningRightsEvidence(input)).toThrow(/không hợp lệ/i);
    }
  });

  it("rejects unsupported media and out-of-contract bounds", () => {
    for (const mutate of [
      (record: MutableRecord) => { record.media.mimeType = "audio/wav"; },
      (record: MutableRecord) => { record.media.byteLength = 0; },
      (record: MutableRecord) => { record.media.byteLength = 15_728_641; },
      (record: MutableRecord) => { record.media.durationMs = 4_999; },
      (record: MutableRecord) => { record.media.durationMs = 900_001; },
    ]) {
      const input = validEvidence();
      mutate(input.records[0] as unknown as MutableRecord);
      expect(() => parseListeningRightsEvidence(input)).toThrow(/không hợp lệ/i);
    }
  });

  it("requires a clear assessment with substantive notes and rejects ambiguous third parties", () => {
    for (const mutate of [
      (record: MutableRecord) => { record.thirdPartyAssessment.notes = " "; },
      (record: MutableRecord) => { record.thirdPartyAssessment.status = "PENDING"; },
      (record: MutableRecord) => { record.thirdPartyAssessment.notes = "May include AP material."; },
      (record: MutableRecord) => { record.thirdPartyAssessment.notes = "Reuters use is unclear."; },
      (record: MutableRecord) => { record.thirdPartyAssessment.notes = "AFP attribution is ambiguous."; },
    ]) {
      const input = validEvidence();
      mutate(input.records[0] as unknown as MutableRecord);
      expect(() => parseListeningRightsEvidence(input)).toThrow(/không hợp lệ/i);
    }
  });

  it("rejects unknown, inherited, and throwing accessor fields without disclosing sentinels", () => {
    const unknown = validEvidence();
    (unknown.records[0] as Record<string, unknown>).unexpected = true;
    expect(() => parseListeningRightsEvidence(unknown)).toThrow(/không hợp lệ/i);

    const unknownRegistry = validEvidence() as Record<string, unknown>;
    unknownRegistry.unexpected = true;
    expect(() => parseListeningRightsEvidence(unknownRegistry)).toThrow(/không hợp lệ/i);

    const nestedUnknown = validEvidence();
    (nestedUnknown.records[0].media as Record<string, unknown>).unexpected = true;
    expect(() => parseListeningRightsEvidence(nestedUnknown)).toThrow(/không hợp lệ/i);

    let getterCalls = 0;
    const inherited = Object.create({ id: "inherited" }) as Record<string, unknown>;
    Object.assign(inherited, validEvidence().records[0]);
    delete inherited.id;
    expect(() => parseListeningRightsEvidence({ version: 1, records: [inherited] })).toThrow(/không hợp lệ/i);

    const hostile = Object.create(null) as Record<string, unknown>;
    Object.assign(hostile, validEvidence().records[0]);
    const sentinel = "SENTINEL_RAW_VALUE_MUST_NOT_LEAK";
    Object.defineProperty(hostile, "sourcePageUrl", { enumerable: true, get() { getterCalls += 1; throw new Error(sentinel); } });
    expect(() => parseListeningRightsEvidence({ version: 1, records: [hostile] })).toThrow("Dữ liệu bằng chứng quyền Listening không hợp lệ.");
    try {
      parseListeningRightsEvidence({ version: 1, records: [hostile] });
    } catch (error) {
      expect(String(error)).not.toContain(sentinel);
    }
    expect(getterCalls).toBe(0);

    const accessorArray = validEvidence().records as unknown[];
    Object.defineProperty(accessorArray, "0", { get() { getterCalls += 1; return validEvidence().records[0]; } });
    expect(() => parseListeningRightsEvidence({ version: 1, records: accessorArray })).toThrow(/không hợp lệ/i);
    expect(getterCalls).toBe(0);
  });

  it("returns a detached immutable-safe copy without mutating the caller", () => {
    const input = validEvidence();
    const parsed = parseListeningRightsEvidence(input);
    parsed.records[0].media.byteLength = 99;
    parsed.records[0].transcript.discrepancies.push("reviewed");
    expect(input.records[0].media.byteLength).toBe(12_345);
    expect(input.records[0].transcript.discrepancies).toEqual([]);
  });
});
