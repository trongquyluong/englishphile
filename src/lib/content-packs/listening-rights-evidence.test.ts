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
        id: "test:record-01",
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
          artifactPath: "content-packs/phase2-listening-pilot-001/evidence/transcripts/example-v1.transcript.txt",
          sha256: "b".repeat(64),
          listenCheck: "VERIFIED_FULL_AUDIO",
          discrepancies: [],
        },
      },
    ],
  };
}

describe("parseListeningRightsEvidence", () => {
  it("accepts the complete Task 3 compatibility registry with its exact namespaced IDs", () => {
    const evidence = {
      version: 1,
      records: [
        {
          id: "phase2-listening-pilot-001:voa-asset-01",
          sourcePageUrl: "https://learningenglish.voanews.com/a/how-do-i-continue-a-conversation-in-english/5240355.html",
          sourceAudioUrl: "https://voa-audio.voanews.eu/vle/2020/01/10/40adeb50-c35d-4eeb-b3c7-cf994ff904e3_hq.mp3?download=1",
          reusePolicyUrl: POLICY_URL,
          termsUrl: TERMS_URL,
          checkedAt: "2026-08-09",
          creditText: "Jill Robbins and Ashley Thompson",
          thirdPartyAssessment: { status: "CLEAR", notes: "Official VOA attribution reviewed; the source is attributed to its named Learning English contributors." },
          media: { repositoryPath: "public/media/listening/phase2-listening-pilot-001/continue-a-conversation-v1.mp3", mimeType: "audio/mpeg", byteLength: 2_906_532, durationMs: 181_629, sha256: "2f358c36f0f11c8ab362af3a704ed28ba250a090c499b580e78f419edbfaba09" },
          transcript: { source: "OFFICIAL_VOA", normalization: "CRLF_TO_LF_TRIM_LINE_ENDS_COLLAPSE_BLANK_LINES_FINAL_LF", artifactPath: "content-packs/phase2-listening-pilot-001/evidence/transcripts/continue-a-conversation-v1.transcript.txt", sha256: "71468f5ef772110455d3210dbbd66ad1fad49d9572ac50c5ad5f39024bbd013d", listenCheck: "VERIFIED_FULL_AUDIO", discrepancies: [] },
        },
        {
          id: "phase2-listening-pilot-001:voa-asset-02",
          sourcePageUrl: "https://learningenglish.voanews.com/a/science-museum-los-angeles/666856.html",
          sourceAudioUrl: "https://av.voanews.com/Videoroot/Archive/media/VOA_LearningEnglish/85/107/se-ed-outdoor-laboratory-17may12.Mp3?download=1",
          reusePolicyUrl: POLICY_URL,
          termsUrl: TERMS_URL,
          checkedAt: "2026-08-09",
          creditText: "Mike O'Sullivan, Jerilyn Watson, and Bob Doughty",
          thirdPartyAssessment: { status: "CLEAR", notes: "Official VOA attribution reviewed; the source is attributed to its named Learning English contributors." },
          media: { repositoryPath: "public/media/listening/phase2-listening-pilot-001/living-science-exhibit-v1.mp3", mimeType: "audio/mpeg", byteLength: 950_648, durationMs: 236_513, sha256: "6f8db4e76e44de31f4f899ed78332abf37cf9c3cd12f9bd802f42865837ffa3c" },
          transcript: { source: "OFFICIAL_VOA", normalization: "CRLF_TO_LF_TRIM_LINE_ENDS_COLLAPSE_BLANK_LINES_FINAL_LF", artifactPath: "content-packs/phase2-listening-pilot-001/evidence/transcripts/living-science-exhibit-v1.transcript.txt", sha256: "12dc1da1223bf17fb5ca8d9e5be7940f263bc8c5a27cbc56330e4d1f4614e061", listenCheck: "VERIFIED_FULL_AUDIO", discrepancies: [] },
        },
      ],
    };

    expect(parseListeningRightsEvidence(evidence)).toEqual(evidence);
  });

  it("accepts only one lowercase kebab namespace and member within the existing maximum length", () => {
    for (const id of ["a:b", `${"a".repeat(249)}:${"b".repeat(250)}`]) {
      const input = validEvidence();
      input.records[0].id = id;
      expect(parseListeningRightsEvidence(input).records[0].id).toBe(id);
    }

    for (const id of ["record-only", "a:b:c", ":member", "namespace:", "-a:b", "a-:b", "a:-b", "a:b-", "a--b:c", "a:b--c", "A:b", "a:B", `${"a".repeat(250)}:${"b".repeat(250)}`]) {
      const input = validEvidence();
      input.records[0].id = id;
      expect(() => parseListeningRightsEvidence(input)).toThrow(Error);
    }
  });

  it("accepts the exact versioned registry and preserves record order", () => {
    const source = validEvidence();
    source.records.push({
      ...structuredClone(source.records[0]),
      id: "test:record-02",
      media: { ...source.records[0].media, repositoryPath: "public/media/listening/phase2-listening-pilot-001/example-2-v1.mp3" },
      transcript: { ...source.records[0].transcript, artifactPath: "content-packs/phase2-listening-pilot-001/evidence/transcripts/example-2-v1.transcript.txt" },
    });
    expect(parseListeningRightsEvidence(source)).toEqual(source);
  });

  it("rejects duplicate IDs and repository paths", () => {
    const duplicateId = validEvidence();
    duplicateId.records.push(structuredClone(duplicateId.records[0]));
    expect(() => parseListeningRightsEvidence(duplicateId)).toThrow(/không hợp lệ/i);

    const duplicatePath = validEvidence();
    duplicatePath.records.push({ ...structuredClone(duplicatePath.records[0]), id: "test:record-02" });
    expect(() => parseListeningRightsEvidence(duplicatePath)).toThrow(/không hợp lệ/i);
  });

  it("rejects duplicate transcript artifact paths", () => {
    const input = validEvidence();
    input.records.push({
      ...structuredClone(input.records[0]),
      id: "test:record-02",
      media: {
        ...input.records[0].media,
        repositoryPath: "public/media/listening/phase2-listening-pilot-001/example-2-v1.mp3",
      },
    });

    expect(() => parseListeningRightsEvidence(input)).toThrow(Error);
  });

  it("requires a dedicated versioned transcript artifact path", () => {
    for (const artifactPath of [
      "evidence/transcripts/example-v1.transcript.txt",
      "content-packs/phase2-listening-pilot-001/example-v1.transcript.txt",
      "content-packs/phase2-listening-pilot-001/evidence/transcripts/../example-v1.transcript.txt",
      "content-packs/phase2-listening-pilot-001/evidence/transcripts/example.txt",
      "content-packs/phase2-listening-pilot-001/evidence/transcripts/example-v0.transcript.txt",
    ]) {
      const input = validEvidence();
      input.records[0].transcript.artifactPath = artifactPath;
      expect(() => parseListeningRightsEvidence(input)).toThrow(Error);
    }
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

  it("binds each stable pilot evidence ID to its approved source page and audio URL", () => {
    const input = validEvidence();
    input.records[0].id = "phase2-listening-pilot-001:voa-asset-01";
    input.records[0].sourcePageUrl = "https://learningenglish.voanews.com/a/how-do-i-continue-a-conversation-in-english/5240355.html";
    input.records[0].sourceAudioUrl = "https://voa-audio.voanews.eu/vle/2020/01/10/40adeb50-c35d-4eeb-b3c7-cf994ff904e3_hq.mp3?download=1";
    expect(() => parseListeningRightsEvidence(input)).not.toThrow();

    input.records[0].sourceAudioUrl = "https://voa-audio.voanews.eu/other-valid-looking.mp3";
    expect(() => parseListeningRightsEvidence(input)).toThrow(/không hợp lệ/i);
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
