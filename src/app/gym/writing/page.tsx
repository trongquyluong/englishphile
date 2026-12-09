import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/session";
import { hsgWritingPrompts } from "@/lib/hsg-writing-catalog";
import { prisma } from "@/lib/prisma";
import { getWritingPromptBySlug } from "@/lib/writing-prompts";

const levels = ["THCS", "THPT"] as const;

export default async function GymWritingPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string }>;
}) {
  const [user, query] = await Promise.all([getCurrentUser(), searchParams]);
  const search = typeof query?.q === "string" ? query.q.trim().slice(0, 120) : "";
  const prompts = hsgWritingPrompts.filter(prompt =>
    !search || [prompt.title, prompt.formatLabel, prompt.level, prompt.statement]
      .some(value => value.toLocaleLowerCase("vi").includes(search.toLocaleLowerCase("vi"))),
  );
  const submissions = user ? await prisma.writingSubmission.findMany({
    where: { userId: user.id },
    select: { id: true, promptSlug: true, createdAt: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 50,
  }) : [];
  const attemptedSlugs = new Set(submissions.map(submission => submission.promptSlug));

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-8">
      <header className="grid gap-2">
        <h1 className="font-serif text-3xl font-semibold tracking-tight sm:text-4xl">Luyện viết HSG</h1>
        <p className="text-sm leading-6 text-ink-soft">Đề tự biên soạn cho THCS và THPT.</p>
      </header>
      <form method="get" className="flex flex-wrap items-end gap-2">
        <div className="grid min-w-0 flex-1 gap-1 sm:max-w-sm">
          <label htmlFor="writing-search" className="text-sm font-medium">Tìm đề viết</label>
          <input id="writing-search" name="q" defaultValue={search} maxLength={120} className="field min-h-11" />
        </div>
        <button className="btn btn-secondary" type="submit">Tìm</button>
        {search ? <Link className="btn btn-ghost" href="/gym/writing">Xóa tìm kiếm</Link> : null}
      </form>
      {levels.map(level => {
        const matches = prompts.filter(prompt => prompt.level === level);
        if (!matches.length) return null;
        return (
          <section key={level} aria-labelledby={"writing-level-" + level} className="grid gap-3">
            <h2 id={"writing-level-" + level} className="font-serif text-2xl font-semibold">{level}</h2>
            <ul className="divide-y divide-line rounded-xl border border-line bg-panel">
              {matches.map(prompt => (
                <li key={prompt.slug}>
                  <Link href={"/gym/writing/grader?prompt=" + encodeURIComponent(prompt.slug)}
                    className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-4 hover:bg-panel-muted sm:px-5">
                    <div className="min-w-0">
                      <p className="font-semibold">{prompt.title}</p>
                      <p className="mt-1 text-sm text-ink-soft">{prompt.formatLabel} · {prompt.targetWordCount}</p>
                    </div>
                    <span className="text-sm font-medium text-accent">{attemptedSlugs.has(prompt.slug) ? "Xem lại" : "Viết bài"}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {!prompts.length ? <p className="text-sm text-ink-soft">Không tìm thấy đề viết phù hợp.</p> : null}
      {submissions.length ? (
        <details className="rounded-xl border border-line bg-panel px-4 py-3">
          <summary className="cursor-pointer text-sm font-semibold text-accent">Bài viết đã lưu</summary>
          <ul className="mt-2 divide-y divide-line">
            {submissions.flatMap(submission => {
              const prompt = getWritingPromptBySlug(submission.promptSlug);
              return prompt ? [<li key={submission.id}>
                <Link className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm hover:underline"
                  href={"/gym/writing/grader?" + new URLSearchParams({ prompt: prompt.slug, writingSubmission: submission.id }) + "#writing-grade-result"}>
                  <span>{prompt.title}</span>
                  <time dateTime={submission.createdAt.toISOString()} className="text-ink-soft">{submission.createdAt.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</time>
                </Link>
              </li>] : [];
            })}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
