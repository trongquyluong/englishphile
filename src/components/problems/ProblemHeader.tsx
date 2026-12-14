import type { ClientProblem } from "@/lib/problem-types";
import { listeningPracticeLevels } from "@/lib/questions/listening-contract";
import { formatProblemDisplayTitle } from "@/lib/problems/presentation";

export function ProblemHeader({ problem, questionCount = problem.questions.length, compact = false, displayTitle }: { problem: ClientProblem; questionCount?: number; compact?: boolean; displayTitle?: string }) {
  const listening = problem.skillType === "LISTENING"
    ? problem.questions.find(({ listeningPresentation }) => listeningPresentation?.state === "READY" && listeningPresentation.practiceLevel)?.listeningPresentation
    : null;
  const level = listening?.state === "READY" ? listening.practiceLevel : undefined;

  return (
    <header className="grid gap-2">
      <h1 lang={level ? "en" : undefined} className="break-words font-serif text-3xl font-semibold tracking-tight sm:text-4xl">
        {displayTitle ?? formatProblemDisplayTitle(problem)}
      </h1>
      {compact && level ? <p className="text-xs font-medium text-ink-soft">{listeningPracticeLevels[level]}</p> : null}
      {compact ? null : <p className="text-sm text-ink-soft tabular-nums">
        {questionCount} câu
        {problem.estimatedMinutes ? " · " + problem.estimatedMinutes + " phút" : ""}
      </p>}
    </header>
  );
}
