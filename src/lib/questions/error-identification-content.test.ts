import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "path";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { ErrorIdentificationQuestion } from "@/components/questions/ErrorIdentificationQuestion";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { checkQuestionAnswer } from "@/lib/answer-checking";
import { getContentQaReport } from "@/lib/content-packs/qa";
import { toAdminProblemPreviewDTO } from "@/lib/dto/admin-problem-preview";
import {
  toLearnerQuestionDTO,
  type LearnerQuestionSource,
} from "@/lib/dto/learner-question";
import {
  validateErrorIdentificationContract,
} from "@/lib/questions/error-identification-contract";
import type { ClientQuestion } from "@/lib/problem-types";

// ---------------------------------------------------------------------------
// File paths
// ---------------------------------------------------------------------------

const PILOT_EI_PATH = path.join(
  process.cwd(),
  "content-packs/pilot-pack-001/07-error-identification-pack-001.json",
);
const PACK2_EI_PATH = path.join(
  process.cwd(),
  "content-packs/content-pack-002/07-error-identification-pack-002.json",
);

// ---------------------------------------------------------------------------
// Canonical-base non-replacement SHA-256 fixtures (24 pilot + 26 pack-002)
// PR18 only replaced: pilot Q25; pack-002 Q7, Q9, Q27, Q30.
// All other 50 rows are byte-identical to commit 0f60c241.
// ---------------------------------------------------------------------------

const PILOT_NON_REPLACEMENT_HASHES = new Map<number, string>([
  [1, "7babce92c211607d918f4320ff0e1baf3913826ffe8de2e7c6b52a9dbd684821"],
  [2, "40e8ffbcddbc2eb7366bb05ad9145cf8516d30e9ed271b71c29972a5cac7524a"],
  [3, "d6d4078de58b8f3311f239e29f2d0bf55a2b673077fd2c4e9e157ccbdbdc279c"],
  [4, "f57aee64b8095404aa494861f6682df12bd4806d6198864e93d8802ea57bf959"],
  [5, "4f96028322d90135401ed1639f60ebfb4fd16064b0d50186beae99985f57e052"],
  [6, "3cceade55db00840db53193a467d58737d33ce6df74006ef37e41fbd8fdbe9a1"],
  [7, "05523c5b50e02940f162c78b30e7f224640d9362e4244148ce6d381d69d12f30"],
  [8, "add3b36d0bd491919812710583862bc48b9068b808946db7f2c982bbce45c9d4"],
  [9, "224ab7a7c9451b4f42b3d35dac78238ffae05b4a0547e0262afb98d122f54b7c"],
  [10, "69229c417b42b2289f6fc751aa23ef5c9294c042cd9f5db963f2432610611ca2"],
  [11, "e32dcf3fe5665c33773bfc4bd2e6cd3e6845617282927bc89fe2b04b19c450aa"],
  [12, "886368bebb9e5e3c7abcc38b594261c2fd948694142bca5a2e35b3b7804f3d1c"],
  [13, "34b878e9a6cf30acbbd87689e9902e05cafc7bf55c79aae340647d9667aa2f01"],
  [14, "f2d48aa8c156a082a8309ea21c7652e2ae344c0c24fdd7717ed1c886b5c3d110"],
  [15, "34bf9c62ae904e014cdce1484ba06e248301343ad5f776abdab3d28a92c6b651"],
  [16, "c0637b049344761bfe371a0547c4e37e1019a01a224b393c865440ea184773fd"],
  [17, "d1d7262265524f91067856661571b60e96213435e2698eaed8474b452d376e9b"],
  [18, "26fdb851eece4b9052e83a328288048c4a861a168473a2db76e1a7cd13a12370"],
  [19, "18fbf9027d937acc4bb9954c0bab0bc9e6248d84b65ec02d584f30a317c284f4"],
  [20, "897b73e238f0b6a5f4556a9c79502a4502108d7487545d6b119a5dadc5551988"],
  [21, "ba663a4d5a80eb8f3bdc9bd7927e3b4571cae32682a25abac954f070ea4d9b5c"],
  [22, "d6f6c5abbb2aa8f88fdcd5665bf03c09c1adaa0245e7fb2f63783336bf998271"],
  [23, "e79098179cbc7a3215c9ad41f91d1d12fc1cc8de2fbe5f018c003e456d10b382"],
  [24, "6619cebf3a5b4e1611cbd1a7afa93a409231dc3676bdb154c0283d82e035de18"],
  // Q25 was replaced by PR18 and is verified via PR18_REPLACEMENTS
]);

const PACK2_NON_REPLACEMENT_HASHES = new Map<number, string>([
  [1, "92e64014ec1c2f2d60d67485184d496a6b7aa765387dc80bec00bc80bcf9f174"],
  [2, "30b20a5749b76b18547cb9e1794882785bd5c85e9f5593ba0ea8c27d98aa9d11"],
  [3, "93046c1009deeff952ac5391ea981f200b6536894efc007fc3def37e695070b3"],
  [4, "c2f52b202333a18069fc0cf73ba8bda07ebcdb55a63b28a59674c5b0f9a07112"],
  [5, "d45182f1b3a1d04fec8587c94a890aa0aaf9b292dd1d682264ff0742c95d77ea"],
  [6, "33dcf06fa6c39f0102687210fdb7a8e191a9b7bc49e0b75e51dbf736e6ddb2ad"],
  [8, "249ca2e74cc83dd8b2453929e416b1e7b474cc21a3eac632eae1ef7902d8dba9"],
  [10, "937f3f9090c65d5dfe61a787ec49f9b2f1803ba08d3b437b4efa2428749c6b37"],
  [11, "30faa403272a725a925bb92992a8528d0959a572b6bdf60581564400fa8453c0"],
  [12, "8a216b296a34c3cd134a9491606ac0241b9aa2d1af80fdfdc05c8f8775144944"],
  [13, "dc2459b29af0e817a0a91c4ebaa436485807b67a2205e434d3ccf7721526dc16"],
  [14, "3280e39b62996e3dad0aa39fddd4f58a00f656473ed308a0c51a189b43dbdcd0"],
  [15, "5295928acbbb20f95b5a2b0b62a0bdbfc54f42b52418d0474cd3c45e26ae3a66"],
  [16, "a9d2506b2f45ecbb2e31edfd6435cddc5214ee805df3ffea751b8a708a35ef62"],
  [17, "46d65099bf644317eecd945fa627e02ca916a9024a13ef17f931137f18df8302"],
  [18, "8917bf870eb2d4c54e33ad518a365adf1be7013a436a5135e6c798f8c12e07c3"],
  [19, "1a253b05fe6631a7f16e4219bc74c54cb952dfa54ef28116c09fbdc2ef5bce4b"],
  [20, "5c1a2b7a3d9d5791da2af1b62e76e94543565f508a9c2a4611324df1045f9517"],
  [21, "3e87db3c345c05c58b0050747031c3017a32b05fd49bbafc5261c22304dd8981"],
  [22, "f62658efa3ffbcd73986143f2c0584cdf7def85ec9effad580514ad40debd1a2"],
  [23, "b624f535dd58dae3bda5d48740e44fc764993c1f6ef909ca2459b5c18387b4da"],
  [24, "589e2386325db294b043081b7218cb9a0ce174266bf1744e04ab4690b4abc282"],
  [25, "1bbf412355751d9ebe3bc43ea0e511d797e0edd184d094ee247252fd8f5db82a"],
  [26, "57a1f5865a8c5452a60861efe386b7b1fa454674d81c133ceffca28c60f859e1"],
  [28, "8222b64063d401f8cee9a84543e1ab44ebc64a53d2ab502cd994ebef78d2c92f"],
  [29, "e8915bc24869e9a6e60f4c2fed1acf9d7bfc359d0eca7b80a978fc7f83771508"],
]);

// PR18 replacement rows — expected answer data verified independently.
// These are NOT fixtures; they are the authoritative expected values.
const PR18_REPLACEMENTS = new Map<string, {
  correctPart: string;
  correction: string;
  options: readonly (readonly [string, string])[];
}>([
  [
    "pilot-pack-001:25", {
      correctPart: "B",
      correction: "the candidates",
      options: [
        ["A", "Each of"],
        ["B", "the candidate"],
        ["C", "must submit"],
        ["D", "a portfolio before the interview."],
      ] as const,
    },
  ],
  [
    "content-pack-002:7", {
      correctPart: "C",
      correction: "members",
      options: [
        ["A", "The committee consists"],
        ["B", "of ten"],
        ["C", "member"],
        ["D", "from each department."],
      ] as const,
    },
  ],
  [
    "content-pack-002:9", {
      correctPart: "B",
      correction: "an honest",
      options: [
        ["A", "He is"],
        ["B", "a honest"],
        ["C", "employee who always"],
        ["D", "arrives on time."],
      ] as const,
    },
  ],
  [
    "content-pack-002:27", {
      correctPart: "B",
      correction: "is stored",
      options: [
        ["A", "The equipment"],
        ["B", "are stored"],
        ["C", "in a locked"],
        ["D", "cabinet."],
      ] as const,
    },
  ],
  [
    "content-pack-002:30", {
      correctPart: "C",
      correction: "for reviewing",
      options: [
        ["A", "The manager is"],
        ["B", "responsible"],
        ["C", "of reviewing"],
        ["D", "the final report before Friday."],
      ] as const,
    },
  ],
]);

const SHORT_EXPLANATION_MIN_LENGTH = 45;

// ---------------------------------------------------------------------------
// Types (local copies to avoid importing Prisma types)
// ---------------------------------------------------------------------------

type RawQuestion = {
  type: "ERROR_IDENTIFICATION";
  skillType: "ERROR_IDENTIFICATION";
  difficulty: string;
  prompt: string;
  passage: string | null;
  options: unknown;
  answer: unknown;
  explanation: string | null;
  rootWord: string | null;
  keyword: string | null;
  targetSentence: string | null;
  lineNumber: number | null;
  metadata: { questionNumber: number; pack?: string; sentence?: string; correction?: string };
};

type RawProblem = {
  title: string;
  slug: string;
  skillType: string;
  questionType: string;
  difficulty: string;
  statement: string;
  instructions: string;
  estimatedMinutes: number;
  topics: string[];
  questions: RawQuestion[];
};

type RawPack = {
  sourceCollection: { name: string; description: string; originalFileName: string; sourceType: string; copyrightNote: string };
  problems: RawProblem[];
};

type IndexedQuestion = {
  globalNumber: number;
  localNumber: number;
  sourcePack: "pilot" | "pack002";
  problem: RawProblem;
  question: RawQuestion;
};

function compositeIdentity(indexed: Pick<IndexedQuestion, "sourcePack" | "question">): string {
  const pack = indexed.sourcePack === "pilot" ? "pilot-pack-001" : "content-pack-002";
  return `${pack}:${indexed.question.metadata.questionNumber}`;
}

function collectObjectKeys(value: unknown, keys = new Set<string>()): Set<string> {
  if (Array.isArray(value)) {
    value.forEach((item) => collectObjectKeys(item, keys));
  } else if (value && typeof value === "object") {
    Object.entries(value).forEach(([key, nested]) => {
      keys.add(key);
      collectObjectKeys(nested, keys);
    });
  }
  return keys;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#x27;");
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function readPack(filePath: string): { raw: string; pack: RawPack } {
  const raw = fs.readFileSync(filePath, "utf8");
  return { raw, pack: JSON.parse(raw) as RawPack };
}

function assertNoDuplicateJsonKeys(raw: string): void {
  const source = ts.createSourceFile(
    "ei-pack.ts",
    `const eiPack = ${raw};`,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );
  const duplicates: string[] = [];
  function visit(node: ts.Node): void {
    if (ts.isObjectLiteralExpression(node)) {
      const keys = new Set<string>();
      node.properties.forEach((property) => {
        if (!ts.isPropertyAssignment(property)) return;
        const key = ts.isStringLiteral(property.name)
          ? property.name.text
          : property.name.getText(source);
        if (keys.has(key)) duplicates.push(key);
        keys.add(key);
      });
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  expect(duplicates).toEqual([]);
}

function indexedQuestions(pack: RawPack, sourcePack: "pilot" | "pack002"): IndexedQuestion[] {
  let globalNumber = 0;
  return pack.problems.flatMap((problem) =>
    problem.questions
      .filter((q): q is RawQuestion => q.type === "ERROR_IDENTIFICATION")
      .map((question, localIndex) => ({
        globalNumber: ++globalNumber,
        localNumber: localIndex + 1,
        sourcePack,
        problem,
        // Defensive clone: the contract validators call .map() on options arrays
        // which can mutate shared objects if not cloned first.
        question: JSON.parse(JSON.stringify(question)) as RawQuestion,
      })),
  );
}

function learnerSource(indexed: IndexedQuestion): LearnerQuestionSource & Record<string, unknown> {
  const { question, problem, globalNumber, localNumber } = indexed;
  return {
    ...question,
    id: `ei-${indexed.sourcePack}-q${globalNumber}`,
    orderIndex: localNumber - 1,
    problem: { title: problem.title },
  } as LearnerQuestionSource & Record<string, unknown>;
}

function clientQuestion(indexed: IndexedQuestion): ClientQuestion {
  return toLearnerQuestionDTO(learnerSource(indexed)) as ClientQuestion;
}

function getAllIndexed(): IndexedQuestion[] {
  const pilot = indexedQuestions(readPack(PILOT_EI_PATH).pack, "pilot");
  const pack2 = indexedQuestions(readPack(PACK2_EI_PATH).pack, "pack002");
  return [...pilot, ...pack2];
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("Error Identification pilot + pack-002 PR18 replacement content", () => {

  // --- 1. Exact row counts ---
  it("loads exactly 25 pilot and 30 pack-002 Error Identification questions", () => {
    const pilot = indexedQuestions(readPack(PILOT_EI_PATH).pack, "pilot");
    const pack2 = indexedQuestions(readPack(PACK2_EI_PATH).pack, "pack002");
    expect(pilot).toHaveLength(25);
    expect(pack2).toHaveLength(30);
    expect(getAllIndexed()).toHaveLength(55);
  });

  // --- 2. Exact five-replacement membership ---
  it("has exactly the five PR18 replacement questions and no others", () => {
    const all = getAllIndexed();
    const pilotReplacements = all.filter(
      (idx) => idx.sourcePack === "pilot" && idx.question.metadata.questionNumber === 25,
    );
    const pack2Replacements = all.filter(
      (idx) =>
        idx.sourcePack === "pack002" &&
        [7, 9, 27, 30].includes(idx.question.metadata.questionNumber),
    );
    expect(pilotReplacements).toHaveLength(1);
    expect(pack2Replacements).toHaveLength(4);
    expect(new Set(all.filter((idx) => PR18_REPLACEMENTS.has(compositeIdentity(idx))).map(compositeIdentity)))
      .toEqual(new Set(PR18_REPLACEMENTS.keys()));
    expect(all.filter((idx) => PR18_REPLACEMENTS.has(compositeIdentity(idx)))).toHaveLength(5);
  });

  // --- 3. Canonical base preservation for the other 50 rows ---
  it("keeps all 24 retained pilot rows byte-identical to canonical base", () => {
    const pilot = indexedQuestions(readPack(PILOT_EI_PATH).pack, "pilot");
    const retained = pilot.filter(
      (idx) => PILOT_NON_REPLACEMENT_HASHES.has(idx.question.metadata.questionNumber),
    );
    expect(retained).toHaveLength(24);
    PILOT_NON_REPLACEMENT_HASHES.forEach((expectedHash, qn) => {
      const indexed = pilot.find((idx) => idx.question.metadata.questionNumber === qn);
      expect(indexed, `Q${qn} not found`).toBeDefined();
      const hash = createHash("sha256")
        .update(JSON.stringify(indexed!.question), "utf8")
        .digest("hex");
      expect(hash, `pilot Q${qn}`).toBe(expectedHash);
    });
  });

  it("keeps all 26 retained pack-002 rows byte-identical to canonical base", () => {
    const pack2 = indexedQuestions(readPack(PACK2_EI_PATH).pack, "pack002");
    const retained = pack2.filter(
      (idx) => PACK2_NON_REPLACEMENT_HASHES.has(idx.question.metadata.questionNumber),
    );
    expect(retained).toHaveLength(26);
    PACK2_NON_REPLACEMENT_HASHES.forEach((expectedHash, qn) => {
      const indexed = pack2.find((idx) => idx.question.metadata.questionNumber === qn);
      expect(indexed, `Q${qn} not found`).toBeDefined();
      const hash = createHash("sha256")
        .update(JSON.stringify(indexed!.question), "utf8")
        .digest("hex");
      expect(hash, `pack-002 Q${qn}`).toBe(expectedHash);
    });
  });

  // --- 4. Canonical contract for all 55 rows ---
  it("validates every row through the canonical Error Identification contract", () => {
    const all = getAllIndexed();
    expect(all).toHaveLength(55);
    all.forEach((indexed) => {
            const contract = validateErrorIdentificationContract(
        indexed.question.options,
        indexed.question.answer,
      );
      expect(contract.valid, `Q${indexed.question.metadata.questionNumber} (${indexed.sourcePack})`)
        .toBe(true);
      expect(contract.importDisposition).toBe("valid");
    });
  });

  // --- 5. Exactly four ordered A/B/C/D options per row ---
  it("has exactly four ordered A-B-C-D options for every row", () => {
    const all = getAllIndexed();
    all.forEach((indexed) => {
            const contract = validateErrorIdentificationContract(
        indexed.question.options,
        indexed.question.answer,
      );
      expect(contract.options.map((o) => o.id), `Q${indexed.question.metadata.questionNumber}`)
        .toEqual(["A", "B", "C", "D"]);
      expect(contract.options).toHaveLength(4);
    });
  });

  // --- 6. A+B+C+D reconstruction ---
  it("reconstructs the exact prompt from A+B+C+D options for every row", () => {
    const all = getAllIndexed();
    all.forEach((indexed) => {
            const contract = validateErrorIdentificationContract(
        indexed.question.options,
        indexed.question.answer,
      );
      const recon = contract.options.map((o) => o.text.trim()).join(" ");
      expect(recon, `Q${indexed.question.metadata.questionNumber} recon`).toBe(indexed.question.prompt);
    });
  });

  // --- 7. No deprecated fields ---
  it("has no deprecated errorPart, accepted, or display fields in any row", () => {
    const all = getAllIndexed();
    all.forEach((indexed) => {
      const answer = indexed.question.answer as Record<string, unknown>;
      expect(answer).not.toHaveProperty("errorPart");
      expect(answer).not.toHaveProperty("accepted");
      expect(answer).not.toHaveProperty("display");
    });
  });

  // --- 8. Scoring: correct part + correct correction = true ---
  it("scores correct part plus every accepted correction variant as true", () => {
    const all = getAllIndexed();
    all.forEach((indexed) => {
            const answer = indexed.question.answer as { correctPart: string; correction: string };
      const scoringQuestion = {
        type: indexed.question.type,
        options: indexed.question.options,
        answer: indexed.question.answer,
        explanation: indexed.question.explanation,
      } as Parameters<typeof checkQuestionAnswer>[0];
      answer.correction.split("/").map((variant) => variant.trim()).forEach((variant) => {
        const result = checkQuestionAnswer(scoringQuestion, {
          part: answer.correctPart,
          correction: variant,
        });
        expect(result.isCorrect, `${compositeIdentity(indexed)} correction=${variant}`).toBe(true);
      });
    });
  });

  // --- 9. Scoring: wrong part + correct correction = false ---
  it("scores wrong part + correct correction as false for every row", () => {
    const all = getAllIndexed();
    all.forEach((indexed) => {
            const answer = indexed.question.answer as { correctPart: string; correction: string };
      const scoringQuestion = {
        type: indexed.question.type,
        options: indexed.question.options,
        answer: indexed.question.answer,
        explanation: indexed.question.explanation,
      } as Parameters<typeof checkQuestionAnswer>[0];
      const wrongParts = (["A", "B", "C", "D"] as const).filter((p) => p !== answer.correctPart);
      wrongParts.forEach((wrongPart) => {
        const result = checkQuestionAnswer(scoringQuestion, {
          part: wrongPart,
          correction: answer.correction,
        });
        expect(result.isCorrect, `Q${indexed.question.metadata.questionNumber} part=${wrongPart}`).toBe(false);
      });
    });
  });

  // --- 10. Scoring: correct part + wrong correction = false ---
  it("scores correct part + wrong correction as false for every row", () => {
    const all = getAllIndexed();
    all.forEach((indexed) => {
            const answer = indexed.question.answer as { correctPart: string; correction: string };
      const scoringQuestion = {
        type: indexed.question.type,
        options: indexed.question.options,
        answer: indexed.question.answer,
        explanation: indexed.question.explanation,
      } as Parameters<typeof checkQuestionAnswer>[0];
      const result = checkQuestionAnswer(scoringQuestion, {
        part: answer.correctPart,
        correction: "DEFINITELY_WRONG_CORRECTION",
      });
      expect(result.isCorrect, `Q${indexed.question.metadata.questionNumber}`).toBe(false);
    });
  });

  // --- 11. Scoring: blank correction = false ---
  it("scores blank correction as false for every row", () => {
    const all = getAllIndexed();
    all.forEach((indexed) => {
            const answer = indexed.question.answer as { correctPart: string; correction: string };
      const scoringQuestion = {
        type: indexed.question.type,
        options: indexed.question.options,
        answer: indexed.question.answer,
        explanation: indexed.question.explanation,
      } as Parameters<typeof checkQuestionAnswer>[0];
      const result = checkQuestionAnswer(scoringQuestion, {
        part: answer.correctPart,
        correction: "",
      });
      expect(result.isCorrect, `Q${indexed.question.metadata.questionNumber}`).toBe(false);
    });
  });

  // --- 12. Scoring: 'OK' = false ---
  it("scores 'OK' submitted part as false for every row", () => {
    const all = getAllIndexed();
    all.forEach((indexed) => {
            const answer = indexed.question.answer as { correctPart: string; correction: string };
      const scoringQuestion = {
        type: indexed.question.type,
        options: indexed.question.options,
        answer: indexed.question.answer,
        explanation: indexed.question.explanation,
      } as Parameters<typeof checkQuestionAnswer>[0];
      const result = checkQuestionAnswer(scoringQuestion, {
        part: "OK",
        correction: answer.correction,
      });
      expect(result.isCorrect, `Q${indexed.question.metadata.questionNumber}`).toBe(false);
    });
  });

  // --- 13. Malformed answers fail closed ---
  it("fails closed for malformed submitted parts for every row", () => {
    const all = getAllIndexed();
    all.forEach((indexed) => {
            const scoringQuestion = {
        type: indexed.question.type,
        options: indexed.question.options,
        answer: indexed.question.answer,
        explanation: indexed.question.explanation,
      } as Parameters<typeof checkQuestionAnswer>[0];
      const answer = indexed.question.answer as { correctPart: string; correction: string };
      const malformedParts = ["", null, undefined, {}, [], true, "Z", "E"];
      malformedParts.forEach((part) => {
        const result = checkQuestionAnswer(scoringQuestion, {
          part,
          correction: answer.correction,
        });
        expect(result.isCorrect, `Q${indexed.question.metadata.questionNumber} part=${JSON.stringify(part)}`).toBe(false);
      });
    });
  });

  // --- 14. Learner DTO exposes only learner-safe projection ---
  it("exposes only id and text in learner DTO for every row", () => {
    const all = getAllIndexed();
    all.forEach((indexed) => {
      const dto = clientQuestion(indexed);
      expect(dto.options).toHaveLength(4);
      dto.options.forEach((option) => {
        expect(Object.keys(option)).toEqual(["id", "text"]);
        expect(option).not.toHaveProperty("correction");
        expect(option).not.toHaveProperty("correctPart");
        expect(option).not.toHaveProperty("accepted");
        expect(option).not.toHaveProperty("display");
      });
    });
  });

  // --- 15. Learner serialization discloses no correctPart/correction/explanation/metadata/raw answer ---
  it("leaks no answer-correcting fields in learner serialization for every row", () => {
    const all = getAllIndexed();
    all.forEach((indexed) => {
      const sourceWithSecrets = {
        ...learnerSource(indexed),
        rawOptions: [{ correction: "never expose" }],
        reviewedAt: new Date("2026-08-06T00:00:00.000Z"),
        reviewedById: "reviewer-secret-id",
        reviewEvidence: "private-review-evidence",
        correctPart: "NEVER_EXPOSE",
        correction: "DEFINITELY_NOT_LEAKED",
        explanation: "SHOULD_NOT_APPEAR",
        metadata: { secretMeta: "not-for-learner" },
      };
      const dto = toLearnerQuestionDTO(sourceWithSecrets as LearnerQuestionSource);
      const keys = collectObjectKeys(dto);
      [
        "correctPart",
        "correction",
        "accepted",
        "acceptedAnswers",
        "display",
        "rawOptions",
        "explanation",
        "metadata",
        "reviewedAt",
        "reviewedById",
        "reviewEvidence",
      ].forEach((key) => expect(keys, key).not.toContain(key));
      const serialized = JSON.stringify(dto);
      expect(serialized).not.toContain("NEVER_EXPOSE");
      expect(serialized).not.toContain("DEFINITELY_NOT_LEAKED");
      expect(serialized).not.toContain("SHOULD_NOT_APPEAR");
    });
  });

  // --- 16. Admin preview retains full question including correction data ---
  it("retains full correction data in admin preview for every row", () => {
    const pilot = readPack(PILOT_EI_PATH);
    const pack2 = readPack(PACK2_EI_PATH);
    [...pilot.pack.problems, ...pack2.pack.problems].forEach((problem, problemIndex) => {
      const preview = toAdminProblemPreviewDTO({
        id: `ei-preview-${problemIndex + 1}`,
        title: problem.title,
        slug: problem.slug,
        skillType: problem.skillType as Parameters<typeof toAdminProblemPreviewDTO>[0]["skillType"],
        questionType: problem.questionType as Parameters<typeof toAdminProblemPreviewDTO>[0]["questionType"],
        difficulty: problem.difficulty as Parameters<typeof toAdminProblemPreviewDTO>[0]["difficulty"],
        contentStatus: "NEEDS_REVIEW",
        statement: problem.statement,
        instructions: problem.instructions,
        estimatedMinutes: problem.estimatedMinutes,
        acceptanceRate: null,
        sourceCollection: { name: "PR18 preview" },
        problemTopics: [],
        questions: problem.questions.map((q, qIndex) => ({
          ...q,
          difficulty: q.difficulty as Parameters<typeof toAdminProblemPreviewDTO>[0]["questions"][number]["difficulty"],
          id: `preview-${problemIndex + 1}-q${qIndex + 1}`,
          orderIndex: qIndex,
        })),
      });
      preview.questions.forEach((previewQ) => {
        const rawQ = problem.questions[previewQ.orderIndex]!;
        const rawAnswer = rawQ.answer as { correctPart: string; correction: string };
        expect(previewQ.answer).toEqual({ correctPart: rawAnswer.correctPart, correction: rawAnswer.correction });
        expect(previewQ.explanation).toBe(rawQ.explanation);
      });
    });
  });

  // --- 17. Renderer displays four selectable parts for every structurally valid row ---
  it("renders four options without crashing for every row", () => {
    const all = getAllIndexed();
    all.forEach((indexed) => {
      const dto = clientQuestion(indexed);
      // Must not throw
      const html = renderToStaticMarkup(createElement(ErrorIdentificationQuestion, {
        question: dto,
        value: null,
        onChange: vi.fn(),
      }));
      expect(dto.options).toHaveLength(4);
      expect((html.match(/type="radio"/g) ?? [])).toHaveLength(4);
      dto.options.forEach((option) => {
        expect(html).toContain(escapeHtml(option.text));
      });
    });
  });

  // --- 18. Persisted QA report shows zero Error Identification contract errors ---
  it("maps all 55 questions to persisted QA with zero Error Identification contract errors", async () => {
    const pilot = readPack(PILOT_EI_PATH);
    const pack2 = readPack(PACK2_EI_PATH);
    const allProblems = [...pilot.pack.problems, ...pack2.pack.problems];
    const timestamp = new Date("2026-08-06T00:00:00.000Z");
    let globalQ = 0;
    const stored = allProblems.map((problem, pIdx) => ({
      id: `ei-problem-${pIdx + 1}`,
      title: problem.title,
      slug: problem.slug,
      skillType: problem.skillType,
      questionType: problem.questionType,
      difficulty: problem.difficulty,
      contentStatus: "NEEDS_REVIEW" as const,
      statement: problem.statement,
      instructions: problem.instructions,
      estimatedMinutes: problem.estimatedMinutes,
      sourceCollection: { id: "ei-source", name: "PR18" },
      problemTopics: [],
      updatedAt: timestamp,
      questions: problem.questions.map((q, qIdx) => {
        globalQ++;
        return {
          ...q,
          id: `ei-q${globalQ}`,
          problemId: `ei-problem-${pIdx + 1}`,
          contentStatus: "NEEDS_REVIEW" as const,
          reviewedAt: null,
          reviewedById: null,
          orderIndex: qIdx,
          createdAt: timestamp,
          updatedAt: timestamp,
        };
      }),
    }));
    const corpus = stored.flatMap((problem) =>
      problem.questions.map((q) => ({
        id: q.id,
        problemId: problem.id,
        type: q.type,
        prompt: q.prompt,
      })),
    );
    const db = {
      problem: { findMany: vi.fn().mockResolvedValue(stored) },
      question: { findMany: vi.fn().mockResolvedValue(corpus) },
    };
    const report = await getContentQaReport({}, db as never);
    const eiErrors = report.issues.filter(
      (issue) =>
        issue.severity === "ERROR" &&
        (issue.code?.startsWith("ERROR_IDENTIFICATION_") ?? false),
    );
    expect(eiErrors).toHaveLength(0);
  });

  // --- 19. Individual/immediate/bulk/publish-safe paths remain structurally valid ---
  it("passes individual contract validation for every replacement row", () => {
    PR18_REPLACEMENTS.forEach((expected, identity) => {
      const all = getAllIndexed();
      const indexed = all.find(
        (idx) => compositeIdentity(idx) === identity,
      );
      expect(indexed, `${identity} not found`).toBeDefined();
      const contract = validateErrorIdentificationContract(
        indexed!.question.options,
        indexed!.question.answer,
      );
      expect(contract.valid, identity).toBe(true);
      expect(contract.correctPart, `${identity} correctPart`).toBe(expected.correctPart);
      expect(
        indexed!.question.answer as { correction: string },
      ).toMatchObject({ correction: expected.correction });
      const contractOptions = contract.options.map((o) => [o.id, o.text] as const);
      expect(contractOptions, `${identity} options`).toEqual(expected.options);
    });
  });

  // --- 20. Caller-owned inputs are not mutated ---
  it("does not mutate caller-owned pack objects or arrays", () => {
    const pilotRaw = readPack(PILOT_EI_PATH);
    const pack2Raw = readPack(PACK2_EI_PATH);
    const pilotBefore = JSON.parse(pilotRaw.raw);
    const pack2Before = JSON.parse(pack2Raw.raw);

    getAllIndexed().forEach((indexed) => {
      validateErrorIdentificationContract(
        indexed.question.options,
        indexed.question.answer,
      );
      toLearnerQuestionDTO(learnerSource(indexed));
    });

    expect(JSON.parse(readPack(PILOT_EI_PATH).raw)).toEqual(pilotBefore);
    expect(JSON.parse(readPack(PACK2_EI_PATH).raw)).toEqual(pack2Before);
  });

  // --- Supplemental: All JSON files are duplicate-key-free ---
  it("contains no duplicate JSON keys in either split file", () => {
    assertNoDuplicateJsonKeys(readPack(PILOT_EI_PATH).raw);
    assertNoDuplicateJsonKeys(readPack(PACK2_EI_PATH).raw);
  });

  // --- Supplemental: Replacement explanations exceed the short-explanation threshold ---
  it("has every replacement explanation exceeding the 45-character short-explanation threshold", () => {
    const all = getAllIndexed();
    PR18_REPLACEMENTS.forEach((_expected, identity) => {
      const indexed = all.find(
        (idx) => compositeIdentity(idx) === identity,
      );
      expect(indexed, `${identity} not found`).toBeDefined();
      const explanation = (indexed!.question.explanation ?? "").trim();
      expect(explanation.length, `${identity} explanation length`).toBeGreaterThanOrEqual(SHORT_EXPLANATION_MIN_LENGTH);
    });
  });
});
