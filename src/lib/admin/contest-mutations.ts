import { Prisma, type ContestStatus, type QuestionType, type SkillType } from "@prisma/client";
import { ADMIN_RESOURCE_UNAVAILABLE, lockContestForAdminMutation, TIMED_MOCK_MANIFEST_REQUIRED } from "@/lib/admin/mutation-locks";
import { requireContentAdminInTransaction } from "@/lib/auth/content-admin-transaction";
import { prisma } from "@/lib/prisma";
import {
  validateListeningMCQContract,
  validateListeningMetadata,
  validateListeningShortAnswerContract,
} from "@/lib/questions/listening-contract";

export type ContestSectionInput = {
  title: string;
  skillType: SkillType;
  orderIndex: number;
  instructions?: string | null;
  points?: number | null;
  audioUrl?: string | null;
  transcript?: string | null;
  passageText?: string | null;
  metadata?: Prisma.InputJsonValue | typeof Prisma.DbNull;
};

export type ContestQuestionInput = {
  orderIndex: number;
  type: QuestionType;
  prompt?: string | null;
  optionsJson: Prisma.InputJsonValue | typeof Prisma.DbNull;
  answerJson: Prisma.InputJsonValue | typeof Prisma.DbNull;
  points?: number | null;
  explanation?: string | null;
  rootWord?: string | null;
};

export type ContestMutationResult<T = undefined> =
  | { ok: true; contestId: string; value?: T }
  | { ok: false; message: string };

async function withLockedContest<T>(
  contestId: string,
  userId: string,
  operation: (tx: Prisma.TransactionClient) => Promise<T | null>,
): Promise<ContestMutationResult<T>> {
  return prisma.$transaction(async (tx) => {
    await requireContentAdminInTransaction(tx, userId);
    const contest = await lockContestForAdminMutation(tx, contestId);
    if (!contest) return { ok: false, message: ADMIN_RESOURCE_UNAVAILABLE };
    const value = await operation(tx);
    if (value === null) return { ok: false, message: ADMIN_RESOURCE_UNAVAILABLE };
    return { ok: true, contestId: contest.id, value };
  });
}

export function createContestSection(contestId: string, input: ContestSectionInput, userId: string) {
  return withLockedDraftContest(contestId, userId, async (tx) => {
    if (!(await canSaveContestSectionInput(tx, contestId, input))) return null;
    return tx.contestSection.create({ data: { contestId, ...input } });
  });
}

const DRAFT_CONTEST_MUTATION_REQUIRED = "Chỉ có thể sửa section và câu hỏi khi contest ở trạng thái bản nháp.";

async function withLockedDraftContest<T>(
  contestId: string,
  userId: string,
  operation: (tx: Prisma.TransactionClient) => Promise<T | null>,
): Promise<ContestMutationResult<T>> {
  return prisma.$transaction(async (tx) => {
    await requireContentAdminInTransaction(tx, userId);
    const contest = await lockContestForAdminMutation(tx, contestId);
    if (!contest) return { ok: false, message: ADMIN_RESOURCE_UNAVAILABLE };
    if (contest.hasTimedMock) return { ok: false, message: TIMED_MOCK_MANIFEST_REQUIRED };
    const state = await tx.contest.findUnique({ where: { id: contest.id }, select: { status: true } });
    if (state?.status !== "DRAFT") return { ok: false, message: DRAFT_CONTEST_MUTATION_REQUIRED };
    const value = await operation(tx);
    if (value === null) return { ok: false, message: ADMIN_RESOURCE_UNAVAILABLE };
    return { ok: true, contestId: contest.id, value };
  });
}

export function createContestSectionWithQuestions(
  contestId: string,
  input: ContestSectionInput,
  questions: Array<Omit<ContestQuestionInput, "optionsJson" | "answerJson">>,
  userId: string,
) {
  return withLockedDraftContest(contestId, userId, async (tx) => {
    if (!(await canSaveContestSectionInput(tx, contestId, input))) return null;
    const section = await tx.contestSection.create({ data: { contestId, ...input } });
    if (questions.length) {
      await tx.contestQuestion.createMany({
        data: questions.map((question) => ({ sectionId: section.id, ...question })),
      });
    }
    return section;
  });
}

export function updateContestSection(contestId: string, sectionId: string, input: ContestSectionInput, userId: string) {
  return withLockedDraftContest(contestId, userId, async (tx) => {
    if (!(await canSaveContestSectionInput(tx, contestId, input))) return null;
    const result = await tx.contestSection.updateMany({ where: { id: sectionId, contestId }, data: input });
    return result.count === 1 ? result : null;
  });
}

export function deleteContestSection(contestId: string, sectionId: string, userId: string) {
  return withLockedDraftContest(contestId, userId, async (tx) => {
    const result = await tx.contestSection.deleteMany({ where: { id: sectionId, contestId } });
    return result.count === 1 ? result : null;
  });
}

export function createContestQuestion(contestId: string, sectionId: string, input: ContestQuestionInput, userId: string) {
  return withLockedDraftContest(contestId, userId, async (tx) => {
    const section = await tx.contestSection.findFirst({ where: { id: sectionId, contestId }, select: { id: true } });
    if (!section) return null;
    return tx.contestQuestion.create({ data: { sectionId: section.id, ...input } });
  });
}

export function updateContestQuestion(contestId: string, questionId: string, input: ContestQuestionInput, userId: string) {
  return withLockedDraftContest(contestId, userId, async (tx) => {
    const result = await tx.contestQuestion.updateMany({
      where: { id: questionId, section: { contestId } },
      data: input,
    });
    return result.count === 1 ? result : null;
  });
}

export function deleteContestQuestion(contestId: string, questionId: string, userId: string) {
  return withLockedDraftContest(contestId, userId, async (tx) => {
    const result = await tx.contestQuestion.deleteMany({ where: { id: questionId, section: { contestId } } });
    return result.count === 1 ? result : null;
  });
}

function needsDraftListeningRepair(input: ContestSectionInput) {
  return input.skillType === "LISTENING" && validateListeningMetadata(input.metadata).length > 0;
}

async function canSaveContestSectionInput(
  tx: Prisma.TransactionClient,
  contestId: string,
  input: ContestSectionInput,
) {
  if (!needsDraftListeningRepair(input)) return true;
  const contest = await tx.contest.findUnique({ where: { id: contestId }, select: { status: true } });
  return contest?.status === "DRAFT";
}

export type ContestForPublish = Prisma.ContestGetPayload<{
  include: { sections: { include: { questions: true } } };
}>;

export type ContestValidationError = { field: string; message: string };

function ownDataValue(value: unknown, key: string): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  return descriptor && Object.hasOwn(descriptor, "value") ? descriptor.value : undefined;
}

function isOwnDataRecord(value: unknown, key: string) {
  const candidate = ownDataValue(value, key);
  return Boolean(candidate && typeof candidate === "object" && !Array.isArray(candidate));
}

function getValidatedListeningDescriptorIdentity(metadata: unknown) {
  const listening = ownDataValue(metadata, "listening");
  const audio = ownDataValue(listening, "audio");
  const transcript = ownDataValue(listening, "transcript");
  const attribution = ownDataValue(listening, "attribution");
  const rights = ownDataValue(listening, "rights");
  const assetRef = ownDataValue(audio, "assetRef");
  if (typeof assetRef !== "string") return null;

  return {
    assetRef,
    fingerprint: JSON.stringify([
      ownDataValue(listening, "version"),
      ownDataValue(listening, "partLabel"),
      assetRef,
      ownDataValue(audio, "availability"),
      ownDataValue(audio, "mimeType"),
      ownDataValue(audio, "byteLength"),
      ownDataValue(audio, "durationMs"),
      ownDataValue(transcript, "text"),
      ownDataValue(transcript, "languageTag"),
      ownDataValue(transcript, "availabilityPolicy"),
      ownDataValue(attribution, "displayText"),
      ownDataValue(rights, "classification"),
      ownDataValue(rights, "evidenceRef"),
      ownDataValue(listening, "unavailableBehavior"),
    ]),
  };
}

export function getContestPublishErrors(contest: ContestForPublish, now = new Date()): ContestValidationError[] {
  const errors: ContestValidationError[] = [];
  const listeningAssets = new Map<string, string>();
  if (!contest.title.trim()) errors.push({ field: "title", message: "Tiêu đề contest không được để trống." });
  if (!contest.sections.length) errors.push({ field: "sections", message: "Contest cần có ít nhất một section." });
  if (contest.durationMinutes !== null && contest.durationMinutes !== undefined && contest.durationMinutes <= 0) {
    errors.push({ field: "durationMinutes", message: "Thời lượng contest phải lớn hơn 0." });
  }
  if (contest.startsAt && contest.endsAt && contest.endsAt <= contest.startsAt) {
    errors.push({ field: "endsAt", message: "Thời gian kết thúc phải sau thời gian bắt đầu." });
  } else if (contest.endsAt && contest.endsAt <= now) {
    errors.push({ field: "endsAt", message: "Không thể xuất bản contest đã kết thúc." });
  }

  for (const section of contest.sections) {
    const sectionErrors: string[] = [];
    const hasListeningQuestions = section.questions.some(
      (question) => question.type === "LISTENING_MCQ" || question.type === "LISTENING_SHORT_ANSWER",
    );
    if (section.skillType === "LISTENING" || hasListeningQuestions) {
      if (
        !isOwnDataRecord(section.metadata, "listening")
        && (section.audioUrl?.trim() || section.transcript?.trim())
      ) {
        sectionErrors.push("Dữ liệu Listening cũ không phải bằng chứng xuất bản; hãy hoàn thiện metadata chuẩn.");
      }

      const metadataIssues = validateListeningMetadata(section.metadata);
      sectionErrors.push(...metadataIssues.map((candidate) => candidate.message));
      if (metadataIssues.length === 0) {
        const identity = getValidatedListeningDescriptorIdentity(section.metadata);
        if (identity) {
          const prior = listeningAssets.get(identity.assetRef);
          if (prior !== undefined && prior !== identity.fingerprint) {
            sectionErrors.push("Các section dùng cùng assetRef nhưng descriptor không đồng nhất.");
          } else {
            listeningAssets.set(identity.assetRef, identity.fingerprint);
          }
        }
      }
    }
    if (section.questions.length === 0 && section.skillType !== "WRITING") {
      sectionErrors.push(`Section "${section.title}" cần có ít nhất một câu hỏi.`);
    }
    for (let index = 0; index < section.questions.length; index += 1) {
      const question = section.questions[index];
      if (
        section.skillType === "LISTENING"
        && question.type !== "LISTENING_MCQ"
        && question.type !== "LISTENING_SHORT_ANSWER"
      ) {
        sectionErrors.push("Section Listening chỉ chấp nhận LISTENING_MCQ hoặc LISTENING_SHORT_ANSWER.");
      } else if (question.type === "LISTENING_MCQ") {
        const contract = validateListeningMCQContract(
          question.optionsJson,
          question.answerJson,
          section.metadata,
          question.prompt ?? undefined,
        );
        sectionErrors.push(...contract.issues
          .filter((candidate) => !candidate.path.startsWith("metadata."))
          .map((candidate) => `Câu hỏi ${index + 1}: ${candidate.message}`));
      } else if (question.type === "LISTENING_SHORT_ANSWER") {
        const contract = validateListeningShortAnswerContract(
          question.answerJson,
          section.metadata,
          question.prompt ?? undefined,
        );
        sectionErrors.push(...contract.issues
          .filter((candidate) => !candidate.path.startsWith("metadata."))
          .map((candidate) => `Câu hỏi ${index + 1}: ${candidate.message}`));
      } else {
        if (!question.prompt?.trim()) sectionErrors.push(`Câu hỏi ${index + 1} trong "${section.title}" chưa có nội dung (prompt).`);
        if (["MCQ", "GUIDED_CLOZE", "READING_MCQ"].includes(question.type) && !question.optionsJson) {
          sectionErrors.push(`Câu hỏi ${index + 1} trong "${section.title}" là trắc nghiệm nhưng chưa có options.`);
        }
        if (["MCQ", "GUIDED_CLOZE", "READING_MCQ", "SHORT_ANSWER", "OPEN_CLOZE", "WORD_FORMATION"].includes(question.type) && !question.answerJson) {
          sectionErrors.push(`Câu hỏi ${index + 1} trong "${section.title}" chưa có đáp án đúng.`);
        }
      }
    }
    if (sectionErrors.length) {
      const shown = sectionErrors.slice(0, 3);
      const hidden = sectionErrors.length - shown.length;
      errors.push({
        field: `section:${section.id}`,
        message: shown.join(" ") + (hidden > 0 ? ` (+${hidden} lỗi khác trong section này)` : ""),
      });
    }
  }
  return errors;
}

export async function publishContestAtomically(contestId: string, userId: string, now = new Date()) {
  return prisma.$transaction(async (tx): Promise<
    | { ok: true; contestId: string; status: Extract<ContestStatus, "SCHEDULED" | "LIVE"> }
    | { ok: false; message: string; validationErrors?: ContestValidationError[] }
  > => {
    await requireContentAdminInTransaction(tx, userId);
    const locked = await lockContestForAdminMutation(tx, contestId);
    if (!locked) return { ok: false, message: ADMIN_RESOURCE_UNAVAILABLE };
    if (locked.hasTimedMock) return { ok: false, message: TIMED_MOCK_MANIFEST_REQUIRED };
    const contest = await tx.contest.findUnique({
      where: { id: locked.id },
      include: { sections: { include: { questions: true }, orderBy: { orderIndex: "asc" } } },
    });
    if (!contest) return { ok: false, message: ADMIN_RESOURCE_UNAVAILABLE };
    const validationErrors = getContestPublishErrors(contest, now);
    if (validationErrors.length) {
      return { ok: false, message: "Contest chưa đủ điều kiện xuất bản.", validationErrors };
    }
    const status = contest.startsAt && contest.startsAt > now ? "SCHEDULED" : "LIVE";
    await tx.contest.update({ where: { id: locked.id }, data: { status } });
    return { ok: true, contestId: locked.id, status };
  });
}

export function archiveContestAtomically(contestId: string, userId: string) {
  return withLockedContest(contestId, userId, (tx) => tx.contest.update({ where: { id: contestId }, data: { status: "ARCHIVED" } }));
}
