import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { renderInlineText } from "@/components/wiki/InlineText";
import { publicMetadata, siteOrigin } from "@/lib/site-indexing";
import {
  formatWikiDate, getRelatedWikiArticles, getWikiArticle, getWikiArticles,
  wikiCategoryLabels, type WikiBlock, type WikiSection,
} from "@/lib/wiki-content";

function Block({ block }: { block: WikiBlock }) {
  switch (block.type) {
    case "paragraph":
      return <p lang={block.lang} className={block.preserveLines ? "whitespace-pre-line" : undefined}>{renderInlineText(block.text, block.englishExamples ? "en" : undefined)}</p>;
    case "subheading":
      return <h3 lang={block.lang} className="mt-6 text-lg font-semibold text-foreground">{block.text}</h3>;
    case "quote":
      return <blockquote lang={block.lang} className="whitespace-pre-line rounded-r-lg border-l-4 border-accent bg-accent-soft/40 px-4 py-4 text-foreground sm:px-6">{renderInlineText(block.text)}</blockquote>;
    case "list": {
      const List = block.ordered ? "ol" : "ul";
      return <List
        start={block.ordered ? block.start : undefined}
        lang={block.lang}
        className={(block.ordered ? "list-decimal" : "list-disc") + " grid gap-2 pl-6 marker:text-accent"}
      >
        {block.items.map((item) => <li key={item} className={block.preserveLines ? "whitespace-pre-line" : undefined}>{renderInlineText(item)}</li>)}
      </List>;
    }
    case "table":
      return <div className="overflow-x-auto rounded-lg border border-line focus-visible:outline-2 focus-visible:outline-accent" tabIndex={0} role="region" aria-label="Bảng trong bài viết">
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
        <details className="rounded-lg border border-line bg-panel px-4 py-3">
        <summary className="cursor-pointer font-semibold text-accent-strong">{block.text}</summary>
        <div className="mt-3 grid gap-3">{block.blocks.map((item, i) => <Block key={i} block={item} />)}</div>
        </details>
      </div>;
  }
}

function TocLinks({ sections }: { sections: WikiSection[] }) {
  return <ol className="mt-3 grid gap-2 text-sm leading-5 text-ink-soft">
    {sections.filter((section) => section.heading).map((section) => <li key={section.id}>
      <a href={"#" + section.id} className="inline-block py-0.5 underline-offset-4 hover:text-accent-strong hover:underline">{section.heading}</a>
    </li>)}
  </ol>;
}

type PageProps = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return getWikiArticles().map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const article = getWikiArticle((await params).slug);
  return article ? publicMetadata("/wiki/" + article.slug, article.seoTitle, article.description, { type: "article" }) : {};
}

export default async function WikiArticlePage({ params }: PageProps) {
  const article = getWikiArticle((await params).slug);
  if (!article) notFound();

  const path = "/wiki/" + article.slug;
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

  return <div className="mx-auto max-w-6xl">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replaceAll("<", "\\u003c") }} />
    <nav aria-label="Đường dẫn" className="mb-7 text-sm text-ink-soft">
      <ol className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        {breadcrumbs.map(({ item, name }, index) => <li key={item} className="flex items-baseline gap-2">
          {index > 0 ? <span aria-hidden="true">›</span> : null}
          {item === path ? <span aria-current="page">{name}</span> : <Link href={item} className="hover:underline">{name}</Link>}
        </li>)}
      </ol>
    </nav>

    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_12rem] xl:grid-cols-[9rem_minmax(0,1fr)_12rem]">
      <nav className="hidden self-start border-t border-line pt-4 xl:sticky xl:top-24 xl:block" aria-label="Chủ đề Wiki">
        <p className="mb-3 text-sm font-semibold">Chủ đề</p>
        {Array.from(new Set(getWikiArticles().map(({ category }) => category))).map((category) =>
          <Link key={category} href={"/wiki?category=" + category} className="block py-2 text-sm text-accent-strong hover:underline">{wikiCategoryLabels[category]}</Link>,
        )}
      </nav>

      <article className="mx-auto w-full min-w-0 max-w-[70ch] pb-10">
        <header className="border-b border-line pb-6">
          <Link href={"/wiki?category=" + article.category} className="text-sm font-semibold text-accent-strong hover:underline">{wikiCategoryLabels[article.category]}</Link>
          <h1 className="mt-3 text-balance font-serif text-[clamp(2rem,5vw,3.25rem)] leading-tight tracking-tight">{article.title}</h1>
          <p className="mt-4 text-pretty leading-7 text-ink-soft">{article.description}</p>
          <p className="mt-4 text-sm text-ink-soft">
            {article.readingTime} đọc{article.level ? " · " + article.level : ""}
            {article.author ? " · " + article.author : ""}
            {article.publishedAt ? " · Đăng " + formatWikiDate(article.publishedAt) : ""}
            {article.updatedAt ? " · Cập nhật " + formatWikiDate(article.updatedAt) : ""}
          </p>
        </header>

        <details className="mt-5 rounded-lg border border-line px-4 py-3 lg:hidden">
          <summary className="cursor-pointer text-sm font-semibold">Mục lục</summary>
          <nav aria-label="Mục lục bài viết"><TocLinks sections={article.sections} /></nav>
        </details>

        <div className="mt-6 grid gap-8 text-[0.975rem] leading-8 text-ink-soft">
          {article.sections.map((section) => <section key={section.id} id={section.id} className="grid min-w-0 scroll-mt-24 gap-3">
            {section.aliases?.map((id) => <span key={id} id={id} className="block h-0 scroll-mt-24" />)}
            {section.heading ? <h2 className="text-balance font-serif text-2xl font-semibold leading-snug text-foreground">{section.heading}</h2> : null}
            {section.blocks.map((block, index) => <Block key={index} block={block} />)}
          </section>)}
        </div>

        <nav aria-label="Bài viết liên quan" className="mt-9 border-t border-line pt-5">
          <h2 className="mb-2 font-semibold">Đọc tiếp</h2>
          {getRelatedWikiArticles(article.slug).map((related) => <Link key={related.slug} href={"/wiki/" + related.slug} className="inline-block py-2 text-sm text-accent-strong underline underline-offset-4">{related.title}</Link>)}
        </nav>
      </article>

      <nav aria-label="Mục lục bài viết" className="sticky top-24 hidden max-h-[calc(100dvh-7rem)] self-start overflow-auto border-l border-line pl-4 lg:block">
        <p className="font-semibold">Mục lục</p>
        <TocLinks sections={article.sections} />
      </nav>
    </div>
  </div>;
}
