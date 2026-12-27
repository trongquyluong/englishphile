import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { isInternalListeningExamSourceNote } from "../src/lib/questions/listening-contract";

const formats = {
  gap_fill: "GAP_FILLING",
  mcq: "MULTIPLE_CHOICE",
  true_false: "TRUE_FALSE",
  true_false_not_given: "TRUE_FALSE_NOT_GIVEN",
  matching: "MATCHING",
  short_answer: "SHORT_ANSWER",
} as const;

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const positive = z.number().int().positive();
const level = z.enum(["THCS", "THPT"]);
const typeName = z.enum(["gap_fill", "mcq", "true_false", "true_false_not_given", "matching", "short_answer"]);
const option = z.object({ label: z.string().min(1), text: z.string().min(1) });
const text = z.string().trim().min(1);
const audio = z.object({
  slug,
  level,
  taskType: typeName,
  title: text,
  audioFile: z.string().regex(/^audio\/[a-z0-9-]+\.mp3$/),
  audioSha256: z.string().regex(/^[a-f0-9]{64}$/),
  audioSizeBytes: positive,
  durationSeconds: z.number().positive(),
});
const exercise = audio.extend({
  topic: text,
  instruction: text,
  passage: text.optional(),
  transcript: z.string().min(1).optional(),
  matchingOptions: z.array(option).optional(),
  questions: z.array(z.object({
    number: positive,
    prompt: text.optional(),
    answer: text,
    acceptedAnswers: z.array(text).min(1).optional(),
    options: z.array(option).optional(),
    explanation: text.optional(),
  })).max(15),
});

type Wave = {
  number: number;
  exercises: number;
  thcs: number;
  questions: number;
  formats: number;
  minimumQuestions?: number;
  transcriptSlugs?: readonly string[];
  internalSourceLabel?: (sourceNote: string) => string;
};

function prepareExercise(item: z.infer<typeof exercise>, sourceNote: string, wave: Wave) {
  const isGap = item.taskType === "gap_fill";
  const isText = isGap || item.taskType === "short_answer";
  const isTruth = item.taskType === "true_false" || item.taskType === "true_false_not_given";
  const difficulty = item.level === "THCS" ? "B2" as const : "C1" as const;
  const type = isText ? "LISTENING_SHORT_ANSWER" as const : "LISTENING_MCQ" as const;
  const placeholders = [...(item.passage ?? "").matchAll(/\{\{(\d+)\}\}/g)].map(match => Number(match[1]));
  if (isGap && (placeholders.length !== item.questions.length || new Set(placeholders).size !== placeholders.length)) {
    throw new Error(`Số chỗ trống không khớp trong ${item.slug}.`);
  }
  const audio = {
    assetRef: `/media/listening/listening-wave${wave.number}/${item.slug}-v1.mp3`,
    availability: "AVAILABLE",
    mimeType: "audio/mpeg",
    byteLength: item.audioSizeBytes,
    durationMs: Math.round(item.durationSeconds * 1000),
  };
  const metadata = { listening: {
    version: 1,
    audio,
    unavailableBehavior: "BLOCK_PROBLEM",
    practiceLevel: item.level === "THCS" ? "LOWER_SECONDARY_ADVANCED" : "UPPER_SECONDARY_ADVANCED",
    practiceFormat: formats[item.taskType],
    internalExamSourceNote: wave.internalSourceLabel?.(sourceNote) ?? sourceNote,
    ...(wave.internalSourceLabel && { sourceNote }),
    ...(item.transcript && { transcript: {
      text: item.transcript,
      languageTag: "en",
      availabilityPolicy: "AFTER_SUBMISSION",
    } }),
  } };
  const questions = item.questions.map((question, index) => {
    const prompt = isGap && placeholders.includes(question.number) ? `Chỗ trống (${question.number})` : question.prompt;
    if (question.number !== index + 1 || !prompt) throw new Error(`Câu ${index + 1} không hợp lệ trong ${item.slug}.`);
    const originalOptions = item.taskType === "matching" ? item.matchingOptions : question.options;
    const options = originalOptions?.map(({ label, text }, optionIndex) => ({
      id: isTruth ? String.fromCharCode(65 + optionIndex) : label,
      text: isTruth ? text.toUpperCase() : text,
    }));
    const correctOptionId = options?.[originalOptions?.findIndex(({ label }) => label === question.answer) ?? -1]?.id;
    if (!isText && !correctOptionId) throw new Error(`Đáp án câu ${question.number} không có trong lựa chọn của ${item.slug}.`);
    const variants = [question.answer, ...(question.acceptedAnswers ?? [])];
    const variantKeys = variants.map(value => value.normalize("NFKC").toLocaleLowerCase("en"));
    const answer = isText ? { acceptedAnswers: variants.filter((_, i) => variantKeys.indexOf(variantKeys[i]) === i) } : { correctOptionId };
    return { type, skillType: "LISTENING" as const, difficulty, prompt, options, answer, explanation: question.explanation, metadata };
  });
  return {
    slug: item.slug,
    title: item.title,
    skillType: "LISTENING" as const,
    questionType: type,
    difficulty,
    statement: [item.instruction, item.passage?.replace(/\{\{(\d+)\}\}/g, "($1) ______")].filter(Boolean).join("\n\n"),
    topics: [item.level, item.topic],
    questions,
  };
}

export async function readListeningWave(input: string, wave: Wave) {
  const packFile = `listening-wave${wave.number}.json`;
  const pack = z.object({ exercises: z.array(exercise).length(wave.exercises) })
    .parse(JSON.parse(await readFile(path.join(input, packFile), "utf8")));
  const manifestItem = audio.extend({
    questionCount: positive,
    sourceNote: z.string().min(1).refine(note => isInternalListeningExamSourceNote(wave.internalSourceLabel?.(note) ?? note)),
    hasTranscript: z.boolean().optional(),
  });
  const manifest = z.object({ items: z.array(manifestItem).length(wave.exercises) })
    .parse(JSON.parse(await readFile(path.join(input, "manifest.json"), "utf8")));
  const bySlug = new Map(manifest.items.map(item => [item.slug, item]));
  if (bySlug.size !== wave.exercises || new Set(pack.exercises.map(item => item.slug)).size !== wave.exercises ||
      pack.exercises.some(item => item.questions.length < (wave.minimumQuestions ?? 5)) ||
      pack.exercises.filter(item => item.level === "THCS").length !== wave.thcs ||
      pack.exercises.reduce((count, item) => count + item.questions.length, 0) !== wave.questions ||
      new Set(pack.exercises.map(item => item.taskType)).size !== wave.formats) {
    throw new Error(`Số lượng hoặc phân loại bài trong Wave ${wave.number} không khớp.`);
  }
  const audioNames = (await readdir(path.join(input, "audio"))).filter(name => name.endsWith(".mp3"));
  if (audioNames.length !== wave.exercises) throw new Error(`Thư mục audio phải có ${wave.exercises} MP3.`);
  const assets = await Promise.all(pack.exercises.map(async item => {
    const expected = bySlug.get(item.slug);
    const hasTranscript = wave.transcriptSlugs?.includes(item.slug) ?? false;
    if (Boolean(item.transcript) !== hasTranscript || (wave.transcriptSlugs && expected?.hasTranscript !== hasTranscript)) {
      throw new Error(`Transcript không khớp manifest: ${item.slug}`);
    }
    const bytes = await readFile(path.join(input, item.audioFile));
    if (!expected || item.audioFile !== `audio/${item.slug}.mp3` || !audioNames.includes(path.basename(item.audioFile)) ||
        (Object.keys(audio.shape) as (keyof typeof audio.shape)[]).some(key => item[key] !== expected[key]) ||
        item.questions.length !== expected.questionCount || bytes.length !== expected.audioSizeBytes ||
        createHash("sha256").update(bytes).digest("hex") !== expected.audioSha256) {
      throw new Error(`Bài hoặc âm thanh không khớp manifest: ${item.slug}`);
    }
    return { slug: item.slug, bytes, sha256: expected.audioSha256, sourceNote: expected.sourceNote };
  }));
  const payload = {
    sourceCollection: { name: `Englishphile Listening Wave ${wave.number}`, sourceType: "JSON", originalFileName: packFile },
    problems: pack.exercises.map((item, index) => prepareExercise(item, assets[index].sourceNote, wave)),
  };
  return { payload, assets, exercises: pack.exercises };
}

export function runListeningWaveCli(caller: string, wave: Wave) {
  if (!process.argv[1] || pathToFileURL(path.resolve(process.argv[1])).href !== caller) return;
  prepareListeningWave(wave).catch(error => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}

async function prepareListeningWave(wave: Wave) {
  const [input, output] = process.argv.slice(2);
  if (!input || !output) throw new Error(`Cách dùng: tsx scripts/prepare-listening-wave${wave.number}.ts <thư mục đã giải nén> <JSON đầu ra>`);
  const { payload, assets } = await readListeningWave(input, wave);
  const assetDirectory = path.join(process.cwd(), "public", "media", "listening", `listening-wave${wave.number}`);
  await mkdir(assetDirectory, { recursive: true });
  await Promise.all(assets.map(asset => writeFile(path.join(assetDirectory, `${asset.slug}-v1.mp3`), asset.bytes)));
  await writeFile(output, JSON.stringify(payload, null, 2) + "\n", "utf8");
  console.log(`Đã chuẩn bị ${payload.problems.length} bài, ${assets.length} MP3 cho bước nhập Listening Wave ${wave.number}.`);
}
