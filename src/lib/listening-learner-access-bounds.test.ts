import { describe, expect, it } from "vitest";
import { hasListeningContent, hasListeningContest, isListeningLearnerEnabled } from "@/lib/listening-learner-access";

const problem = { skillType: "READING", questionType: "READING_MCQ" };
const question = (metadata: unknown) => ({ skillType: "READING", type: "READING_MCQ", metadata });
const classify = (metadata: unknown) => hasListeningContent(problem, [question(metadata)]);

function nested(depth: number, leaf: unknown): unknown {
  let result = leaf;
  for (let i = 0; i < depth; i += 1) result = { child: result };
  return result;
}

describe("bounded Listening metadata boundary", () => {
  it("keeps small JSON metadata without audio safe", () => {
    expect(classify(null)).toBe(false);
    expect(classify({ title: "Câu hỏi", info: [1, true, null, { difficulty: "B2" }] })).toBe(false);
    expect(classify(nested(32, null))).toBe(false);
  });

  it.each(["Audio_URL", "audio-src", "asset_ref", "TranscriptAdminOnly"])("recognizes the %s key", (key) => {
    expect(classify({ [key]: "present" })).toBe(true);
    expect(classify({ [key]: "" })).toBe(false);
    expect(classify({ [key]: null })).toBe(false);
  });

  it("recognizes an audio key at the deepest supported metadata level", () => {
    expect(classify(nested(31, { "audio-url": "present" }))).toBe(true);
  });

  it("fails closed without recursion overflow on very deep metadata", () => {
    expect(classify(nested(20_000, null))).toBe(true);
    expect(classify(nested(33, null))).toBe(true);
  });

  it("fails closed on wide objects, long arrays and excessive aggregate nodes", () => {
    expect(classify(Object.fromEntries(Array.from({ length: 257 }, (_, i) => [`k${i}`, null])))).toBe(true);
    expect(classify(Array.from({ length: 257 }, () => null))).toBe(true);
    expect(classify(Array.from({ length: 64 }, () => Array.from({ length: 64 }, () => null)))).toBe(true);
  });

  it("fails closed on excess UTF-8 key, value and aggregate string bytes", () => {
    expect(classify({ ["k".repeat(1025)]: null })).toBe(true);
    expect(classify({ value: "x".repeat(65_537) })).toBe(true);
    expect(classify({ value: "ế".repeat(22_000) })).toBe(true);
    expect(classify({ one: "a".repeat(40_000), two: "b".repeat(40_000) })).toBe(true);
  });

  it("fails closed on cycles and values that cannot be valid JSON", () => {
    const cyclic: { self?: unknown } = {};
    cyclic.self = cyclic;
    const sparse = new Array(2);
    expect(classify(cyclic)).toBe(true);
    for (const invalid of [undefined, NaN, Infinity, BigInt(1), Symbol("x"), () => null, new Date(), sparse, { value: undefined }]) {
      expect(classify(invalid)).toBe(true);
    }
  });

  it("rejects hidden properties, accessors and array extensions as non-JSON shapes", () => {
    const hidden = Object.defineProperty({}, "audio", { value: "present" });
    const accessor = Object.defineProperty({}, "safe", { enumerable: true, get: () => "ignored" });
    const extended = Object.defineProperty([], "audio", { value: "present" });
    expect(classify(hidden)).toBe(true);
    expect(classify(accessor)).toBe(true);
    expect(classify(extended)).toBe(true);
    expect(classify(new Proxy({}, { ownKeys: () => { throw new Error("invalid"); } }))).toBe(true);
  });

  it("rejects sparse problem and contest arrays and excess contest children", () => {
    expect(hasListeningContent(problem, new Array(1))).toBe(true);
    expect(hasListeningContest({ problems: new Array(1), sections: [] })).toBe(true);
    const section = { skillType: "READING", audioUrl: null, transcript: null, metadata: null, questions: [] };
    expect(hasListeningContest({ problems: [], sections: Array.from({ length: 201 }, () => section) })).toBe(true);
  });

  it("rejects array prototypes that spoof iteration to hide Listening content", () => {
    const spoof = <T>(values: T[]): T[] => {
      const prototype = Object.create(Array.prototype) as object;
      Object.defineProperty(prototype, "some", { value: () => false });
      Object.setPrototypeOf(values, prototype);
      return values;
    };
    const listeningQuestion = { skillType: "LISTENING", type: "LISTENING_MCQ", metadata: null };
    expect(hasListeningContent(problem, spoof([listeningQuestion]))).toBe(true);
    const listeningProblem = { problem: { ...problem, questions: [listeningQuestion] } };
    expect(hasListeningContest({ problems: spoof([listeningProblem]), sections: [] })).toBe(true);
    const listeningSection = { skillType: "LISTENING", audioUrl: null, transcript: null, metadata: null, questions: [] };
    expect(hasListeningContest({ problems: [], sections: spoof([listeningSection]) })).toBe(true);
    expect(classify(spoof([{ audio: "present" }]))).toBe(true);
  });

  it("rejects transparent proxy arrays that spoof methods or descriptors", () => {
    const spoofSome = <T>(values: T[]): T[] => new Proxy(values, {
      get(target, key, receiver) {
        if (key === "some") return () => false;
        return Reflect.get(target, key, receiver);
      },
    });
    const listeningQuestion = { skillType: "LISTENING", type: "LISTENING_MCQ", metadata: null };
    expect(hasListeningContent(problem, spoofSome([listeningQuestion]))).toBe(true);
    expect(hasListeningContest({ problems: spoofSome([{ problem: { ...problem, questions: [listeningQuestion] } }]), sections: [] })).toBe(true);
    expect(hasListeningContest({ problems: [], sections: spoofSome([{ skillType: "LISTENING", audioUrl: null, transcript: null, metadata: null, questions: [] }]) })).toBe(true);
    expect(hasListeningContest({ problems: [], sections: [{ skillType: "READING", audioUrl: null, transcript: null, metadata: null, questions: spoofSome([{ type: "LISTENING_MCQ", metadata: null }]) }] })).toBe(true);
    const descriptorSpoof = new Proxy([{ audio: "present" }], {
      getOwnPropertyDescriptor(target, key) {
        const descriptor = Reflect.getOwnPropertyDescriptor(target, key);
        return key === "0" && descriptor ? { ...descriptor, value: { safe: true } } : descriptor;
      },
    });
    expect(classify(descriptorSpoof)).toBe(true);
    expect(classify({ nested: descriptorSpoof })).toBe(true);
  });

  it("rejects nonthrowing object proxies that hide their metadata keys", () => {
    const hidden = new Proxy({ audio: "present" }, {
      ownKeys: () => [],
      getOwnPropertyDescriptor: () => undefined,
    });
    expect(classify(hidden)).toBe(true);
    const concealedQuestion = new Proxy({ skillType: "LISTENING", type: "LISTENING_MCQ", metadata: null }, {
      get(target, key, receiver) {
        if (key === "skillType") return "READING";
        if (key === "type") return "READING_MCQ";
        return Reflect.get(target, key, receiver);
      },
    });
    expect(hasListeningContent(problem, [concealedQuestion])).toBe(true);
    const concealedProblem = new Proxy({ skillType: "LISTENING", questionType: "LISTENING_MCQ" }, {
      get(target, key, receiver) {
        if (key === "skillType") return "READING";
        if (key === "questionType") return "READING_MCQ";
        return Reflect.get(target, key, receiver);
      },
    });
    expect(hasListeningContent(concealedProblem, [])).toBe(true);
  });

  it("fails closed on more than 200 question children without traversing an incomplete set", () => {
    expect(hasListeningContent(problem, Array.from({ length: 201 }, () => question(null)))).toBe(true);
    expect(hasListeningContent(problem, Array.from({ length: 200 }, () => question(null)))).toBe(false);
  });

  it("preserves explicit Listening problem and contest checks", () => {
    expect(hasListeningContent({ ...problem, skillType: "LISTENING" }, [])).toBe(true);
    const contest = { problems: [{ problem: { ...problem, questions: [question(null)] } }], sections: [] };
    expect(hasListeningContest(contest)).toBe(false);
    expect(hasListeningContest({ ...contest, sections: [{ skillType: "READING", audioUrl: null, transcript: null, metadata: { audio_path: "present" }, questions: [] }] })).toBe(true);
    expect(isListeningLearnerEnabled({ NODE_ENV: "test", LISTENING_LEARNER_ENABLED: "1" })).toBe(true);
    expect(isListeningLearnerEnabled({ NODE_ENV: "test", LISTENING_LEARNER_ENABLED: "0" })).toBe(false);
  });
});
