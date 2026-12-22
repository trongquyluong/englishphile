import "server-only";
import type { Prisma } from "@prisma/client";
import { hasListeningContent, isListeningLearnerEnabled } from "@/lib/listening-learner-access";
import { prisma } from "@/lib/prisma";
import { skillLabels, type Outcome, type Skill } from "./types";

const gymLinks = { LISTENING: "/gym/listening", READING: "/gym/reading", WRITING: "/gym/writing" } as const;

export async function pilotPractice(userId: string, skill: Skill, outcome?: Outcome) {
  if (skill === "SPEAKING") return { note: "Gym chưa có kho bài Nói. Bạn có thể tự thu một đoạn mới rồi nghe lại để kiểm tra độ rõ và mạch ý." };
  if (skill === "LISTENING" && !isListeningLearnerEnabled()) return { note: "Phần Nghe đang tạm tắt." };
  const practice = { href: gymLinks[skill], title: `Mở bài luyện ${skillLabels[skill]}` };
  const level = outcome?.low;
  if (outcome?.status !== "ESTIMATE" || !level) return { ...practice, note: "Bạn có thể chọn bài luyện theo kỹ năng trong Gym." };

  const where: Prisma.ProblemWhereInput = {
    skillType: skill, contentStatus: "PUBLISHED", diagnosticV2Level: { is: { level } },
    submissions: { none: { userId } }, userStatuses: { none: { userId, status: { not: "NOT_ATTEMPTED" } } },
    questions: { some: { contentStatus: "PUBLISHED" } },
  };
  const candidates = await prisma.problem.findMany({
    where, orderBy: [{ orderIndex: "asc" }, { id: "asc" }], take: 30,
    select: { id: true, slug: true, title: true, skillType: true, questionType: true,
      questions: { select: { skillType: true, type: true, metadata: true } } },
  });
  const match = candidates.find(row => isListeningLearnerEnabled() ||
    !hasListeningContent(row, row.questions));
  if (match) return {
    href: `/problems/${match.slug}`, title: match.title, note: `Bài ${skillLabels[skill]} ${level}, bạn chưa làm.`,
  };
  return { ...practice, note: `Chưa có bài ${skillLabels[skill]} ${level} đã duyệt và chưa làm. Bạn có thể mở mục cùng kỹ năng trong Gym.` };
}
