import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, ArrowUpRight, Snowflake } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { hasCompletedDiagnostic } from "@/lib/diagnostic";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";

import { christmasActive } from "@/lib/christmas";

export const metadata: Metadata = {
  title: "Trang chủ",
  description:
    "Ôn thi chuyên Anh và học sinh giỏi với bài kiểm tra đầu vào, kho bài luyện theo kỹ năng và đề có bấm giờ.",
};

const skills = [
  { href: "/gym/use-of-english", title: "Use of English", detail: "Ngữ pháp, từ vựng, cloze và viết lại câu" },
  { href: "/gym/reading", title: "Reading", detail: "Đọc hiểu, suy luận và từ vựng trong ngữ cảnh" },
  { href: "/gym/listening", title: "Listening", detail: "Nghe bản thu và kiểm tra hiểu bài" },
  { href: "/gym/writing", title: "Writing", detail: "Luyện viết theo đề và xem nhận xét" },
];

const studyLinks = [
  {
    href: "/vocabulary",
    title: "Học từ vựng B1–C2",
    detail: "Lật thẻ, ghép nghĩa và gõ lại từ hoặc cụm trong câu mới.",
  },
  {
    href: "/contests",
    title: "Làm đề có bấm giờ",
  },
  {
    href: "/wiki",
    title: "Đọc chiến thuật làm bài",
  },
];

const reviewLinks = [
  {
    href: "/wrong-questions",
    title: "Ôn lại câu sai",
  },
  {
    href: "/analytics",
    title: "Xem thống kê",
  },
];

export default async function Home() {
  const user = await getCurrentUser();
  const diagnosticCompleted = user ? await hasCompletedDiagnostic(user.id) : false;
  const availableSkills = isListeningLearnerEnabled()
    ? skills
    : skills.filter(({ href }) => href !== "/gym/listening");
  const studyOptions: Array<{ href: string; title: string; detail?: string }> = user ? [...studyLinks, ...reviewLinks] : studyLinks;

  return (
    <div className="pb-6">
      <section
        aria-labelledby="home-title"
        data-christmas={christmasActive() || undefined}
        className="home-winter christmas-surface relative grid gap-8 rounded-2xl border border-line bg-paper px-5 py-8 sm:px-8 sm:py-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-center lg:gap-12 lg:px-12 lg:py-14"
      >
        <div>
          <Snowflake className="christmas-mark absolute right-4 top-4 size-5 sm:right-6 sm:top-6" aria-hidden="true" />
          <p className="mb-4 text-sm font-semibold text-accent">
            Ôn thi Chuyên Anh và Học sinh giỏi
          </p>
          <h1
            id="home-title"
            className="max-w-2xl font-serif text-[clamp(2.6rem,6vw,4.75rem)] leading-[1.06] tracking-tight text-foreground"
          >
            {diagnosticCompleted ? "Luyện tiếp phần bạn cần cải thiện." : "Biết mình đang ở đâu. Luyện đúng phần còn yếu."}
          </h1>
          <p className="mt-5 max-w-[42ch] text-base leading-7 text-ink-soft sm:text-lg sm:leading-8">
            {diagnosticCompleted
              ? "Chọn kỹ năng trong Gym hoặc xem gợi ý dựa trên kết quả đầu vào và các bài bạn đã làm."
              : "Bắt đầu với bài kiểm tra đầu vào để biết trình độ và nhận gợi ý luyện tập theo từng kỹ năng."}
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link href={diagnosticCompleted ? "/recommendations" : "/diagnostic"} className="btn btn-primary rounded-lg">
              {diagnosticCompleted ? "Xem gợi ý luyện tập" : "Làm bài kiểm tra đầu vào"}
              <ArrowUpRight className="size-4 shrink-0" aria-hidden="true" />
            </Link>
            <Link href="/gym" className="inline-flex min-h-11 items-center gap-2 rounded-sm text-sm font-semibold text-accent-strong underline underline-offset-4">
              Vào Gym
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <section
          aria-labelledby="home-skills"
          className="min-w-0 rounded-xl bg-forest-panel px-4 pb-2 pt-5 text-on-forest sm:px-5 sm:pt-6"
        >
          <h2 id="home-skills" className="px-2 text-lg font-semibold">Chọn kỹ năng để luyện</h2>
          <ul className="mt-3 divide-y divide-on-forest/20">
            {availableSkills.map(({ href, title, detail }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md px-2 py-2.5 transition-colors hover:bg-on-forest/10 focus-visible:outline-on-forest sm:py-3.5"
                >
                  <span>
                    <span className="block text-sm font-semibold sm:text-base">{title}</span>
                    <span className="mt-1 block text-sm leading-6 text-on-forest/80">{detail}</span>
                  </span>
                  <ArrowUpRight className="size-4 shrink-0 text-on-forest/80 group-hover:text-on-forest" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </section>

      <section aria-labelledby="home-study" className="mt-9 grid gap-4 px-1 sm:mt-12 lg:grid-cols-[1fr_2fr] lg:gap-10 lg:px-3">
        <h2 id="home-study" className="font-serif text-3xl tracking-tight sm:text-4xl">
          Làm đề và ôn tập
        </h2>
        <ul className="divide-y divide-line border-y border-line">
          {studyOptions.map(({ href, title, detail }) => (
            <li key={href}>
              <Link href={href} className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-md px-2.5 py-2.5 transition-colors hover:bg-panel-muted sm:px-4 sm:py-4">
                <span>
                  <span className="block font-semibold underline-offset-4 group-hover:underline">{title}</span>
                  {detail ? <span className="mt-1 block text-sm leading-6 text-ink-soft">{detail}</span> : null}
                </span>
                <ArrowRight className="size-4 shrink-0 text-accent" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
