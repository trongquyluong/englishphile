import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseFile } from "music-metadata";
import { afterEach, describe, expect, it } from "vitest";

import { normalizeOfficialTranscript, verifyListeningMedia } from "./verify-listening-media";

const roots: string[] = [];
const RELATIVE_MEDIA_PATH = "public/media/listening/phase2-listening-pilot-001/example-v1.mp3";
const POLICY_URL = "https://learningenglish.voanews.com/p/6861.html";
const TERMS_URL = "https://learningenglish.voanews.com/p/6021.html";

function syntheticMp3() {
  const frame = Buffer.alloc(417);
  frame.set([0xff, 0xfb, 0x90, 0x64]);
  return Buffer.concat(Array.from({ length: 220 }, () => frame));
}

function syntheticMpegLayerTwo() {
  const frame = Buffer.alloc(417);
  frame.set([0xff, 0xfd, 0x80, 0x64]);
  return Buffer.concat(Array.from({ length: 220 }, () => frame));
}

async function fixture() {
  const root = await mkdtemp(path.join(tmpdir(), "englishphile-listening-"));
  roots.push(root);
  const mediaPath = path.join(root, RELATIVE_MEDIA_PATH);
  await mkdir(path.dirname(mediaPath), { recursive: true });
  const mp3 = syntheticMp3();
  await writeFile(mediaPath, mp3);
  const durationMs = Math.round((await parseFile(mediaPath, { duration: true })).format.duration! * 1_000);
  const transcript = "First line.\n\nSecond line!\n";
  const hash = (content: string | Buffer) => createHash("sha256").update(content).digest("hex");
  const record = {
    id: "phase2-listening-pilot-001:voa-asset-01",
    sourcePageUrl: "https://learningenglish.voanews.com/a/how-do-i-continue-a-conversation-in-english/5240355.html",
    sourceAudioUrl: "https://voa-audio.voanews.eu/vle/2020/01/10/40adeb50-c35d-4eeb-b3c7-cf994ff904e3_hq.mp3?download=1",
    reusePolicyUrl: POLICY_URL,
    termsUrl: TERMS_URL,
    checkedAt: "2026-08-09",
    creditText: "VOA Learning English",
    thirdPartyAssessment: { status: "CLEAR", notes: "No third-party material identified." },
    media: { repositoryPath: RELATIVE_MEDIA_PATH, mimeType: "audio/mpeg", byteLength: mp3.length, durationMs, sha256: hash(mp3) },
    transcript: { source: "OFFICIAL_VOA", normalization: "CRLF_TO_LF_TRIM_LINE_ENDS_COLLAPSE_BLANK_LINES_FINAL_LF", artifactPath: "content-packs/phase2-listening-pilot-001/evidence/transcripts/example-v1.transcript.txt", sha256: hash(transcript), listenCheck: "VERIFIED_FULL_AUDIO", discrepancies: [] },
  };
  const question = {
    type: "LISTENING_MCQ",
    metadata: {
      listening: {
        version: 1,
        partLabel: "Bài nghe thử",
        audio: {
          assetRef: "/media/listening/phase2-listening-pilot-001/example-v1.mp3",
          availability: "AVAILABLE",
          mimeType: "audio/mpeg",
          byteLength: mp3.length,
          durationMs,
        },
        transcript: {
          text: transcript,
          languageTag: "en",
          availabilityPolicy: "AFTER_SUBMISSION",
        },
        attribution: { displayText: record.creditText },
        rights: { classification: "PUBLIC_DOMAIN", evidenceRef: record.id },
        unavailableBehavior: "BLOCK_PROBLEM",
      },
    },
  };
  const packRoot = path.join(root, "content-packs", "phase2-listening-pilot-001");
  await mkdir(packRoot, { recursive: true });
  await mkdir(path.join(packRoot, "evidence", "transcripts"), { recursive: true });
  await writeFile(path.join(root, record.transcript.artifactPath), transcript);
  await writeFile(path.join(packRoot, "rights-evidence.json"), JSON.stringify({ version: 1, records: [record] }));
  await writeFile(path.join(packRoot, "01-listening-mcq.json"), JSON.stringify({ problems: [{ questions: [question] }] }));
  await writeFile(path.join(packRoot, "02-listening-short-answer.json"), JSON.stringify({ problems: [] }));
  return { root, record, question, durationMs };
}

type QuestionPackFixture = {
  problems: Array<{ questions: Array<Awaited<ReturnType<typeof fixture>>["question"]> }>;
};

async function configureFourPlusFour(
  root: string,
  record: Awaited<ReturnType<typeof fixture>>["record"],
  question: Awaited<ReturnType<typeof fixture>>["question"],
) {
  const secondPath = "public/media/listening/phase2-listening-pilot-001/second-v1.mp3";
  const bytes = await readFile(path.join(root, RELATIVE_MEDIA_PATH));
  await writeFile(path.join(root, secondPath), bytes);
  const secondRecord = {
    ...structuredClone(record),
    id: "phase2-listening-pilot-001:voa-asset-02",
    sourcePageUrl: "https://learningenglish.voanews.com/a/science-museum-los-angeles/666856.html",
    sourceAudioUrl: "https://av.voanews.com/Videoroot/Archive/media/VOA_LearningEnglish/85/107/se-ed-outdoor-laboratory-17may12.Mp3?download=1",
    media: { ...record.media, repositoryPath: secondPath },
    transcript: {
      ...record.transcript,
      artifactPath: "content-packs/phase2-listening-pilot-001/evidence/transcripts/second-v1.transcript.txt",
    },
  };
  await writeFile(path.join(root, secondRecord.transcript.artifactPath), await readFile(path.join(root, record.transcript.artifactPath)));
  const shortAnswerQuestion = structuredClone(question);
  shortAnswerQuestion.type = "LISTENING_SHORT_ANSWER";
  shortAnswerQuestion.metadata.listening.audio.assetRef = "/media/listening/phase2-listening-pilot-001/second-v1.mp3";
  shortAnswerQuestion.metadata.listening.rights.evidenceRef = secondRecord.id;
  const packRoot = path.join(root, "content-packs/phase2-listening-pilot-001");
  await writeFile(path.join(packRoot, "rights-evidence.json"), JSON.stringify({ version: 1, records: [record, secondRecord] }));
  await writeFile(path.join(packRoot, "01-listening-mcq.json"), JSON.stringify({
    problems: [{ questions: Array.from({ length: 4 }, () => structuredClone(question)) }],
  }));
  await writeFile(path.join(packRoot, "02-listening-short-answer.json"), JSON.stringify({
    problems: [{ questions: Array.from({ length: 4 }, () => structuredClone(shortAnswerQuestion)) }],
  }));
}

afterEach(async () => { await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true }))); });

describe("normalizeOfficialTranscript", () => {
  it("normalizes CRLF, trailing spaces, repeated blank lines, and final LF without changing punctuation", () => {
    expect(normalizeOfficialTranscript(" One.  \r\n\r\n \r\nTwo?! \r\n")).toBe(" One.\n\nTwo?!\n");
  });

  it("normalizes lone carriage returns to LF", () => {
    expect(normalizeOfficialTranscript("First line.\r\rSecond line!\r")).toBe("First line.\n\nSecond line!\n");
  });
});

describe("verifyListeningMedia", () => {
  it("verifies exact bytes, SHA-256, MP3 format, transcript, and references", async () => {
    const { root, record } = await fixture();
    await expect(verifyListeningMedia(root)).resolves.toEqual([{ repositoryPath: record.media.repositoryPath, byteLength: record.media.byteLength, durationMs: record.media.durationMs, sha256: record.media.sha256 }]);
  });

  it.each([
    ["missing artifact", async (file: string) => rm(file)],
    ["UTF-8 BOM", async (file: string) => writeFile(file, Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from("First line.\n\nSecond line!\n")]))],
    ["NUL byte", async (file: string) => writeFile(file, "First line.\0\n\nSecond line!\n")],
    ["invalid UTF-8", async (file: string) => writeFile(file, Buffer.from([0xff, 0xfe]))],
    ["non-normalized CRLF", async (file: string) => writeFile(file, "First line.\r\n\r\nSecond line!\r\n")],
    ["hash mismatch", async (file: string) => writeFile(file, "Different normalized transcript.\n")],
  ])("rejects a transcript artifact with %s", async (_name, mutate) => {
    const { root, record } = await fixture();
    await mutate(path.join(root, record.transcript.artifactPath));
    await expect(verifyListeningMedia(root)).rejects.toThrow(/Listening/i);
  });

  it("accepts four equivalent question descriptors for each canonical evidence asset", async () => {
    const { root, record, question } = await fixture();
    await configureFourPlusFour(root, record, question);

    await expect(verifyListeningMedia(root)).resolves.toHaveLength(2);
  });

  it.each([
    ["a conflicting asset reference", (value: QuestionPackFixture) => {
      value.problems[0].questions[3].metadata.listening.audio.assetRef = "/media/listening/phase2-listening-pilot-001/second-v1.mp3";
    }],
    ["a conflicting transcript", (value: QuestionPackFixture) => {
      value.problems[0].questions[3].metadata.listening.transcript.text = "Conflicting transcript.\n";
    }],
    ["a conflicting byte length", (value: QuestionPackFixture) => {
      value.problems[0].questions[3].metadata.listening.audio.byteLength += 1;
    }],
    ["a conflicting duration", (value: QuestionPackFixture) => {
      value.problems[0].questions[3].metadata.listening.audio.durationMs += 1;
    }],
    ["an unsupported MIME type", (value: QuestionPackFixture) => {
      value.problems[0].questions[3].metadata.listening.audio.mimeType = "audio/wav";
    }],
    ["an invalid media availability", (value: QuestionPackFixture) => {
      value.problems[0].questions[3].metadata.listening.audio.availability = "ARCHIVED";
    }],
    ["a conflicting part label", (value: QuestionPackFixture) => {
      value.problems[0].questions[3].metadata.listening.partLabel = "Bài nghe khác";
    }],
    ["a conflicting transcript language", (value: QuestionPackFixture) => {
      value.problems[0].questions[3].metadata.listening.transcript.languageTag = "en-US";
    }],
    ["an invalid transcript policy", (value: QuestionPackFixture) => {
      value.problems[0].questions[3].metadata.listening.transcript.availabilityPolicy = "ALWAYS";
    }],
    ["a conflicting attribution", (value: QuestionPackFixture) => {
      value.problems[0].questions[3].metadata.listening.attribution.displayText = "Nguồn hợp lệ nhưng xung đột.";
    }],
    ["an unsupported descriptor version", (value: QuestionPackFixture) => {
      value.problems[0].questions[3].metadata.listening.version = 2;
    }],
    ["an invalid unavailable behavior", (value: QuestionPackFixture) => {
      value.problems[0].questions[3].metadata.listening.unavailableBehavior = "SHOW_PROMPT_ONLY";
    }],
    ["an unknown canonical evidence ID", (value: QuestionPackFixture) => {
      value.problems[0].questions[3].metadata.listening.rights.evidenceRef = "test:missing-01";
    }],
    ["a malformed descriptor", (value: QuestionPackFixture) => {
      delete (value.problems[0].questions[3].metadata.listening.rights as { evidenceRef?: string }).evidenceRef;
    }],
  ])("rejects %s among repeated references", async (_name, mutate) => {
    const { root, record, question } = await fixture();
    await configureFourPlusFour(root, record, question);
    const file = path.join(root, "content-packs/phase2-listening-pilot-001/01-listening-mcq.json");
    const value = JSON.parse(await readFile(file, "utf8")) as QuestionPackFixture;
    mutate(value);
    await writeFile(file, JSON.stringify(value));

    await expect(verifyListeningMedia(root)).rejects.toThrow(/Listening/i);
  });

  it("rejects a canonical evidence record that no question references", async () => {
    const { root, record, question } = await fixture();
    await configureFourPlusFour(root, record, question);
    const file = path.join(root, "content-packs/phase2-listening-pilot-001/02-listening-short-answer.json");
    await writeFile(file, JSON.stringify({ problems: [] }));

    await expect(verifyListeningMedia(root)).rejects.toThrow(/Listening/i);
  });

  it("preserves the explicit evidence record order for multiple verified assets", async () => {
    const { root, record, question } = await fixture();
    const secondPath = "public/media/listening/phase2-listening-pilot-001/second-v1.mp3";
    const bytes = await readFile(path.join(root, RELATIVE_MEDIA_PATH));
    await writeFile(path.join(root, secondPath), bytes);
    const second = {
      ...structuredClone(record),
      id: "phase2-listening-pilot-001:voa-asset-02",
      sourcePageUrl: "https://learningenglish.voanews.com/a/science-museum-los-angeles/666856.html",
      sourceAudioUrl: "https://av.voanews.com/Videoroot/Archive/media/VOA_LearningEnglish/85/107/se-ed-outdoor-laboratory-17may12.Mp3?download=1",
      media: { ...record.media, repositoryPath: secondPath },
      transcript: {
        ...record.transcript,
        artifactPath: "content-packs/phase2-listening-pilot-001/evidence/transcripts/second-v1.transcript.txt",
      },
    };
    await writeFile(path.join(root, second.transcript.artifactPath), await readFile(path.join(root, record.transcript.artifactPath)));
    const secondQuestion = structuredClone(question);
    secondQuestion.type = "LISTENING_SHORT_ANSWER";
    secondQuestion.metadata.listening.audio.assetRef = "/media/listening/phase2-listening-pilot-001/second-v1.mp3";
    secondQuestion.metadata.listening.rights.evidenceRef = second.id;
    const packRoot = path.join(root, "content-packs/phase2-listening-pilot-001");
    await writeFile(path.join(packRoot, "rights-evidence.json"), JSON.stringify({ version: 1, records: [second, record] }));
    await writeFile(path.join(packRoot, "02-listening-short-answer.json"), JSON.stringify({ problems: [{ questions: [secondQuestion] }] }));
    await expect(verifyListeningMedia(root)).resolves.toEqual([
      { repositoryPath: second.media.repositoryPath, byteLength: second.media.byteLength, durationMs: second.media.durationMs, sha256: second.media.sha256 },
      { repositoryPath: record.media.repositoryPath, byteLength: record.media.byteLength, durationMs: record.media.durationMs, sha256: record.media.sha256 },
    ]);
  });

  it("accepts parsed media duration exactly 250 ms from evidence", async () => {
    const { root } = await fixture();
    const file = path.join(root, "content-packs/phase2-listening-pilot-001/rights-evidence.json");
    const value = JSON.parse(await readFile(file, "utf8"));
    value.records[0].media.durationMs += 250;
    await writeFile(file, JSON.stringify(value));
    const questionFile = path.join(root, "content-packs/phase2-listening-pilot-001/01-listening-mcq.json");
    const pack = JSON.parse(await readFile(questionFile, "utf8"));
    pack.problems[0].questions[0].metadata.listening.audio.durationMs = value.records[0].media.durationMs;
    await writeFile(questionFile, JSON.stringify(pack));
    await expect(verifyListeningMedia(root)).resolves.toHaveLength(1);
  });

  it("rejects parser-valid evidence whose media file resolves outside the repository root", async () => {
    const { root } = await fixture();
    const outside = await mkdtemp(path.join(tmpdir(), "englishphile-listening-outside-"));
    roots.push(outside);
    await writeFile(path.join(outside, "example-v1.mp3"), syntheticMp3());
    const mediaPath = path.join(root, RELATIVE_MEDIA_PATH);
    await rm(path.dirname(mediaPath), { recursive: true });
    await symlink(outside, path.dirname(mediaPath), "junction");
    await expect(verifyListeningMedia(root)).rejects.toThrow(/không hợp lệ/i);
  });

  it.each([
    ["missing media", async (root: string) => rm(path.join(root, RELATIVE_MEDIA_PATH))],
    ["byte mismatch", async (root: string) => { const file = path.join(root, "content-packs/phase2-listening-pilot-001/rights-evidence.json"); const value = JSON.parse(await (await import("node:fs/promises")).readFile(file, "utf8")); value.records[0].media.byteLength += 1; await writeFile(file, JSON.stringify(value)); }],
    ["SHA-only mismatch", async (root: string) => { const file = path.join(root, "content-packs/phase2-listening-pilot-001/rights-evidence.json"); const value = JSON.parse(await readFile(file, "utf8")); value.records[0].media.sha256 = "c".repeat(64); await writeFile(file, JSON.stringify(value)); }],
    ["duration beyond tolerance", async (root: string) => { const file = path.join(root, "content-packs/phase2-listening-pilot-001/rights-evidence.json"); const value = JSON.parse(await (await import("node:fs/promises")).readFile(file, "utf8")); value.records[0].media.durationMs += 251; await writeFile(file, JSON.stringify(value)); }],
    ["invalid MP3", async (root: string) => { const media = path.join(root, RELATIVE_MEDIA_PATH); const bytes = Buffer.from("not an MP3"); await writeFile(media, bytes); const file = path.join(root, "content-packs/phase2-listening-pilot-001/rights-evidence.json"); const value = JSON.parse(await readFile(file, "utf8")); value.records[0].media.byteLength = bytes.length; value.records[0].media.sha256 = createHash("sha256").update(bytes).digest("hex"); await writeFile(file, JSON.stringify(value)); }],
    ["MPEG Layer II content with an MP3 extension", async (root: string) => {
      const media = path.join(root, RELATIVE_MEDIA_PATH);
      const bytes = syntheticMpegLayerTwo();
      await writeFile(media, bytes);
      const parsed = await parseFile(media, { duration: true });
      const file = path.join(root, "content-packs/phase2-listening-pilot-001/rights-evidence.json");
      const value = JSON.parse(await readFile(file, "utf8"));
      value.records[0].media.byteLength = bytes.length;
      value.records[0].media.durationMs = Math.round(parsed.format.duration! * 1_000);
      value.records[0].media.sha256 = createHash("sha256").update(bytes).digest("hex");
      await writeFile(file, JSON.stringify(value));
    }],
    ["asset path mismatch", async (root: string) => { const file = path.join(root, "content-packs/phase2-listening-pilot-001/01-listening-mcq.json"); const value = JSON.parse(await (await import("node:fs/promises")).readFile(file, "utf8")); value.problems[0].questions[0].metadata.listening.audio.assetRef = "/media/listening/phase2-listening-pilot-001/other-v1.mp3"; await writeFile(file, JSON.stringify(value)); }],
    ["transcript hash mismatch", async (root: string) => { const file = path.join(root, "content-packs/phase2-listening-pilot-001/01-listening-mcq.json"); const value = JSON.parse(await (await import("node:fs/promises")).readFile(file, "utf8")); value.problems[0].questions[0].metadata.listening.transcript.text = "Different transcript.\n"; await writeFile(file, JSON.stringify(value)); }],
    ["wrong evidence reference", async (root: string) => { const file = path.join(root, "content-packs/phase2-listening-pilot-001/01-listening-mcq.json"); const value = JSON.parse(await (await import("node:fs/promises")).readFile(file, "utf8")); value.problems[0].questions[0].metadata.listening.rights.evidenceRef = "test:unknown-01"; await writeFile(file, JSON.stringify(value)); }],
    ["joint unknown evidence ID and reference", async (root: string) => {
      const registryFile = path.join(root, "content-packs/phase2-listening-pilot-001/rights-evidence.json");
      const registry = JSON.parse(await readFile(registryFile, "utf8"));
      registry.records[0].id = "test:unknown-01";
      await writeFile(registryFile, JSON.stringify(registry));
      const questionFile = path.join(root, "content-packs/phase2-listening-pilot-001/01-listening-mcq.json");
      const pack = JSON.parse(await readFile(questionFile, "utf8"));
      pack.problems[0].questions[0].metadata.listening.rights.evidenceRef = "test:unknown-01";
      await writeFile(questionFile, JSON.stringify(pack));
    }],
    ["non-public-domain question rights classification", async (root: string) => {
      const file = path.join(root, "content-packs/phase2-listening-pilot-001/01-listening-mcq.json");
      const value = JSON.parse(await readFile(file, "utf8"));
      value.problems[0].questions[0].metadata.listening.rights.classification = "OWNED";
      await writeFile(file, JSON.stringify(value));
    }],
    ["unregistered MP3", async (root: string) => writeFile(path.join(root, "public/media/listening/phase2-listening-pilot-001/orphan-v1.mp3"), syntheticMp3())],
    ["missing evidence file", async (root: string) => rm(path.join(root, "content-packs/phase2-listening-pilot-001/rights-evidence.json"))],
    ["missing question file", async (root: string) => rm(path.join(root, "content-packs/phase2-listening-pilot-001/02-listening-short-answer.json"))],
  ])("rejects %s", async (_name, mutate) => {
    const { root } = await fixture();
    await mutate(root);
    await expect(verifyListeningMedia(root)).rejects.toThrow(/không hợp lệ/i);
  });
});
