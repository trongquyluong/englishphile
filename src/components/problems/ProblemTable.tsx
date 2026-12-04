import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ContentStatusBadge, DifficultyBadge, SkillBadge, TopicTag } from "@/components/ui/Badges";
import { ProblemStatusIcon } from "@/components/problems/ProblemStatusIcon";
import type { ProblemListItem } from "@/lib/problem-types";
import { formatPercent } from "@/lib/utils";

export function ProblemTable({ problems, showProgress = true }: { problems: ProblemListItem[]; showProgress?: boolean }) {
  return (
    <div className="surface overflow-hidden rounded-2xl">
      <div className="hidden grid-cols-[36px_minmax(220px,1.5fr)_150px_92px_76px_84px_84px] gap-3 border-b border-line bg-paper px-4 py-3 text-xs font-semibold uppercase tracking-[0.06em] text-ink-soft lg:grid">
        <span className="sr-only">Trạng thái</span>
        <span>Bài luyện</span>
        <span>Kỹ năng</span>
        <span>Trình độ</span>
        <span>Số câu</span>
        <span>Độ đúng</span>
        <span className="sr-only">Thao tác</span>
      </div>
      <div className="divide-y divide-line">
        {problems.map((problem) => (
          <div
            key={problem.id}
            className="grid gap-3 px-4 py-3.5 transition-colors duration-150 hover:bg-panel-muted/50 lg:grid-cols-[36px_minmax(220px,1.5fr)_150px_92px_76px_84px_84px] lg:items-center"
          >
            <div className="flex items-start gap-2.5 lg:items-center">
              {showProgress ? <ProblemStatusIcon status={problem.status} /> : null}
              <div className="min-w-0 lg:hidden">
                <Link href={`/problems/${problem.slug}`} className="font-semibold tracking-tight text-foreground hover:text-accent-strong hover:underline underline-offset-4">
                  {problem.title}
                </Link>
                {problem.contentStatus && problem.contentStatus !== "PUBLISHED" ? (
                  <div className="mt-1.5">
                    <ContentStatusBadge status={problem.contentStatus} />
                  </div>
                ) : null}
              </div>
            </div>

            <div className="hidden min-w-0 lg:block">
              <Link href={`/problems/${problem.slug}`} className="font-semibold tracking-tight text-foreground hover:text-accent-strong hover:underline underline-offset-4">
                {problem.title}
              </Link>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                {problem.contentStatus && problem.contentStatus !== "PUBLISHED" ? (
                  <ContentStatusBadge status={problem.contentStatus} />
                ) : null}
                {problem.problemTopics.slice(0, 2).map(({ topic }) => (
                  <TopicTag key={topic.slug} name={topic.name} />
                ))}
                {problem.problemTopics.length > 2 ? (
                  <span className="text-xs text-ink-soft">+{problem.problemTopics.length - 2}</span>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 lg:block">
              <SkillBadge skill={problem.skillType} />
              <span className="lg:hidden">
                <DifficultyBadge difficulty={problem.difficulty} />
              </span>
              {typeof problem.questionCount === "number" ? (
                <span className="text-xs font-medium text-ink-soft tabular-nums lg:hidden">
                  {problem.questionCount} câu
                </span>
              ) : null}
            </div>

            <div className="hidden lg:block">
              <DifficultyBadge difficulty={problem.difficulty} />
            </div>

            <div className="hidden text-sm font-medium text-ink-soft tabular-nums lg:block">
              {typeof problem.questionCount === "number" ? `${problem.questionCount} câu` : "—"}
            </div>

            <div className="hidden text-sm font-medium text-ink-soft tabular-nums lg:block">
              {formatPercent(problem.acceptanceRate)}
            </div>

            <div className="flex items-center justify-between gap-2 lg:justify-end">
              <span className="text-xs text-ink-soft tabular-nums lg:hidden">
                Độ đúng: {formatPercent(problem.acceptanceRate)}
              </span>
              <Link
                href={`/problems/${problem.slug}`}
                className="inline-flex min-h-10 items-center gap-1 rounded-lg bg-accent-strong px-3.5 py-2 text-sm font-semibold text-on-accent transition-colors hover:bg-accent"
              >
                Làm
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
