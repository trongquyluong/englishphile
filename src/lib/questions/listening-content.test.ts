import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { SHORT_EXPLANATION_THRESHOLD } from "@/lib/content-quality-heuristics";
import { parseListeningRightsEvidence } from "@/lib/content-packs/listening-rights-evidence";
import { selectImportFiles } from "@/lib/content-packs/file-selection";
import {
  toLearnerQuestionDTO,
  type LearnerQuestionSource,
} from "@/lib/dto/learner-question";
import { checkQuestionAnswer, normalizeAnswer } from "@/lib/answer-checking";
import { normalizeJsonPayload } from "@/lib/import/validation";
import {
  validateListeningMCQContract,
  validateListeningShortAnswerContract,
} from "@/lib/questions/listening-contract";
import { normalizeOfficialTranscript } from "../../../scripts/verify-listening-media";

const PACK_DIRECTORY = path.join(
  process.cwd(),
  "content-packs/phase2-listening-pilot-001",
);
const MANIFEST_FILE = "manifest.json";
const SPLIT_FILES = [
  "01-listening-mcq.json",
  "02-listening-short-answer.json",
] as const;
const EVIDENCE_FILE = "rights-evidence.json";

type RawOption = { id: string; text: string };

type RawListeningMetadata = {
  reviewStatus: "PENDING_HUMAN_SIGN_OFF";
  questionNumber: number;
  distractorRationales?: Record<string, string>;
  listening: {
    version: 1;
    partLabel: string;
    audio: {
      assetRef: string;
      availability: "AVAILABLE";
      mimeType: "audio/mpeg";
      byteLength: number;
      durationMs: number;
    };
    transcript: {
      text: string;
      languageTag: "en";
      availabilityPolicy: "AFTER_SUBMISSION";
    };
    attribution: { displayText: string };
    rights: {
      classification: "PUBLIC_DOMAIN";
      evidenceRef: string;
    };
    unavailableBehavior: "BLOCK_PROBLEM";
  };
};

type RawQuestion = {
  type: "LISTENING_MCQ" | "LISTENING_SHORT_ANSWER";
  skillType: "LISTENING";
  difficulty: "B2" | "C1";
  prompt: string;
  passage: null;
  options: RawOption[] | null;
  answer: { correctOptionId: string } | { acceptedAnswers: string[] };
  explanation: string;
  rootWord: null;
  keyword: null;
  targetSentence: null;
  lineNumber: null;
  metadata: RawListeningMetadata;
};

type RawProblem = {
  title: string;
  slug: string;
  skillType: "LISTENING";
  questionType: "LISTENING_MCQ" | "LISTENING_SHORT_ANSWER";
  difficulty: "B2" | "C1";
  statement: string;
  instructions: string;
  estimatedMinutes: number;
  topics: string[];
  metadata: { reviewStatus: "PENDING_HUMAN_SIGN_OFF" };
  questions: RawQuestion[];
};

type RawPack = {
  sourceCollection: {
    name: string;
    description: string;
    originalFileName: string;
    sourceType: "OTHER";
    copyrightNote: string;
  };
  problems: RawProblem[];
};

type RawManifest = {
  packName: string;
  version: string;
  copyrightPolicy: string;
  importNote: string;
  totalIndividualFiles: number;
  totalProblems: number;
  totalQuestions: number;
  files: Array<{
    file: string;
    sourceCollection: string;
    problems: number;
    questions: number;
    skills: string[];
  }>;
};

function readJson<T>(fileName: string): T {
  return JSON.parse(fs.readFileSync(path.join(PACK_DIRECTORY, fileName), "utf8")) as T;
}

function sha256(value: Buffer | string) {
  return createHash("sha256").update(value).digest("hex");
}

function expectedAssetRef(repositoryPath: string) {
  expect(repositoryPath.startsWith("public/")).toBe(true);
  return `/${repositoryPath.slice("public/".length)}`;
}

function acceptedAnswers(question: RawQuestion) {
  return "acceptedAnswers" in question.answer
    ? question.answer.acceptedAnswers
    : [];
}

function correctOptionId(question: RawQuestion) {
  return "correctOptionId" in question.answer
    ? question.answer.correctOptionId
    : null;
}

function learnerSource(
  problem: RawProblem,
  question: RawQuestion,
  questionIndex: number,
  privateEvidence: Record<string, unknown>,
) {
  return {
    ...question,
    ...privateEvidence,
    id: `${problem.slug}-q${questionIndex + 1}`,
    orderIndex: questionIndex,
    problem: { title: problem.title },
  } satisfies LearnerQuestionSource & Record<string, unknown>;
}

describe("Phase 2 PR20 real Listening pilot content", () => {
  it("contains one manifest and exactly two importer-selected split files totaling 2/8", () => {
    // These required reads deliberately make the first TDD run fail when the
    // real authored pack files do not exist yet.
    const manifest = readJson<RawManifest>(MANIFEST_FILE);
    const splitPacks = SPLIT_FILES.map((file) => readJson<RawPack>(file));
    const candidates = fs.readdirSync(PACK_DIRECTORY)
      .filter((fileName) => fileName.endsWith(".json"))
      .map((fileName) => ({
        fileName,
        content: fs.readFileSync(path.join(PACK_DIRECTORY, fileName), "utf8"),
      }));
    const selection = selectImportFiles(candidates);

    expect(selection.manifestFileName).toBe(MANIFEST_FILE);
    expect(selection.selected.map((file) => file.fileName)).toEqual(SPLIT_FILES);
    expect(manifest.totalIndividualFiles).toBe(2);
    expect(manifest.totalProblems).toBe(2);
    expect(manifest.totalQuestions).toBe(8);
    expect(manifest.files.map((entry) => entry.file)).toEqual(SPLIT_FILES);
    expect(manifest.files.map((entry) => [entry.problems, entry.questions])).toEqual([
      [1, 4],
      [1, 4],
    ]);
    expect(splitPacks.flatMap((pack) => pack.problems)).toHaveLength(2);
    expect(
      splitPacks.flatMap((pack) => pack.problems.flatMap((problem) => problem.questions)),
    ).toHaveLength(8);
  });

  it("keeps the B2 MCQ and C1 short-answer matrices on their fixed contracts", () => {
    const mcqProblem = readJson<RawPack>(SPLIT_FILES[0]).problems[0];
    const shortProblem = readJson<RawPack>(SPLIT_FILES[1]).problems[0];

    expect(mcqProblem).toMatchObject({
      slug: "phase2-listening-pilot-001-conversation-strategies",
      skillType: "LISTENING",
      questionType: "LISTENING_MCQ",
      difficulty: "B2",
      metadata: { reviewStatus: "PENDING_HUMAN_SIGN_OFF" },
    });
    expect(shortProblem).toMatchObject({
      slug: "phase2-listening-pilot-001-living-science-exhibit",
      skillType: "LISTENING",
      questionType: "LISTENING_SHORT_ANSWER",
      difficulty: "C1",
      metadata: { reviewStatus: "PENDING_HUMAN_SIGN_OFF" },
    });
    expect(mcqProblem.questions).toHaveLength(4);
    expect(shortProblem.questions).toHaveLength(4);
    expect(mcqProblem.questions.every((question) =>
      question.type === "LISTENING_MCQ" && question.difficulty === "B2"
    )).toBe(true);
    expect(shortProblem.questions.every((question) =>
      question.type === "LISTENING_SHORT_ANSWER" && question.difficulty === "C1"
    )).toBe(true);

    expect(mcqProblem.questions.map((question) => correctOptionId(question))).toEqual([
      "A",
      "B",
      "C",
      "D",
    ]);
    mcqProblem.questions.forEach((question) => {
      expect(question.options?.map((option) => option.id)).toEqual(["A", "B", "C", "D"]);
      expect(validateListeningMCQContract(
        question.options,
        question.answer,
        question.metadata,
        question.prompt,
      )).toMatchObject({ valid: true, issues: [] });
    });

    const expectedVariants = [
      ["a parking lot", "parking lot"],
      [
        "the habitat changed",
        "the changing habitat",
        "changed habitat",
        "more permanent water replaced seasonal streams",
        "more permanent water replacing seasonal streams",
      ],
      [
        "rare contact with nature",
        "contact with nature",
        "contact with nature they rarely get",
      ],
      [
        "visitors can be part of the experience",
        "visitors can be a part of the experience",
        "visitors can participate in the experience",
        "to let visitors be part of the experience",
        "to let visitors participate in the experience",
      ],
    ];
    expect(shortProblem.questions.map(acceptedAnswers)).toEqual(expectedVariants);
    expect(shortProblem.questions[2].prompt).toBe(
      "Ngoài các bài học khoa học, bài nghe nêu lợi ích nào của khu trưng bày đối với trẻ em thành phố?",
    );
    shortProblem.questions.forEach((question) => {
      const variants = acceptedAnswers(question);
      expect(variants.length).toBeGreaterThanOrEqual(1);
      expect(variants.length).toBeLessThanOrEqual(8);
      expect(variants.every((variant) => variant.length <= 120)).toBe(true);
      expect(new Set(variants.map(normalizeAnswer)).size).toBe(variants.length);
      expect(validateListeningShortAnswerContract(
        question.answer,
        question.metadata,
        question.prompt,
      )).toMatchObject({ valid: true, issues: [] });
    });

    const expectedDistractorIds = [
      ["B", "C", "D"],
      ["A", "C", "D"],
      ["A", "B", "D"],
      ["A", "B", "C"],
    ];
    mcqProblem.questions.forEach((question, index) => {
      const rationales = question.metadata.distractorRationales;
      expect(rationales).toBeDefined();
      expect(Object.keys(rationales ?? {}).sort()).toEqual(expectedDistractorIds[index]);
      expect(Object.values(rationales ?? {}).every((rationale) => rationale.trim().length >= 45))
        .toBe(true);
    });
  });

  it("accepts the three exact source phrasings through the production short-answer scorer", () => {
    const questions = readJson<RawPack>(SPLIT_FILES[1]).problems[0].questions;
    const sourceExactAnswers = [
      [1, "the changing habitat"],
      [2, "contact with nature"],
      [3, "visitors can be a part of the experience"],
    ] as const;

    sourceExactAnswers.forEach(([questionIndex, learnerAnswer]) => {
      const question = questions[questionIndex];
      expect(question.type).toBe("LISTENING_SHORT_ANSWER");
      expect(checkQuestionAnswer({
        type: question.type,
        answer: question.answer,
        explanation: question.explanation,
      }, learnerAnswer).isCorrect).toBe(true);
    });
  });

  it("binds every equivalent descriptor to the real registry, transcript, and committed media", () => {
    const evidence = parseListeningRightsEvidence(readJson<unknown>(EVIDENCE_FILE));
    const packs = SPLIT_FILES.map((file) => readJson<RawPack>(file));

    expect(evidence.records).toHaveLength(2);
    packs.forEach((pack, packIndex) => {
      const problem = pack.problems[0];
      const record = evidence.records[packIndex];
      expect(problem.questions.map((question) => question.metadata.listening))
        .toEqual(Array.from({ length: 4 }, () => problem.questions[0].metadata.listening));

      problem.questions.forEach((question, questionIndex) => {
        expect(question.metadata).toMatchObject({
          reviewStatus: "PENDING_HUMAN_SIGN_OFF",
          questionNumber: questionIndex + 1,
        });
        const descriptor = question.metadata.listening;
        expect(descriptor.audio).toEqual({
          assetRef: expectedAssetRef(record.media.repositoryPath),
          availability: "AVAILABLE",
          mimeType: record.media.mimeType,
          byteLength: record.media.byteLength,
          durationMs: record.media.durationMs,
        });
        expect(descriptor.attribution.displayText).toBe(record.creditText);
        expect(descriptor.rights.evidenceRef).toBe(record.id);
        expect(sha256(normalizeOfficialTranscript(descriptor.transcript.text)))
          .toBe(record.transcript.sha256);
      });

      const media = fs.readFileSync(path.join(process.cwd(), record.media.repositoryPath));
      expect(media.byteLength).toBe(record.media.byteLength);
      expect(sha256(media)).toBe(record.media.sha256);
    });
  });

  it("normalizes without structural issues, stays repository-pending, and never authors diagnostic eligibility", () => {
    for (const fileName of SPLIT_FILES) {
      const rawPack = readJson<RawPack>(fileName);
      const before = JSON.stringify(rawPack);
      const normalized = normalizeJsonPayload(rawPack);

      expect(normalized.issues).toEqual([]);
      expect(normalized.payload?.problems).toHaveLength(1);
      expect(rawPack.problems[0].metadata.reviewStatus).toBe("PENDING_HUMAN_SIGN_OFF");
      expect(rawPack.problems[0]).not.toHaveProperty("contentStatus");
      expect(rawPack.problems[0]).not.toHaveProperty("isDiagnosticEligible");
      rawPack.problems[0].questions.forEach((question) => {
        expect(question.metadata.reviewStatus).toBe("PENDING_HUMAN_SIGN_OFF");
      });
      expect(JSON.stringify(rawPack)).toBe(before);
    }
  });

  it("uses audio-only prompts and substantive Vietnamese explanations", () => {
    const questions = SPLIT_FILES.flatMap((file) =>
      readJson<RawPack>(file).problems.flatMap((problem) => problem.questions)
    );

    questions.forEach((question) => {
      expect(question.passage).toBeNull();
      expect(question.prompt).toMatch(/bài nghe/i);
      expect(question.prompt).not.toMatch(/transcript|bài đọc|đoạn văn|dòng \d|phút \d|giây \d/i);
      expect(question.explanation.trim().length).toBeGreaterThanOrEqual(
        SHORT_EXPLANATION_THRESHOLD,
      );
    });
  });

  it("projects all rows without mutating input or disclosing review-only content", () => {
    const evidence = parseListeningRightsEvidence(readJson<unknown>(EVIDENCE_FILE));
    const packs = SPLIT_FILES.map((file) => readJson<RawPack>(file));

    packs.forEach((pack, packIndex) => {
      const problem = pack.problems[0];
      const record = evidence.records[packIndex];
      problem.questions.forEach((question, questionIndex) => {
        const before = JSON.stringify(question);
        const source = learnerSource(problem, question, questionIndex, {
          answer: question.answer,
          explanation: question.explanation,
          sourcePageUrl: record.sourcePageUrl,
          sourceAudioUrl: record.sourceAudioUrl,
          rightsNotes: record.thirdPartyAssessment.notes,
        });
        const dto = toLearnerQuestionDTO(source);
        const serialized = JSON.stringify(dto);

        expect(dto.listeningPresentation?.state).toBe("READY");
        expect(serialized).not.toContain(question.metadata.listening.transcript.text);
        expect(serialized).not.toContain(question.explanation);
        expect(serialized).not.toContain(record.sourcePageUrl);
        expect(serialized).not.toContain(record.sourceAudioUrl);
        expect(serialized).not.toContain(record.id);
        expect(serialized).not.toContain(record.thirdPartyAssessment.notes);
        expect(serialized).not.toMatch(/correctOptionId|acceptedAnswers|explanation|metadata|evidenceRef|rightsNotes/);
        expect(JSON.stringify(question)).toBe(before);
      });
    });
  });
});
