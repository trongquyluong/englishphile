import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, ArrowUpRight, BookOpen, Headphones, PenLine, WholeWord } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { hasCompletedDiagnostic } from "@/lib/diagnostic";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";
import { publicMetadata, siteOrigin } from "@/lib/site-indexing";
import { getWikiArticles } from "@/lib/wiki-content";
import { wikiArticleImages, wikiImageDimensions } from "@/lib/wiki/images";

const description = "Ôn Chuyên Anh và HSG cho THCS, THPT. Luyện từng dạng trong Gym, làm đề theo giờ và đọc cách giải trong Wiki.";

const homeTitle = "Englishphile – Luyện thi Chuyên Anh và HSG";
const homeMetadata = publicMetadata("/", homeTitle, description);
const shareImage = {
  url: siteOrigin + "/images/home/share.jpg",
  width: 1200,
  height: 630,
  alt: "Minh họa học tập của Englishphile",
};

export const metadata: Metadata = {
  ...homeMetadata,
  title: { absolute: homeTitle },
  openGraph: { ...homeMetadata.openGraph, title: homeTitle, images: [shareImage] },
  twitter: { card: "summary_large_image", title: homeTitle, description, images: [shareImage] },
};

const skills = [
  { href: "/gym/use-of-english", title: "Use of English", detail: "Word Formation, cloze và viết lại câu.", Icon: WholeWord },
  { href: "/gym/reading", title: "Reading", detail: "Tìm ý chính, suy luận và đối chiếu thông tin.", Icon: BookOpen },
  { href: "/gym/listening", title: "Listening", detail: "Nghe bản thu rồi điền từ hoặc chọn đáp án.", Icon: Headphones },
  { href: "/gym/writing", title: "Writing", detail: "Viết thư, bài luận và xem nhận xét.", Icon: PenLine },
];

const featuredSlugs = ["cach-lam-phrasal-verbs-thi-chuyen-anh-hsg", "cach-lam-cloze-test-open-cloze-guided-cloze", "cach-viet-letter-hsg-thcs"];
const textLink = "inline-flex min-h-11 items-center gap-2 font-semibold text-accent-strong underline decoration-accent/40 underline-offset-4 hover:decoration-current";

export default async function Home() {
  const user = await getCurrentUser();
  const diagnosticCompleted = user ? await hasCompletedDiagnostic(user.id) : false;
  const availableSkills = isListeningLearnerEnabled() ? skills : skills.filter(({ href }) => href !== "/gym/listening");
  const articles = getWikiArticles();
  const featuredArticles = featuredSlugs.flatMap((slug) => articles.filter((article) => article.slug === slug));

  const topicArticle = featuredArticles[0];

  return (
    <div data-seasonal-page className="grid gap-(--page-gap) pb-8 sm:gap-12">
      <section aria-labelledby="home-title" className="seasonal-paper grid min-w-0 items-center gap-7 border-y border-line bg-paper px-5 py-7 sm:px-8 md:grid-cols-[minmax(0,1fr)_minmax(0,0.95fr)] lg:gap-12 lg:px-11 lg:py-10">
        <div className="@container min-w-0">
          <h1 id="home-title" lang="en" className="font-serif text-[clamp(2.125rem,12cqi,5.25rem)] font-semibold leading-[1.15] tracking-tight text-balance">
            Welcome to <span className="block text-accent-strong">Englishphile</span>
          </h1>
          <p className="mt-4 max-w-[39ch] text-base leading-7 text-ink-soft sm:text-lg">
            Luyện từng dạng bài, làm đề Chuyên Anh và HSG có bấm giờ, rồi xem lại lời giải.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <Link href="/gym" className="btn btn-primary">
              Vào luyện ngay <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <Link href="/wiki" className={textLink + " px-2 text-sm"}>Khám phá Wiki</Link>
          </div>
          {user ? (
            <Link href={diagnosticCompleted ? "/recommendations" : "/diagnostic"} className={textLink + " mt-2 text-sm"}>
              {diagnosticCompleted ? "Xem gợi ý luyện tập" : "Kiểm tra đầu vào"}
            </Link>
          ) : null}
        </div>

        <figure className="w-full max-w-[34rem] justify-self-center border border-line bg-panel p-2 sm:p-3">
          <Image
            src="/images/home/hero-lux-gouache.webp"
            alt="Lux chống cằm đọc sách trong thư viện."
            width={1254}
            height={1254}
            sizes="(min-width: 1280px) 510px, (min-width: 768px) 42vw, (min-width: 600px) 500px, calc(100vw - 88px)"
            loading="eager"
            fetchPriority="high"
            className="aspect-square h-auto w-full"
          />
        </figure>
      </section>

      <div className="grid items-start gap-(--page-gap) lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <section aria-labelledby="home-skills">
          <h2 id="home-skills" className="section-title">Luyện theo kỹ năng</h2>
          <ul className="ruled-list mt-4">
            {availableSkills.map(({ href, title, detail, Icon }) => (
              <li key={href}>
                <Link href={href} className="grid min-h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-1 py-3.5 hover:bg-panel-muted sm:px-3">
                  <Icon className="size-5 text-accent" aria-hidden="true" />
                  <span>
                    <strong className="block leading-6">{title}</strong>
                    <span className="block text-sm leading-6 text-ink-soft">{detail}</span>
                  </span>
                  <ArrowUpRight className="size-4 text-accent" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="home-example" className="border-t-2 border-(--index-rule) bg-paper px-5 py-5 sm:px-7 sm:py-6">
          <h2 id="home-example" className="section-title">Một câu trong Wiki</h2>
          <p className="mt-3 text-sm leading-6 text-ink-soft">Điền tiểu từ để nói rằng pin đã hết.</p>
          <blockquote lang="en" className="mt-3 border-y border-line py-4 font-serif text-2xl leading-snug">
            run <span className="decoration-(--index-rule) underline underline-offset-4">___</span> of batteries
          </blockquote>
          <details className="mt-3">
            <summary className="min-h-11 cursor-pointer content-center font-semibold text-accent-strong">Xem đáp án</summary>
            <p className="pb-3 text-sm leading-6 text-ink-soft">Điền <strong lang="en">out</strong>. Cụm <em lang="en">run out of</em> có nghĩa là hết một thứ gì đó.</p>
          </details>
          {topicArticle ? <Link href={"/wiki/" + topicArticle.slug} className={textLink + " text-sm"}>
            Đọc cách làm phrasal verbs <ArrowRight className="size-4" aria-hidden="true" />
          </Link> : null}
        </section>
      </div>

      <section aria-labelledby="home-contests" className="grid min-w-0 gap-5 border-y border-line py-5 md:grid-cols-2">
        <div className="bg-forest-panel px-5 py-6 text-on-forest sm:px-7">
          <h2 id="home-contests" className="section-title">Làm thử một đề</h2>
          <p className="mt-2 leading-7 text-on-forest/85">Chọn cấp học và mở một đề Chuyên Anh hoặc HSG.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {[["thcs", "Đề THCS"], ["thpt", "Đề THPT"]].map(([level, label]) => (
              <Link key={level} href={"/contests?level=" + level} className="inline-flex min-h-11 items-center gap-3 rounded border border-on-forest/45 px-3 font-semibold hover:bg-on-forest/10 focus-visible:outline-on-forest">
                {label} <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </div>
        <div className="self-center px-2 sm:px-4">
          <h2 className="section-title">Từ vựng B1–C2</h2>
          <p className="mt-2 text-sm leading-6 text-ink-soft">Ôn bằng thẻ lật, ghép nghĩa và điền từ trong câu.</p>
          <Link href="/vocabulary" className={textLink + " mt-2"}>Mở sổ từ vựng <ArrowRight className="size-4" aria-hidden="true" /></Link>
          {user ? <div className="flex flex-wrap gap-x-4 text-sm">
            <Link href="/wrong-questions" className={textLink}>Ôn lại câu sai</Link>
            <Link href="/analytics" className={textLink}>Xem tiến độ</Link>
          </div> : null}
        </div>
      </section>

      <section aria-labelledby="home-wiki">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 id="home-wiki" className="section-title">Đọc trong Wiki</h2>
          <Link href="/wiki" className={textLink + " text-sm"}>Xem Wiki <ArrowRight className="size-4" aria-hidden="true" /></Link>
        </div>
        <ul className="mt-4 grid gap-6 sm:grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))]">
          {featuredArticles.map(({ slug, title, description, readingTime }) => {
            const cover = wikiArticleImages[slug]?.cover;
            return (
              <li key={slug} className="min-w-0">
                <Link href={"/wiki/" + slug} className="group block hover:text-accent-strong">
                  {cover ? <Image
                    src={cover.src}
                    alt=""
                    {...wikiImageDimensions}
                    sizes="(min-width: 1280px) 384px, (min-width: 768px) 30vw, (min-width: 640px) 45vw, 90vw"
                    className="aspect-video h-auto w-full rounded-lg border border-line object-cover"
                  /> : null}
                  <h3 className="mt-3 font-serif text-2xl font-semibold leading-snug group-hover:underline">{title}</h3>
                </Link>
                {readingTime ? <p className="mt-1 text-xs tabular-nums text-ink-soft">{readingTime} đọc</p> : null}
                <p className="mt-2 text-sm leading-6 text-ink-soft">{description}</p>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
