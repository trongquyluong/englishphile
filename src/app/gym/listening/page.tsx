import Link from "next/link";
import { Headphones, Radio, ScrollText } from "lucide-react";
import { listeningPracticeLevels, readListeningPracticeLevel } from "@/lib/questions/listening-contract";
import { DifficultyBadge } from "@/components/ui/Badges";
import { getCurrentUser } from "@/lib/auth/session";
import { hasCompletedDiagnostic } from "@/lib/diagnostic";
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";

export default async function GymListeningPage() {
  if (!isListeningLearnerEnabled()) notFound();
  const user = await getCurrentUser();
  const [problems, profile, diagnosticCompleted] = await Promise.all([
    prisma.problem.findMany({
      where: { contentStatus: "PUBLISHED", skillType: "LISTENING" },
      orderBy: [{ difficulty: "asc" }, { orderIndex: "asc" }],
      take: 36,
      include: {
        questions: {
          where: { contentStatus: "PUBLISHED" },
          select: { metadata: true },
          orderBy: { orderIndex: "asc" },
          take: 1,
        },
      },
    }),
    user ? prisma.userSkillProfile.findUnique({ where: { userId_skillType: { userId: user.id, skillType: "LISTENING" } } }) : Promise.resolve(null),
    user ? hasCompletedDiagnostic(user.id) : Promise.resolve(false),
  ]);

  return (
    <div className="grid gap-6">
      <section className="surface rounded-2xl p-6">
        <div className="flex items-start gap-4">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-strong">
            <Headphones className="size-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-accent">Gym / Listening</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-balance">
              {problems.length ? "Luyện nghe Listening" : "Listening Gym đang được chuẩn bị"}
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-ink-soft text-pretty">
              {problems.length
                ? "Chọn bài nghe, trả lời câu hỏi rồi xem lời giải và bản chép lời sau khi nộp bài."
                : "Các bài luyện sẽ xuất hiện tại đây sau khi được duyệt."}
            </p>
          </div>
        </div>
      </section>

      {user ? (
        <section className="surface rounded-2xl p-5">
          <h2 className="text-lg font-semibold">Trạng thái Listening</h2>
          <p className="mt-2 text-sm leading-6 text-ink-soft">
            {profile?.attempted
              ? `Bạn đã có ${profile.attempted} câu Listening trong hồ sơ.`
              : "Chưa có dữ liệu Listening. Phần nghe sẽ được luyện riêng trong Gym khi nội dung sẵn sàng."}
          </p>
        </section>
      ) : null}

      {problems.length ? (
        <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {problems.map((problem) => {
            const level = readListeningPracticeLevel(problem.questions[0]?.metadata);
            return (
            <Link key={problem.id} href={`/problems/${problem.slug}`} className="surface surface-hover rounded-2xl p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h2 lang={level ? "en" : undefined} className="font-semibold text-balance">{problem.title}</h2>
                {level ? <span className="shrink-0 text-xs font-medium text-ink-soft">{listeningPracticeLevels[level]}</span> : <DifficultyBadge difficulty={problem.difficulty} />}
              </div>
              <p lang={level ? "en" : undefined} className="mt-3 line-clamp-3 text-sm leading-6 text-ink-soft">{problem.statement}</p>
            </Link>
            );
          })}
        </section>
      ) : (
        <section className="surface rounded-2xl p-8 text-center">
          <Radio className="mx-auto size-9 text-accent" aria-hidden="true" />
          <h2 className="mt-4 text-2xl font-semibold tracking-tight">Chưa có bài nghe đã xuất bản</h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-ink-soft">
            Trong lúc chờ, bạn có thể luyện các kỹ năng khác trong Gym.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {!diagnosticCompleted ? (
              <Link href="/diagnostic" className="inline-flex min-h-10 items-center rounded-lg bg-foreground px-4 text-sm font-semibold text-background">
                Làm bài kiểm tra đầu vào
              </Link>
            ) : null}
            <Link
              href="/gym/use-of-english"
              className={
                diagnosticCompleted
                  ? "inline-flex min-h-10 items-center gap-2 rounded-lg bg-foreground px-4 text-sm font-semibold text-background"
                  : "inline-flex min-h-10 items-center gap-2 rounded-lg bg-panel-muted px-4 text-sm font-semibold"
              }
            >
              <ScrollText className="size-4" aria-hidden="true" />
              Luyện Use of English
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
