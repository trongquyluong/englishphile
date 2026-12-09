import type { ClientProblem } from "@/lib/problem-types";
import { formatProblemDisplayTitle } from "@/lib/problems/presentation";

export function ProblemHeader({ problem, questionCount = problem.questions.length }: { problem: ClientProblem; questionCount?: number }) {
  return (
    <header className="grid gap-2">
      <h1 className="break-words font-serif text-3xl font-semibold tracking-tight sm:text-4xl">
        {formatProblemDisplayTitle(problem)}
      </h1>
      <p className="text-sm text-ink-soft tabular-nums">
        {questionCount} câu
        {problem.estimatedMinutes ? " · " + problem.estimatedMinutes + " phút" : ""}
      </p>
    </header>
  );
}
