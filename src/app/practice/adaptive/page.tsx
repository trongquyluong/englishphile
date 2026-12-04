import Link from "next/link";
import type { Prisma, SkillType } from "@prisma/client";
import { ArrowRight, SlidersHorizontal } from "lucide-react";
import { DifficultyBadge, SkillBadge } from "@/components/ui/Badges";
import { requireUser } from "@/lib/auth/session";
import { returnPath } from "@/lib/auth/return-destination";
import { getRecommendedProblemsForStudent, type RecommendedProblem } from "@/lib/analytics/recommendations";
import { skillLabels, skillOrder } from "@/lib/labels";
import { hasListeningContent, isListeningLearnerEnabled } from "@/lib/listening-learner-access";
import { prisma } from "@/lib/prisma";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function getParam(params: Record<string, string | string[] | undefined>, key: string) {
  const value = params[key];
  return typeof value === "string" ? value : undefined;
}

const focusLabels = {
  auto: "Tự động",
  weak: "Điểm yếu",
  wrong: "Ôn lỗi sai",
  challenge: "Thử thách nâng cao",
};

// Bound the safety scan while allowing later safe candidates to replace
// unsafe candidates before applying the visible result limit.
const SAFETY_SCAN_BATCH = 25;
const EXPLICIT_SAFETY_SCAN_LIMIT = 500;
const AUTO_CANDIDATE_SCAN_LIMIT = 100;
const QUESTION_SAFETY_LIMIT = 200;

function toAdaptiveProblem(problem: Omit<RecommendedProblem, "reason">, reason: string): RecommendedProblem {
  return {
    id: problem.id,
    title: problem.title,
    slug: problem.slug,
    skillType: problem.skillType,
    difficulty: problem.difficulty,
    problemTopics: problem.problemTopics,
    reason,
  };
}

export default async function AdaptivePracticePage({ searchParams }: PageProps) {
  const params = await searchParams;
  const user = await requireUser(returnPath("/practice/adaptive", params));
  const minutes = Number(getParam(params, "minutes") ?? 20);
  const focus = (getParam(params, "focus") ?? "auto") as keyof typeof focusLabels;
  const skill = getParam(params, "skill") as SkillType | undefined;
  const requested = Boolean(params.minutes || params.focus || params.skill);
  const take = Math.max(4, Math.min(14, Math.round(minutes / 5)));
  const listeningEnabled = isListeningLearnerEnabled();
  const explicitlyDisabled = !listeningEnabled && skill === "LISTENING";

  let problems: RecommendedProblem[] = [];
  let incompleteSearch = false;
  if (requested && !explicitlyDisabled && skill && skillOrder.includes(skill)) {
    const where: Prisma.ProblemWhereInput = {
      contentStatus: "PUBLISHED",
      skillType: skill,
      userStatuses: { none: { userId: user.id, status: "SOLVED" } },
    };
    const orderBy: Prisma.ProblemOrderByWithRelationInput[] = focus === "challenge" ? [{ difficulty: "desc" }, { orderIndex: "asc" }] : [{ difficulty: "asc" }, { orderIndex: "asc" }];
    if (listeningEnabled) {
      problems = await prisma.problem.findMany({ where, include: { problemTopics: { include: { topic: { select: { name: true, slug: true } } } } }, orderBy, take })
        .then((items) => items.map((problem) => ({ ...problem, reason: `Buổi luyện ${(focusLabels[focus] ?? focusLabels.auto).toLowerCase()} trong ${minutes} phút.` })));
    } else {
      const search = await prisma.$transaction(async (tx) => {
        const results: RecommendedProblem[] = [];
        let cursorId: string | undefined;
        let scanned = 0;
        let exhausted = false;
        let oversized = false;
        for (; scanned < EXPLICIT_SAFETY_SCAN_LIMIT && results.length < take;) {
          const batchSize = Math.min(SAFETY_SCAN_BATCH, EXPLICIT_SAFETY_SCAN_LIMIT - scanned);
          const items = await tx.problem.findMany({ where, include: { problemTopics: { include: { topic: { select: { name: true, slug: true } } } }, questions: { select: { skillType: true, type: true, metadata: true }, take: QUESTION_SAFETY_LIMIT + 1 } }, orderBy: [...orderBy, { id: "asc" }], take: batchSize, ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}) });
          scanned += items.length;
          for (const item of items) {
            if (item.questions.length > QUESTION_SAFETY_LIMIT) oversized = true;
            else if (!hasListeningContent(item, item.questions)) results.push(toAdaptiveProblem(item, `Buổi luyện ${(focusLabels[focus] ?? focusLabels.auto).toLowerCase()} trong ${minutes} phút.`));
            if (results.length === take) break;
          }
          if (items.length < batchSize) { exhausted = true; break; }
          cursorId = items[items.length - 1].id;
        }
        return { results, incomplete: results.length < take && (oversized || (!exhausted && scanned >= EXPLICIT_SAFETY_SCAN_LIMIT)) };
      }, { isolationLevel: "RepeatableRead" });
      problems = search.results;
      incompleteSearch = search.incomplete;
    }
  } else if (requested && !explicitlyDisabled) {
    const candidates = (await getRecommendedProblemsForStudent(user.id, listeningEnabled ? take : AUTO_CANDIDATE_SCAN_LIMIT)).slice(0, listeningEnabled ? take : AUTO_CANDIDATE_SCAN_LIMIT);
    if (listeningEnabled) {
      problems = candidates;
    } else {
      const search = await prisma.$transaction(async (tx) => {
        const results: RecommendedProblem[] = [];
        const seen = new Set<string>();
        let oversized = false;
        for (let offset = 0; offset < candidates.length && results.length < take; offset += SAFETY_SCAN_BATCH) {
          const batch = candidates.slice(offset, offset + SAFETY_SCAN_BATCH);
          const current = await tx.problem.findMany({ where: { id: { in: batch.map((item) => item.id) }, contentStatus: "PUBLISHED" }, include: { problemTopics: { include: { topic: { select: { name: true, slug: true } } } }, questions: { select: { skillType: true, type: true, metadata: true }, take: QUESTION_SAFETY_LIMIT + 1 } } });
          const safe = new Map(current.filter((item) => {
            if (item.questions.length > QUESTION_SAFETY_LIMIT) { oversized = true; return false; }
            return !hasListeningContent(item, item.questions);
          }).map((item) => [item.id, item]));
          for (const candidate of batch) {
            const item = safe.get(candidate.id);
            if (item && !seen.has(item.id)) {
              seen.add(item.id);
              results.push(toAdaptiveProblem(item, "Bài đã xuất bản phù hợp để bạn luyện tập."));
            }
            if (results.length === take) break;
          }
        }
        // A recommender source may itself return only an unsafe prefix. Scan a
        // bounded published, unsolved fallback under the same snapshot.
        let cursorId: string | undefined;
        let scanned = 0;
        let exhausted = false;
        for (; scanned < EXPLICIT_SAFETY_SCAN_LIMIT && results.length < take;) {
          const batchSize = Math.min(SAFETY_SCAN_BATCH, EXPLICIT_SAFETY_SCAN_LIMIT - scanned);
          const items = await tx.problem.findMany({
            where: { contentStatus: "PUBLISHED", userStatuses: { none: { userId: user.id, status: "SOLVED" } } },
            include: { problemTopics: { include: { topic: { select: { name: true, slug: true } } } }, questions: { select: { skillType: true, type: true, metadata: true }, take: QUESTION_SAFETY_LIMIT + 1 } },
            orderBy: [{ difficulty: "asc" }, { orderIndex: "asc" }, { id: "asc" }],
            take: batchSize,
            ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
          });
          scanned += items.length;
          for (const item of items) {
            if (item.questions.length > QUESTION_SAFETY_LIMIT) oversized = true;
            else if (!seen.has(item.id) && !hasListeningContent(item, item.questions)) {
              seen.add(item.id);
              results.push(toAdaptiveProblem(item, "Bài đã xuất bản phù hợp để bạn luyện tập."));
            }
            if (results.length === take) break;
          }
          if (items.length < batchSize) { exhausted = true; break; }
          cursorId = items[items.length - 1].id;
        }
        return {
          results,
          incomplete: results.length < take &&
            (oversized || candidates.length === AUTO_CANDIDATE_SCAN_LIMIT || (!exhausted && scanned >= EXPLICIT_SAFETY_SCAN_LIMIT)),
        };
      }, { isolationLevel: "RepeatableRead" });
      problems = search.results;
      incompleteSearch = search.incomplete;
    }
  }

  return (
    <div className="grid gap-6">
      <section className="surface-mint rounded-[2rem] p-6 sm:p-8">
        <div className="flex items-start gap-4">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-strong">
            <SlidersHorizontal className="size-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-accent">Luyện tập</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-balance">Tạo buổi luyện theo mục tiêu</h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-ink-soft">
              Chọn thời lượng và trọng tâm. Hệ thống chỉ đề xuất bài đã xuất bản và ưu tiên bài bạn chưa giải.
            </p>
          </div>
        </div>
      </section>

      <form className="surface grid gap-3 rounded-3xl p-5 md:grid-cols-4">
        <label className="grid gap-2 text-sm">
          <span className="font-semibold">Thời lượng</span>
          <select name="minutes" defaultValue={minutes} className="field min-h-11">
            {[10, 20, 30, 45].map((item) => <option key={item} value={item}>{item} phút</option>)}
          </select>
        </label>
        <label className="grid gap-2 text-sm">
          <span className="font-semibold">Trọng tâm</span>
          <select name="focus" defaultValue={focus} className="field min-h-11">
            {Object.entries(focusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="grid gap-2 text-sm">
          <span className="font-semibold">Kỹ năng</span>
          <select name="skill" defaultValue={skill ?? ""} className="field min-h-11">
            <option value="">Tự động chọn</option>
            {skillOrder.filter((item) => listeningEnabled || item !== "LISTENING").map((item) => <option key={item} value={item}>{skillLabels[item]}</option>)}
          </select>
        </label>
        <button className="btn btn-primary self-end">
          Tạo gợi ý
        </button>
      </form>

      {incompleteSearch && problems.length > 0 ? (
        <p role="status" className="surface rounded-xl p-4 text-sm text-ink-soft">
          Đã tìm thấy {problems.length}/{take} bài. Danh sách có thể chưa đầy đủ vì hệ thống chưa kiểm tra hết ngân hàng bài.
        </p>
      ) : null}
      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {problems.map((problem) => (
          <Link key={problem.id} href={`/problems/${problem.slug}`} className="surface surface-hover rounded-3xl p-6">
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-semibold text-balance">{problem.title}</h2>
              <DifficultyBadge difficulty={problem.difficulty} />
            </div>
            <div className="mt-3">
              <SkillBadge skill={problem.skillType} />
            </div>
            <p className="mt-3 text-sm leading-6 text-ink-soft">{problem.reason}</p>
            <div className="mt-4 flex items-center gap-2 text-sm font-semibold text-accent-strong">
              Mở bài <ArrowRight className="size-4" aria-hidden="true" />
            </div>
          </Link>
        ))}
        {!requested ? (
          <div className="surface rounded-3xl p-6 md:col-span-2 xl:col-span-3">
            <h2 className="text-xl font-semibold">Chọn cấu hình để tạo danh sách luyện</h2>
            <p className="mt-2 text-sm text-ink-soft">Bạn có thể để kỹ năng ở chế độ tự động nếu muốn luyện theo điểm yếu.</p>
          </div>
        ) : !problems.length ? (
          <div className="surface rounded-3xl p-6 md:col-span-2 xl:col-span-3">
            <h2 className="text-xl font-semibold">{incompleteSearch ? "Chưa kiểm tra hết ngân hàng bài" : "Chưa tìm thấy bài phù hợp"}</h2>
            <p className="mt-2 text-sm text-ink-soft">{incompleteSearch ? "Danh sách có thể chưa đầy đủ. Thử chọn kỹ năng khác hoặc thay đổi bộ lọc." : "Thử chọn kỹ năng khác hoặc giảm bộ lọc."}</p>
          </div>
        ) : null}
      </section>
    </div>
  );
}
