import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { getWritingPromptBySlug } from "@/lib/writing-prompts";
import { getContestProjection } from "@/lib/gym/contest-projection.server";
import { writingReviewHref } from "@/lib/writing-review";

export const metadata: Metadata = { title: "Bài viết đã lưu", robots: { index: false, follow: false } };

export default async function GymWritingHistoryPage() {
  const user = await requireUser("/gym/writing/history");
  const history = await prisma.writingSubmission.findMany({
    where: { userId: user.id },
    select: { id: true, promptSlug: true, createdAt: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 50,
  });
  const projected = history.some(item => item.promptSlug.startsWith("contest-writing:"))
    ? new Map((await getContestProjection()).writing.map(prompt => [prompt.slug, prompt])) : null;
  const entries = history.flatMap(({ id, promptSlug, createdAt }) => {
    const prompt = projected?.get(promptSlug) ?? getWritingPromptBySlug(promptSlug);
    return prompt ? [{ id, prompt, createdAt }] : [];
  });

  return (
    <section className="mx-auto grid w-full max-w-3xl gap-5">
      <header className="page-intro">
        <Link href="/gym/writing" prefetch={false} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-strong hover:underline">
          Quay lại kho luyện viết
        </Link>
        <h1 className="page-title">Bài viết đã lưu</h1>
      </header>
      {entries.length ? (
        <ul className="ruled-list bg-panel">
          {entries.map(({ id, prompt, createdAt }) => (
            <li key={id}>
              <Link href={writingReviewHref(prompt.slug, id)} prefetch={false}
                className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 text-sm hover:underline">
                <span className="min-w-0 break-words font-semibold">{prompt.sourceTitle ?? prompt.title}</span>
                <time dateTime={createdAt.toISOString()} className="text-ink-soft">
                  {createdAt.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}
                </time>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="empty-note text-sm">Bạn chưa có bài viết đã lưu.</p>}
    </section>
  );
}
