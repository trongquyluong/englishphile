import { Clock3 } from "lucide-react";
import { DifficultyBadge } from "@/components/ui/Badges";
import type { ClientProblem } from "@/lib/problem-types";
import {
  formatProblemDisplayTitle,
  getProblemDisplayTypeLabel,
  getPublicSourceAttribution,
} from "@/lib/problems/presentation";
import { formatPercent } from "@/lib/utils";

export function ProblemHeader({ problem }: { problem: ClientProblem }) {
  const displayTypeLabel = getProblemDisplayTypeLabel(problem.skillType, problem.questionType);
  const displayTitle = formatProblemDisplayTitle({
    title: problem.title,
    skillType: problem.skillType,
    questionType: problem.questionType,
    difficulty: problem.difficulty,
  });
  const publicSource = getPublicSourceAttribution(problem.sourceCollection);

  return (
    <header className="rounded-2xl border border-line bg-paper p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-2">
        <span
          role="status"
          className="inline-flex items-center rounded-md bg-accent-soft px-2 py-1 text-xs font-semibold text-accent-strong"
        >
          {displayTypeLabel}
        </span>
        <DifficultyBadge difficulty={problem.difficulty} />
      </div>
      <h1 className="mt-4 break-words font-serif text-2xl font-semibold tracking-tight sm:text-3xl">
        {displayTitle}
      </h1>
      <p className="mt-3 max-w-[65ch] text-sm leading-7 text-ink-soft">{problem.statement}</p>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-ink-soft">
        <span className="tabular-nums font-medium text-foreground">{problem.questions.length} câu</span>
        {problem.estimatedMinutes ? (
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Clock3 className="size-4" aria-hidden="true" />
            {problem.estimatedMinutes} phút
          </span>
        ) : null}
        {problem.acceptanceRate !== null ? (
          <span className="tabular-nums">Độ chính xác: {formatPercent(problem.acceptanceRate)}</span>
        ) : null}
      </div>
      {publicSource ? (
        <p className="mt-4 border-t border-line pt-3 text-xs text-ink-soft">
          Nguồn: <span className="font-medium text-foreground">{publicSource}</span>
        </p>
      ) : null}
    </header>
  );
}
