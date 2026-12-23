import type { ExamPassage } from "@/components/exam/exam-questions";
import { questionNumber, splitRemovedParagraphs } from "@/components/exam/exam-questions";
import type { ReviewQuestion } from "@/components/exam/review-model";
import type { ContestPracticeGrade } from "@/lib/gym/contest-practice-grading.server";
import type { LearnerContestPractice } from "@/lib/gym/contest-projection";
import type { QuestionResultDTO } from "@/lib/dto/submission";
import type { SubmissionResultPayload } from "@/lib/problem-types";

export function contestPracticeWorkspace(practice: LearnerContestPractice) {
  const { section, format } = practice;
  const bank = section.sharedOptions;
  const sharedBankIsParagraphs = Boolean(format === "gappedText" && bank?.every(({ id, text }, index) =>
    id.toUpperCase() === String.fromCharCode(65 + index) && text.trim().length > 4,
  ));
  const questions: ReviewQuestion[] = section.questions.map((question, index) => ({
    id: question.id,
    number: question.number ?? questionNumber(question.prompt, index + 1),
    prompt: question.prompt,
    formatted: true,
    options: question.type === "choice" ? question.choices.map(({ id, text }) => ({
      id: id.toUpperCase(),
      text: sharedBankIsParagraphs || text.trim().toUpperCase() === id.toUpperCase() ? id.toUpperCase() : text,
    })) : undefined,
  }));

  const passages = new Map<string, ExamPassage>();
  function addPassage(text: string | undefined, ids: string[]) {
    const source = text?.trim();
    if (!source || !ids.length) return;
    const current = passages.get(source);
    if (current) current.questionIds = [...new Set([...current.questionIds, ...ids])];
    else passages.set(source, { text: source, questionIds: ids, formatted: true });
  }

  const main = [section.passage, section.supplementalPassage].filter(Boolean).join("\n\n");
  const allIds = questions.map(({ id }) => id);
  let placedBank = false;
  if (main) {
    const bankInPassage = splitRemovedParagraphs(main);
    const bindToMain = bankInPassage || (sharedBankIsParagraphs && /\[\d+\]/.test(main));
    const text = bindToMain && !bankInPassage
      ? main + "\n\nRemoved paragraphs:\n" + bank!.map(({ id, text }) => `${id.toUpperCase()}. ${text}`).join("\n\n")
      : main;
    addPassage(text, allIds);
    placedBank = Boolean(bindToMain);
  }
  for (const group of section.groups ?? []) {
    addPassage(group.passage, allIds.slice(group.first - 1, group.last));
  }
  for (const question of section.questions) {
    if (question.type === "choice") addPassage(question.material, [question.id]);
  }
  return { questions, passages: [...passages.values()], showSharedBank: Boolean(bank && !placedBank) };
}

export function contestPracticeReview(
  questions: ReviewQuestion[], grade: ContestPracticeGrade,
): SubmissionResultPayload {
  const answers: QuestionResultDTO[] = questions.flatMap(({ id }) => {
    const item = grade.items[id];
    if (!item) return [];
    const { accepted, answer, status } = item;
    const correctOptionId = accepted?.type === "choice" ? accepted.id.toUpperCase() : undefined;
    const correctOptionIds = accepted?.type === "choice" && accepted.acceptedKeys && accepted.acceptedKeys.length > 1
      ? accepted.acceptedKeys.map(id => id.toUpperCase()) : undefined;
    const correctAnswer = accepted?.type === "text" ? accepted.variants.join(" / ")
      : accepted?.type === "correction" ? accepted.pairs.map(({ line, mistake, correction }) =>
        [line === undefined ? null : `Dòng ${line}`, `${mistake} → ${correction}`].filter(Boolean).join(" · ")).join("\n")
        : correctOptionIds?.join(" / ") ?? correctOptionId;
    const studentAnswer = typeof answer === "string" ? answer
      : answer && "mistake" in answer ? [answer.line && `Dòng ${answer.line}`, answer.mistake, answer.correction].filter(Boolean).join(" → ")
        : status === "blank" ? null : undefined;
    const partial = status === "partial" ? "Đúng một phần" : null;
    const feedback = partial && item.points !== null
      ? `${partial} · ${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(item.points / grade.scale)} điểm.`
      : status === "unscored" ? "Câu này không tính điểm." : "";
    return [{
      questionId: id,
      isCorrect: status === "correct" ? true : status === "unscored" ? null : false,
      studentAnswer, correctOptionId, correctOptionIds, correctAnswer, explanation: item.explanation,
      feedback,
    }];
  });
  return { status: "ACCEPTED", score: grade.score, total: grade.max, answers, listeningTranscripts: [] };
}
