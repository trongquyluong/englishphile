import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { getWritingPromptBySlug } from "@/lib/writing-prompts";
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
  const entries = history.flatMap(({ id, promptSlug, createdAt }) => {
    const prompt = getWritingPromptBySlug(promptSlug);
    return prompt ? [{ id, prompt, createdAt }] : [];
  });

  return (
    <section className="mx-auto grid w-full max-w-3xl gap-5">
      <header>
        <Link href="/gym/writing" prefetch={false} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-strong hover:underline">
          Quay lại kho luyện viết
        </Link>
        <h1 className="font-serif text-3xl tracking-tight sm:text-4xl">Bài viết đã lưu</h1>
      </header>
      {entries.length ? (
        <ul className="divide-y divide-line rounded-lg border border-line bg-panel">
          {entries.map(({ id, prompt, createdAt }) => (
            <li key={id}>
              <Link href={writingReviewHref(prompt.slug, id)} prefetch={false}
                className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 text-sm hover:underline">
                <span className="min-w-0 break-words font-semibold">{prompt.title}</span>
                <time dateTime={createdAt.toISOString()} className="text-ink-soft">
                  {createdAt.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}
                </time>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="rounded-lg border border-line bg-panel p-5 text-sm text-ink-soft">Bạn chưa có bài viết đã lưu.</p>}
    </section>
  );
}
