import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, ArrowUpRight, BookOpen, Check, Headphones, PenLine, WholeWord } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { hasCompletedDiagnostic } from "@/lib/diagnostic";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";
import { getWikiArticles } from "@/lib/wiki-content";

const description = "Ôn Chuyên Anh và HSG cho THCS, THPT. Luyện từng dạng trong Gym, làm đề theo giờ và đọc cách giải trong Wiki.";

export const metadata: Metadata = {
  title: { absolute: "Englishphile – Luyện thi Chuyên Anh và HSG" },
  description,
};

const skills = [
  { href: "/gym/use-of-english", title: "Use of English", detail: "Word Formation, cloze và viết lại câu.", Icon: WholeWord },
  { href: "/gym/reading", title: "Reading", detail: "Tìm ý chính, suy luận và đối chiếu thông tin.", Icon: BookOpen },
  { href: "/gym/listening", title: "Listening", detail: "Nghe bản thu rồi điền từ hoặc chọn đáp án.", Icon: Headphones },
  { href: "/gym/writing", title: "Writing", detail: "Viết thư, bài luận và xem nhận xét.", Icon: PenLine },
];

const featuredSlugs = ["cach-lam-word-formation", "cach-lam-cloze-test-open-cloze-guided-cloze", "cach-viet-letter-hsg-thcs"];
const textLink = "inline-flex min-h-11 items-center gap-2 font-semibold text-accent-strong underline decoration-accent/40 underline-offset-4 hover:decoration-current";

function AnswerSheet() {
  return (
    <div aria-hidden="true" className="relative mx-auto hidden h-64 w-64 items-center justify-center sm:flex lg:h-80 lg:w-80">
      <div className="absolute inset-5 rotate-[-13deg] rounded-md border border-accent/25 bg-accent-soft" />
      <div className="relative grid h-[85%] w-[75%] rotate-[9deg] content-center gap-4 rounded-md border border-line bg-paper px-7 shadow-xl">
        <div className="h-2 w-3/5 rounded-full bg-accent/65" />
        <div className="h-px bg-line" />
        {[1, 3, 2].map((picked, row) => (
          <div key={picked} className="flex items-center justify-between gap-2">
            <span className="font-mono text-sm text-ink-soft">{row + 1}.</span>
            {["A", "B", "C", "D"].map((letter, index) => (
              <span key={letter} className={index === picked ? "grid size-7 place-items-center rounded-full bg-accent text-paper" : "grid size-7 place-items-center rounded-full border border-line font-mono text-xs text-ink-soft"}>
                {index === picked ? <Check className="size-4" /> : letter}
              </span>
            ))}
          </div>
        ))}
        <div className="h-px bg-line" />
      </div>
    </div>
  );
}

export default async function Home() {
  const user = await getCurrentUser();
  const diagnosticCompleted = user ? await hasCompletedDiagnostic(user.id) : false;
  const availableSkills = isListeningLearnerEnabled() ? skills : skills.filter(({ href }) => href !== "/gym/listening");
  const articles = getWikiArticles();
  const featuredArticles = featuredSlugs.flatMap((slug) => articles.filter((article) => article.slug === slug));

  return (
    <div data-seasonal-page className="space-y-10 pb-8 sm:space-y-14">
      <section aria-labelledby="home-title" className="seasonal-paper grid items-center gap-6 rounded-2xl border border-line bg-paper px-5 py-8 sm:grid-cols-[minmax(0,1fr)_auto] sm:px-8 sm:py-12 lg:gap-12 lg:p-14">
        <div className="min-w-0">
          <h1 id="home-title" aria-label="Welcome to Englishphile" lang="en" className="font-serif text-[clamp(2.6rem,6.5vw,5.6rem)] leading-[0.99] tracking-tight">
            Welcome to{" "}
            <s aria-hidden="true" className="block py-1.5 text-[0.51em] italic leading-tight text-ink-soft decoration-accent decoration-2">Summoners&apos; rift</s>
            <span className="block text-accent-strong">Englishphile</span>
          </h1>
          <p className="mt-5 max-w-[44ch] text-base leading-7 text-ink-soft sm:text-lg">{description}</p>
          <div className="mt-6 flex flex-wrap items-center gap-2 sm:gap-3">
            <Link href="/gym" className="btn btn-primary">Vào Gym <ArrowRight className="size-4" aria-hidden="true" /></Link>
            <Link href="/contests" className="btn border border-line bg-panel">Chọn đề thi</Link>
          </div>
          <Link href={diagnosticCompleted ? "/recommendations" : "/diagnostic"} className={textLink + " mt-2 text-sm"}>
            {diagnosticCompleted ? "Xem gợi ý luyện tập" : "Kiểm tra đầu vào"}
          </Link>
        </div>
        <AnswerSheet />
      </section>

      <section aria-labelledby="home-skills">
        <h2 id="home-skills" className="font-serif text-3xl tracking-tight sm:text-4xl">Luyện theo kỹ năng</h2>
        <ul className={"mt-5 grid gap-3 sm:grid-cols-2 " + (availableSkills.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3")}>
          {availableSkills.map(({ href, title, detail, Icon }) => (
            <li key={href}>
              <Link href={href} className="group flex h-full flex-col rounded-xl border border-line bg-paper p-4 hover:border-accent sm:p-5">
                <span className="flex items-center justify-between gap-2 text-accent">
                  <Icon className="size-5" aria-hidden="true" />
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </span>
                <span className="mt-4 font-semibold underline-offset-4 group-hover:underline">{title}</span>
                <span className="mt-1 text-sm leading-6 text-ink-soft">{detail}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="home-contests" className="grid gap-5 lg:grid-cols-[2fr_1fr]">
        <div className="rounded-2xl bg-forest-panel p-5 text-on-forest sm:p-8">
          <h2 id="home-contests" className="font-serif text-3xl tracking-tight sm:text-4xl">Làm thử một đề</h2>
          <p className="mt-2 leading-7 text-on-forest/80">Mở một đề Chuyên Anh hoặc HSG, làm theo giờ rồi xem lại bài.</p>
          <div className="mt-5 grid gap-2 sm:grid-cols-2">
            {[["thcs", "Đề THCS"], ["thpt", "Đề THPT"]].map(([level, label]) => (
              <Link key={level} href={"/contests?level=" + level} className="flex min-h-12 items-center justify-between gap-3 rounded-lg border border-on-forest/40 px-3 font-semibold hover:bg-on-forest/10 focus-visible:outline-on-forest">
                {label} <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </div>
        <div className="self-center border-y border-line px-1 py-3 sm:px-3">
          <Link href="/vocabulary" className={textLink}>Từ vựng B1–C2 <ArrowUpRight className="size-4" aria-hidden="true" /></Link>
          <p className="text-sm leading-6 text-ink-soft">Lật thẻ, ghép nghĩa và dùng lại từ trong câu mới.</p>
          {user ? <div className="mt-2 flex flex-wrap gap-x-4 text-sm">
            <Link href="/wrong-questions" className={textLink}>Ôn lại câu sai</Link>
            <Link href="/analytics" className={textLink}>Xem tiến độ</Link>
          </div> : null}
        </div>
      </section>

      <section aria-labelledby="home-wiki">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 id="home-wiki" className="font-serif text-3xl tracking-tight sm:text-4xl">Đọc trong Wiki</h2>
          <Link href="/wiki" className={textLink + " text-sm"}>Xem Wiki <ArrowRight className="size-4" aria-hidden="true" /></Link>
        </div>
        <ul className="mt-4 grid gap-5 sm:grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))]">
          {featuredArticles.map(({ slug, title, description, readingTime }) => (
            <li key={slug} className="border-t border-line pt-4">
              {readingTime ? <p className="text-xs text-ink-soft">{readingTime} đọc</p> : null}
              <Link href={"/wiki/" + slug} className="mt-1 inline-block font-serif text-2xl leading-snug hover:text-accent-strong hover:underline">{title}</Link>
              <p className="mt-2 text-sm leading-6 text-ink-soft">{description}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
