import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContentsLinks } from "@/components/wiki/ContentsLinks";
import { renderInlineText } from "@/components/wiki/InlineText";
import { publicMetadata, siteOrigin } from "@/lib/site-indexing";
import {
  formatWikiDate, getRelatedWikiArticles, getWikiArticle, getWikiArticles,
  wikiCategoryLabels, wikiCategoryOrder, type WikiBlock,
} from "@/lib/wiki-content";
import { wikiArticleImages, wikiImageDimensions } from "@/lib/wiki/images";

function Block({ block }: { block: WikiBlock }) {
  switch (block.type) {
    case "paragraph":
      return <p lang={block.lang} className={block.preserveLines ? "whitespace-pre-line" : undefined}>{renderInlineText(block.text, block.englishExamples ? "en" : undefined)}</p>;
    case "subheading":
      return <h3 lang={block.lang} className="mt-6 text-lg font-semibold text-foreground">{block.text}</h3>;
    case "quote":
      return <blockquote lang={block.lang} className="whitespace-pre-line wrap-anywhere rounded-lg border border-line bg-paper px-4 py-4 text-foreground sm:px-6">{renderInlineText(block.text)}</blockquote>;
    case "list": {
      const List = block.ordered ? "ol" : "ul";
      return <List
        start={block.ordered ? block.start : undefined}
        lang={block.lang}
        className={(block.ordered ? "list-decimal" : "list-disc") + " grid gap-2 pl-6 marker:text-accent"}
      >
        {block.items.map((item) => <li key={item} className={block.preserveLines ? "whitespace-pre-line wrap-anywhere" : undefined}>{renderInlineText(item)}</li>)}
      </List>;
    }
    case "table":
      return <div className="table-scroll border-y border-line focus-visible:outline-2 focus-visible:outline-accent" tabIndex={0} role="region" aria-label="Bảng trong bài viết">
        <table className="w-full min-w-[23rem] text-left text-sm leading-6">
          <thead className="bg-panel-muted"><tr>{block.headers.map((header, i) => <th key={i} scope="col" className="px-3 py-2.5 font-semibold text-foreground">{header}</th>)}</tr></thead>
          <tbody>{block.rows.map(([first, ...cells], i) => <tr key={i} className="border-t border-line">
            <th scope="row" className="px-3 py-2.5 align-top font-medium">{renderInlineText(first)}</th>
            {cells.map((cell, j) => <td key={j} className="px-3 py-2.5 align-top">{renderInlineText(cell)}</td>)}
          </tr>)}</tbody>
        </table>
      </div>;
    case "disclosure":
      return <div>
        {block.aliases?.map((id) => <span key={id} id={id} className="block scroll-mt-24" />)}
        <details className="border-y border-line bg-panel px-4 py-3">
        <summary className="min-h-11 cursor-pointer content-center font-semibold text-accent-strong">{block.text}</summary>
        <div className="mt-3 grid gap-3">{block.blocks.map((item, i) => <Block key={i} block={item} />)}</div>
        </details>
      </div>;
  }
}

type PageProps = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return getWikiArticles().map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const article = getWikiArticle((await params).slug);
  if (!article) return {};
  const cover = wikiArticleImages[article.slug]?.cover;
  return publicMetadata("/wiki/" + article.slug, article.seoTitle, article.description, {
    type: "article",
    shareCard: "wiki",
    image: cover ? { ...cover, ...wikiImageDimensions } : undefined,
  });
}

export default async function WikiArticlePage({ params }: PageProps) {
  const article = getWikiArticle((await params).slug);
  if (!article) notFound();

  const images = wikiArticleImages[article.slug];
  const categories = new Set(getWikiArticles().map(({ category }) => category));
  const path = "/wiki/" + article.slug;
  const toc = article.sections.flatMap(({ id, heading }) => heading ? [{ id, heading }] : []);
  const skills = {
    "use-of-english": ["/gym/use-of-english", "Use of English"],
    reading: ["/gym/reading", "Reading"],
    writing: ["/gym/writing", "Writing"],
    listening: ["/gym/listening", "Listening"],
    "exam-strategy": ["/contests", "Contests"],
  };
  const [practiceHref, practiceLabel] = skills[article.category];
  const breadcrumbs = [
    { name: "Trang chủ", item: "/" },
    { name: "Wiki", item: "/wiki" },
    { name: article.title, item: path },
  ];
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        headline: article.title,
        description: article.description,
        inLanguage: "vi",
        mainEntityOfPage: siteOrigin + path,
        ...(images ? { image: siteOrigin + images.cover.src } : {}),
        ...(article.author ? { author: { "@type": "Organization", name: article.author, url: siteOrigin } } : {}),
        ...(article.publishedAt ? { datePublished: article.publishedAt } : {}),
        ...(article.updatedAt ? { dateModified: article.updatedAt } : {}),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: breadcrumbs.map(({ name, item }, index) => ({
          "@type": "ListItem", position: index + 1, name, item: siteOrigin + item,
        })),
      },
    ],
  };

  return <div className="mx-auto w-full min-w-0 max-w-6xl">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replaceAll("<", "\\u003c") }} />
    <nav aria-label="Đường dẫn" className="mb-5 border-b border-line pb-3 text-sm text-ink-soft">
      <ol className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        {breadcrumbs.map(({ item, name }, index) => <li key={item} className={item === path ? "sr-only" : "flex items-center gap-2"}>
          {index > 0 ? <span aria-hidden="true">›</span> : null}
          {item === path ? <span aria-current="page">{name}</span> : <Link href={item} className="inline-flex min-h-11 items-center hover:underline">{name}</Link>}
        </li>)}
      </ol>
    </nav>

    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_12rem] xl:grid-cols-[9rem_minmax(0,1fr)_12rem]">
      <nav className="hidden self-start border-t border-line pt-4 xl:sticky xl:top-24 xl:block" aria-label="Chủ đề Wiki">
        <p className="mb-3 text-sm font-semibold">Chủ đề</p>
        {wikiCategoryOrder.filter((category) => categories.has(category)).map((category) =>
          <Link key={category} href={"/wiki?category=" + category} className="block py-2 text-sm text-accent-strong hover:underline">{wikiCategoryLabels[category]}</Link>,
        )}
      </nav>

      <article className="reading-column mx-auto w-full pb-10">
        <header className="border-b border-line bg-paper px-4 py-5 sm:px-6 sm:py-7">
          <Link href={"/wiki?category=" + article.category} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-strong hover:underline">{wikiCategoryLabels[article.category]}</Link>
          <h1 className="page-title mt-3">{article.title}</h1>
          <p className="mt-4 text-pretty leading-7 text-ink-soft">{article.description}</p>
          {images ? (
            <div className="relative mt-5 aspect-video overflow-hidden rounded-xl border border-line bg-panel">
              <Image
                src={images.cover.src}
                alt={images.cover.alt}
                unoptimized={images.originalSize}
                {...wikiImageDimensions}
                sizes="(min-width: 768px) 610px, calc(100vw - 4rem)"
                loading="eager"
                fetchPriority="high"
                className="absolute inset-0 size-full object-cover"
              />
            </div>
          ) : null}
          <p className="mt-4 text-sm tabular-nums text-ink-soft">
            {article.readingTime} đọc{article.level ? " · " + article.level : ""}
            {article.author ? " · " + article.author : ""}
            {article.publishedAt ? " · Đăng " + formatWikiDate(article.publishedAt) : ""}
            {article.updatedAt ? " · Cập nhật " + formatWikiDate(article.updatedAt) : ""}
          </p>
        </header>

        <details className="mt-5 border-y border-line px-2 py-2 lg:hidden">
          <summary className="min-h-11 cursor-pointer content-center px-2 text-sm font-semibold">Mục lục</summary>
          <nav aria-label="Mục lục bài viết"><ContentsLinks items={toc} /></nav>
        </details>

        <div className="mt-7 grid gap-8 text-base leading-[1.65] text-foreground sm:gap-10">
          {article.sections.map((section) => <section key={section.id} id={section.id} className="wiki-heading grid min-w-0 gap-4">
            {section.aliases?.map((id) => <span key={id} id={id} className="block h-0 scroll-mt-24" />)}
            {section.heading ? <h2 className="section-title border-t border-line pt-4">{section.heading}</h2> : null}
            {images?.inline.afterSectionId === section.id ? <figure className="overflow-hidden rounded-xl border border-line bg-paper">
              <div className="relative aspect-video">
                <Image
                  src={images.inline.src}
                  alt={images.inline.alt}
                  unoptimized={images.originalSize}
                  {...(images.inline.dimensions ?? wikiImageDimensions)}
                  sizes="(min-width: 768px) 660px, calc(100vw - 2rem)"
                  loading="lazy"
                  className="absolute inset-0 size-full object-cover"
                />
              </div>
              <figcaption className="border-t border-line px-3 py-2.5 text-sm leading-6 text-ink-soft sm:px-4">
                {images.inline.caption}
              </figcaption>
            </figure> : null}
            {section.blocks.map((block, index) => <Block key={index} block={block} />)}
          </section>)}
        </div>

        <aside className="mt-8 border-y border-line bg-paper p-4 sm:px-6">
          <h2 className="section-title">Luyện sau khi đọc</h2>
          <Link href={practiceHref} className="mt-1 inline-flex min-h-11 items-center font-semibold text-accent-strong underline underline-offset-4">Mở {practiceLabel} và xem bài khả dụng</Link>
        </aside>
        <nav aria-label="Bài viết liên quan" className="mt-9 border-t border-line pt-5">
          <h2 className="mb-2 font-semibold">Đọc tiếp</h2>
          {getRelatedWikiArticles(article.slug).map((related) => <Link key={related.slug} href={"/wiki/" + related.slug} className="inline-flex min-h-11 items-center text-sm text-accent-strong underline underline-offset-4">{related.title}</Link>)}
        </nav>
      </article>

      <nav aria-label="Mục lục bài viết" className="index-filter sticky top-[calc(var(--nav-height)+1rem)] hidden max-h-[calc(100dvh-6rem)] overflow-auto lg:block">
        <p className="font-semibold">Mục lục</p>
        <ContentsLinks items={toc} />
      </nav>
    </div>
  </div>;
}
