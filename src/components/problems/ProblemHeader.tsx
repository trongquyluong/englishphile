import { Clock3 } from "lucide-react";
import { DifficultyBadge, SkillBadge, SourceBadge, TopicTag } from "@/components/ui/Badges";
import type { ClientProblem } from "@/lib/problem-types";
import { questionTypeLabels } from "@/lib/labels";
import { formatPercent } from "@/lib/utils";

export function ProblemHeader({ problem }: { problem: ClientProblem }) {
  return (
    <header className="rounded-2xl border border-line bg-paper p-6">
      <div className="flex flex-wrap items-center gap-2">
        <SkillBadge skill={problem.skillType} />
        <DifficultyBadge difficulty={problem.difficulty} />
        <span className="rounded-lg bg-panel px-2.5 py-1 text-xs font-semibold text-ink-soft shadow-[inset_0_0_0_1px_var(--line)]">
          {questionTypeLabels[problem.questionType]}
        </span>
      </div>
      <h1 className="mt-4 font-serif text-2xl font-semibold tracking-tight sm:text-3xl">{problem.title}</h1>
      <p className="mt-3 max-w-[65ch] text-sm leading-7 text-ink-soft">{problem.statement}</p>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-ink-soft">
        <span className="tabular-nums font-medium text-foreground">{problem.questions.length} câu</span>
        {problem.estimatedMinutes ? (
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Clock3 className="size-4" aria-hidden="true" />
            {problem.estimatedMinutes} phút
          </span>
        ) : null}
        <span className="tabular-nums">Độ chính xác: {formatPercent(problem.acceptanceRate)}</span>
        <SourceBadge name={problem.sourceCollection?.name ?? "Manual"} />
      </div>
      {problem.problemTopics.length ? (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {problem.problemTopics.map(({ topic }) => (
            <TopicTag key={topic.slug} name={topic.name} />
          ))}
        </div>
      ) : null}
    </header>
  );
}
