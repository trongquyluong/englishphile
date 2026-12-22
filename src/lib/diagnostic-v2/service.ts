import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { DiagnosticV2Attempt, Prisma } from "@prisma/client";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";
import { prisma } from "@/lib/prisma";
import { type ReviewerSlot } from "./feature";
import { conflict, invalid, missing, type LearnerInput, type PlayInput, type ReviewInput } from "./input";
import { pilotForm } from "./pilot";
import { allModules, currentModule, decisionsAgree, moduleReady, productiveOutcome, submitObjective, validObjectiveDraft, validTaskRatings } from "./scoring";
import { type Answers, type Band, type Form, type Outcome, type Progress, type Skill, type Status } from "./types";
import { evidenceNote, type LearnerView, type RecordingInfo } from "./view";

const RECORDING_DAYS = 30;
type AttemptState = Omit<DiagnosticV2Attempt, "form" | "progress"> & { form: Form; progress: Progress };
const inputJson = (value: Form | Progress | Outcome | Record<string, unknown>) => value as Prisma.InputJsonValue;
const state = (attempt: DiagnosticV2Attempt) => attempt as unknown as AttemptState;
const cleanProgress = (form: Form): Progress => ({ modules: form.kind === "objective" ? [form.stageOne.id] : [], answers: {}, evidence: [], plays: {} });
const recordingSelect = { taskId: true, expiresAt: true } as const;
const activeRecordings = (attemptId: string) => ({ attemptId, expiresAt: { gt: new Date() } });
const audioFailure = (reason: Outcome["reason"]): Outcome => ({ status: "INSUFFICIENT", reason });
const published = (skill: Skill) => skill !== "LISTENING" || isListeningLearnerEnabled();

async function ownedTx<T>(id: string, userId: string, action: (tx: Prisma.TransactionClient, attempt: AttemptState) => Promise<T>) {
  return prisma.$transaction(async tx => {
    const [row] = await tx.$queryRaw<DiagnosticV2Attempt[]>`SELECT * FROM "DiagnosticV2Attempt" WHERE "id" = ${id} AND "userId" = ${userId} FOR UPDATE`;
    if (!row || !published(row.skill)) throw missing();
    return action(tx, state(row));
  });
}

export async function startPilot(userId: string, skill: Skill, band?: Band) {
  if (!published(skill)) throw missing();
  const form = pilotForm(skill, band);
  if (form.publication !== "PUBLISHED") throw missing();
  const progress = cleanProgress(form);
  const ready = form.kind !== "objective" ||
    (moduleReady(form, form.stageOne) && form.stageOne.stimuli.length >= form.rules.minimumRouteSources);
  if (!ready) progress.outcome = { status: "INSUFFICIENT", reason: "thin-bank" };
  await prisma.diagnosticV2Attempt.createMany({
    skipDuplicates: true,
    data: [{ userId, skill, formVersion: form.version, form: inputJson(form), progress: inputJson(progress),
      status: ready ? "IN_PROGRESS" : "INSUFFICIENT" }],
  });
  return prisma.diagnosticV2Attempt.findUniqueOrThrow({
    where: { userId_skill: { userId, skill } },
    select: { id: true },
  });
}

export async function pilotIndex(userId: string) {
  const attempts = await prisma.diagnosticV2Attempt.findMany({
    where: { userId, ...(isListeningLearnerEnabled() ? {} : { skill: { not: "LISTENING" as const } }) },
    select: { id: true, skill: true, status: true, progress: true,
      recordings: { where: { expiresAt: { gt: new Date() } }, select: recordingSelect } },
  });
  return attempts.map(row => {
    const progress = row.progress as unknown as Progress;
    const expired = row.skill === "SPEAKING" && row.status === "PENDING" && row.recordings.length < 2;
    return { id: row.id, skill: row.skill, status: expired ? "RECORD_AGAIN" as const : row.status,
      outcome: expired ? audioFailure("expired") : progress.outcome,
      evidenceNote: row.status === "ESTIMATE" || row.status === "INSUFFICIENT" ? evidenceNote(progress) : undefined };
  });
}

export async function learnerView(userId: string, skill: Skill): Promise<LearnerView | null> {
  if (!published(skill)) return null;
  const raw = await prisma.diagnosticV2Attempt.findUnique({
    where: { userId_skill: { userId, skill } },
    include: { recordings: { where: { expiresAt: { gt: new Date() } }, select: recordingSelect } },
  });
  if (!raw) return null;
  const { id, revision, formVersion: version, form, progress, status } = state(raw);
  const recordings: RecordingInfo[] = raw.recordings.map(row => ({ taskId: row.taskId, expiresAt: row.expiresAt.toISOString() }));
  const expired = skill === "SPEAKING" && status === "PENDING" && recordings.length < 2;
  const view: LearnerView = { id, skill, version, revision, status: expired ? "RECORD_AGAIN" : status,
    outcome: expired ? audioFailure("expired") : progress.outcome, recordings,
    evidenceNote: status === "ESTIMATE" || status === "INSUFFICIENT" ? evidenceNote(progress) : undefined };
  if (form.kind === "productive") {
    view.band = form.band;
    view.tasks = form.tasks;
    if (skill === "WRITING") view.answers = progress.answers;
    return view;
  }
  const part = currentModule(form, progress);
  if (status === "IN_PROGRESS" && part) {
    view.answers = progress.answers;
    view.stage = { number: progress.modules.length, maxPlays: form.rules.maxPlays,
      sources: part.stimuli.map(source => ({ id: source.id, text: source.text, hasAudio: !!source.audio,
        plays: progress.plays[source.id]?.length ?? 0,
        questions: source.questions.map(({ id, prompt, options }) => ({ id, prompt, options })) })) };
  }
  if (status === "ESTIMATE" || status === "INSUFFICIENT") {
    const checked = new Map(progress.evidence.map(item => [item.id, item.correct]));
    view.review = allModules(form).filter(candidate => progress.modules.includes(candidate.id)).flatMap(candidate =>
      candidate.stimuli.filter(source => source.questions.every(question => checked.has(question.id))).map(({ id, source, questions }) => ({
        id, credit: source?.credit, source: source?.page, license: source?.license, transcript: source?.transcript,
        answers: questions.map(question => ({ id: question.id, prompt: question.prompt, correct: checked.get(question.id)!,
          answer: question.options[question.key], rationale: question.rationale })),
      })));
  }
  return view;
}

function writeProgress(attempt: AttemptState, answers: Answers, complete: boolean) {
  if (attempt.form.kind !== "productive" || attempt.skill !== "WRITING") throw invalid();
  const allowed = new Set(attempt.form.tasks.map(task => task.id));
  if (Object.keys(answers).some(id => !allowed.has(id))) throw invalid();
  if (complete && [...allowed].some(id => !answers[id]?.trim())) throw invalid("Hãy trả lời cả hai nhiệm vụ.");
  return { ...attempt.progress, answers };
}

export async function updatePilot(userId: string, request: LearnerInput) {
  if (request.operation === "start") return startPilot(userId, request.skill, request.band);
  return ownedTx(request.id, userId, async (tx, attempt) => {
    const { id, form, status } = attempt;
    if (attempt.lastMutation === request.mutationId) return { id };
    if (attempt.revision !== request.revision) throw conflict();

    let progress = attempt.progress;
    let next: Status = status;
    let round = attempt.round;

    switch (request.operation) {
      case "skip":
        if (status !== "IN_PROGRESS" && status !== "RECORD_AGAIN" &&
          !(form.skill === "SPEAKING" && status === "PENDING" &&
            await tx.diagnosticV2Recording.count({ where: activeRecordings(id) }) < form.tasks.length)) throw conflict();
        await tx.diagnosticV2Recording.deleteMany({ where: { attemptId: id } });
        progress = { ...progress };
        delete progress.outcome;
        delete progress.reviewDecision;
        next = "SKIPPED";
        break;
      case "resume":
        if (status !== "SKIPPED") throw conflict();
        next = "IN_PROGRESS";
        progress = { ...progress };
        delete progress.outcome;
        break;
      case "delete-recordings":
        if (form.skill !== "SPEAKING") throw missing();
        await tx.diagnosticV2Recording.deleteMany({ where: { attemptId: id } });
        if (status === "PENDING" || status === "RECORD_AGAIN") {
          next = "RECORD_AGAIN";
          progress = { ...progress, outcome: audioFailure("deleted") };
        }
        break;
      case "save":
      case "submit":
        if (form.kind === "objective") {
          if (status !== "IN_PROGRESS") throw conflict();
          const part = currentModule(form, progress);
          if (!part || !validObjectiveDraft(part, request.answers)) throw invalid();
          if (request.operation === "save") {
            const previous = Object.fromEntries(Object.entries(progress.answers).filter(([key]) =>
              !part.stimuli.some(source => source.questions.some(question => question.id === key))));
            progress = { ...progress, answers: { ...previous, ...request.answers } };
          } else {
            const scored = submitObjective(form, progress, request.answers);
            if (!scored) throw invalid("Hãy nghe các bản ghi (nếu có) và trả lời đủ câu trước khi nộp.");
            progress = scored;
            next = scored.outcome?.status ?? status;
          }
        } else if (form.skill === "WRITING") {
          if (status !== "IN_PROGRESS") throw conflict();
          progress = writeProgress(attempt, request.answers, request.operation === "submit");
          if (request.operation === "submit") {
            round++;
            next = "PENDING";
          }
        } else {
          if (status !== "IN_PROGRESS" && status !== "RECORD_AGAIN" && status !== "PENDING") throw conflict();
          if (request.operation !== "submit" || Object.keys(request.answers).length) throw invalid();
          const count = await tx.diagnosticV2Recording.count({ where: activeRecordings(id) });
          if (count !== form.tasks.length) throw invalid("Hãy lưu bản ghi còn hạn cho cả hai nhiệm vụ.");
          if (status === "PENDING") return { id };
          progress = { ...progress };
          delete progress.outcome;
          round++;
          next = "PENDING";
        }
        break;
    }

    await tx.diagnosticV2Attempt.update({
      where: { id }, data: { status: next, progress: inputJson(progress), round,
        lastMutation: request.mutationId, revision: { increment: 1 } },
    });
    return { id };
  });
}

const privateAudio = new Set(["voa-welcome-v1.mp3", "voa-house-v1.mp3", "voa-gym-v1.mp3", "voa-friday-v1.mp3"]);
const publicAudio = new Set(["continue-a-conversation-v1.mp3", "living-science-exhibit-v1.mp3"]);
export function pilotAudioPath(filename: string) {
  if (privateAudio.has(filename)) return path.join(process.cwd(), "src/lib/diagnostic-v2/pilot/audio", filename);
  if (publicAudio.has(filename)) return path.join(process.cwd(), "public/media/listening/phase2-listening-pilot-001", filename);
  throw missing();
}

export async function playPilot(userId: string, { id, sourceId, playId }: PlayInput) {
  return ownedTx(id, userId, async (tx, { form, progress, status }) => {
    if (form.kind !== "objective" || form.skill !== "LISTENING" || status !== "IN_PROGRESS") throw missing();
    const source = currentModule(form, progress)?.stimuli.find(row => row.id === sourceId);
    if (!source?.audio) throw missing();
    const plays = progress.plays[sourceId] ?? [];
    if (!plays.includes(playId) && plays.length >= form.rules.maxPlays) throw invalid("Bạn đã dùng hết lượt phát.");
    // A missing asset does not consume a play. Lost responses can retry the same playId.
    const audio = await readFile(pilotAudioPath(source.audio));
    if (!plays.includes(playId)) {
      await tx.diagnosticV2Attempt.update({ where: { id }, data: {
        progress: inputJson({ ...progress, plays: { ...progress.plays, [sourceId]: [...plays, playId] } }),
      } });
    }
    return audio;
  });
}

export async function saveRecording(userId: string, id: string, taskId: string,
  upload: { revision: number; uploadId: string; audio: Uint8Array<ArrayBuffer>; mimeType: string }) {
  return ownedTx(id, userId, async (tx, attempt) => {
    const { form, status } = attempt;
    if (form.kind !== "productive" || form.skill !== "SPEAKING" || !form.tasks.some(task => task.id === taskId)) throw missing();
    const key = { attemptId: id, taskId };
    const previous = await tx.diagnosticV2Recording.findUnique({
      where: { attemptId_taskId: key }, select: { uploadId: true, expiresAt: true },
    });
    if (previous?.uploadId === upload.uploadId && previous.expiresAt > new Date()) return { id };
    if (upload.revision !== attempt.revision) throw conflict();
    const expired = status === "PENDING" &&
      await tx.diagnosticV2Recording.count({ where: activeRecordings(id) }) < form.tasks.length;
    if (status !== "IN_PROGRESS" && status !== "RECORD_AGAIN" && !expired) throw conflict();
    if (expired) await tx.diagnosticV2Recording.deleteMany({ where: { attemptId: id } });

    const value = { uploadId: upload.uploadId, audio: upload.audio, mimeType: upload.mimeType,
      expiresAt: new Date(Date.now() + RECORDING_DAYS * 86400_000) };
    await tx.diagnosticV2Recording.upsert({
      where: { attemptId_taskId: key }, create: { ...key, ...value }, update: value,
    });
    await tx.diagnosticV2Attempt.update({ where: { id }, data: { revision: { increment: 1 },
      ...(expired ? { status: "RECORD_AGAIN" as const, progress: inputJson({ ...attempt.progress, outcome: audioFailure("expired") }) } : {}) } });
    return { id };
  });
}

export async function getRecording(userId: string, reviewer: ReviewerSlot | null, id: string, taskId: string) {
  if (reviewer === "ADJUDICATOR" && !(await reviewDetail(id, userId, reviewer))) reviewer = null;
  return prisma.diagnosticV2Recording.findFirst({
    where: { ...activeRecordings(id), taskId, attempt: { skill: "SPEAKING", OR: [
      { userId }, ...(reviewer ? [{ status: "PENDING" as const }] : []),
    ] } },
    select: { mimeType: true, audio: true },
  });
}

export async function reviewQueue(reviewerId: string) {
  return prisma.diagnosticV2Attempt.findMany({
    where: { status: "PENDING", skill: { in: ["SPEAKING", "WRITING"] }, userId: { not: reviewerId } },
    orderBy: [{ updatedAt: "asc" }, { id: "asc" }], take: 100,
    select: { id: true, skill: true, round: true, updatedAt: true, reviews: { select: { slot: true, round: true, outcome: true } },
      recordings: { where: { expiresAt: { gt: new Date() } }, select: { taskId: true } } },
  });
}

export async function reviewDetail(id: string, reviewerId: string, slot: ReviewerSlot) {
  const row = await prisma.diagnosticV2Attempt.findFirst({
    where: { id, status: "PENDING", userId: { not: reviewerId }, skill: { in: ["SPEAKING", "WRITING"] } },
    include: { reviews: true, recordings: { where: { expiresAt: { gt: new Date() } }, select: recordingSelect } },
  });
  if (!row) return null;
  const { form, progress, round } = state(row);
  if (form.kind !== "productive" || (form.skill === "SPEAKING" && row.recordings.length !== form.tasks.length)) return null;
  const reviews = row.reviews.filter(mark => mark.round === round);
  const eligible = slot !== "ADJUDICATOR" || (reviews.length === 2 &&
    !decisionsAgree(reviews[0].outcome as unknown as Outcome, reviews[1].outcome as unknown as Outcome));
  if (!eligible) return null;
  return { id, form, round, answers: progress.answers, canScore: !reviews.some(mark => mark.slot === slot),
    otherReviews: slot === "ADJUDICATOR" ? reviews.map(mark => ({
      slot: mark.slot, rationale: mark.rationale, ratings: mark.ratings, outcome: mark.outcome as unknown as Outcome,
    })) : [] };
}

export async function submitReview(userId: string, slot: ReviewerSlot, request: ReviewInput) {
  return prisma.$transaction(async tx => {
    const [raw] = await tx.$queryRaw<DiagnosticV2Attempt[]>`SELECT * FROM "DiagnosticV2Attempt" WHERE "id" = ${request.id} AND "userId" <> ${userId} FOR UPDATE`;
    if (!raw) throw missing();
    const attempt = state(raw);
    const { id, round, form, progress } = attempt;
    if (round !== request.round || form.kind !== "productive") throw conflict();
    const reviews = await tx.diagnosticV2Review.findMany({ where: { attemptId: id, round } });
    const earlier = reviews.find(mark => mark.slot === slot || mark.reviewerId === userId);
    if (earlier?.mutationId === request.mutationId && earlier.reviewerId === userId) return { id };
    if (earlier || attempt.status !== "PENDING") throw conflict();
    if (form.skill === "SPEAKING" &&
      await tx.diagnosticV2Recording.count({ where: activeRecordings(id) }) !== form.tasks.length) throw conflict();

    const other = reviews[0]?.outcome as unknown as Outcome | undefined;
    if (slot === "ADJUDICATOR" && (reviews.length !== 2 || !other ||
      decisionsAgree(other, reviews[1].outcome as unknown as Outcome))) throw missing();

    let outcome: Outcome;
    if (request.audioIssue && form.skill === "SPEAKING") {
      outcome = audioFailure("audio");
    } else if (request.insufficientEvidence) {
      outcome = { status: "INSUFFICIENT", reason: "limited-task" };
    } else if (!request.audioIssue && request.ratings && validTaskRatings(form, request.ratings)) {
      outcome = productiveOutcome(form, request.ratings);
    } else {
      throw invalid("Hãy điền đủ tiêu chí cho cả hai nhiệm vụ.");
    }

    await tx.diagnosticV2Review.create({ data: {
      attemptId: id, round, slot, reviewerId: userId, mutationId: request.mutationId,
      ratings: inputJson(request.audioIssue || request.insufficientEvidence ? {} : request.ratings!),
      outcome: inputJson(outcome), rationale: request.rationale,
    } });
    const agreed = other && decisionsAgree(other, outcome);
    if (slot === "ADJUDICATOR" || agreed) {
      if (outcome.reason === "audio") await tx.diagnosticV2Recording.deleteMany({ where: { attemptId: id } });
      await tx.diagnosticV2Attempt.update({ where: { id }, data: { status: outcome.reason === "audio" ? "RECORD_AGAIN" : outcome.status,
        progress: inputJson({ ...progress, outcome, reviewDecision: slot === "ADJUDICATOR" ? "ADJUDICATED" : "AGREEMENT" }),
        revision: { increment: 1 } } });
    }
    return { id };
  });
}
