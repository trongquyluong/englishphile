import { z } from "zod";
import { explanationQuestionId, savedReviewAccess } from "@/lib/explanations/contracts";
import { resolveExplanation } from "@/lib/explanations/resolve.server";
import { schoolLevel } from "@/lib/gym/contest-projection";
import { mistakeResponse, withMistakeUser } from "@/lib/mistakes/http.server";
import { loadMistakeSources } from "@/lib/mistakes/source.server";
import { toggleMistake } from "@/lib/mistakes/store.server";
import { readBoundedJson } from "@/lib/security/request-body";

const toggle = z.strictObject({ access: savedReviewAccess, questionId: explanationQuestionId, saved: z.boolean() });

export async function POST(request: Request) {
  return withMistakeUser(async userId => {
    const input = toggle.safeParse(await readBoundedJson(request, 2048).catch(() => null));
    if (!input.success) return mistakeResponse({ error: "Yêu cầu lưu câu hỏi chưa đúng định dạng." }, 400);
    const review = await resolveExplanation(input.data, userId);
    if (!review) return mistakeResponse({ error: "Câu hỏi chưa khả dụng trong lượt nộp này." }, 404);
    const sourceKind = input.data.access.kind === "gym" ? "GYM" : "CONTEST";
    const { paperSlug, sectionId, questionId } = review;
    const [source] = await loadMistakeSources([{ id: "", paperSlug, sectionId, questionId, sourceKind }]);
    if (!source) return mistakeResponse({ error: "Ngữ liệu của câu hỏi hiện chưa khả dụng." }, 404);
    await toggleMistake(userId, {
      paperSlug, sectionId, questionId, sourceKind, category: source.section.category, questionType: source.question.type,
      level: schoolLevel({ slug: paperSlug }, source.paper) ?? "OTHER", lastUserAnswer: null,
    }, input.data.saved);
    return mistakeResponse({ saved: input.data.saved });
  }, true);
}
