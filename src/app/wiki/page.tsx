import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Search } from "lucide-react";
import { PageIntro } from "@/components/ui/PageIntro";
import { hasFilters, publicMetadata } from "@/lib/site-indexing";
import { formatWikiDate, getWikiArticles, normalizeWikiSearch, wikiCategoryLabels, wikiCategoryOrder } from "@/lib/wiki-content";
import { wikiArticleImages, wikiImageDimensions } from "@/lib/wiki/images";

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: PageProps) {
  return publicMetadata("/wiki", "Wiki Englishphile",
    "Tra cứu cách làm bài tiếng Anh theo dạng, đọc ví dụ có lời giải và luyện tiếp trong Gym.",
    { filtered: hasFilters(await searchParams, ["category", "q"]), shareCard: "wiki" });
}

export default async function WikiPage({ searchParams }: PageProps) {
  const query = await searchParams;
  const search = typeof query.q === "string" ? query.q.trim().slice(0, 120) : "";
  const terms = normalizeWikiSearch(search).split(/\s+/).filter(Boolean);
  const category = wikiCategoryOrder.find((id) => id === query.category);
  const articles = getWikiArticles();
  const categories = wikiCategoryOrder.filter((id) => articles.some((article) => article.category === id));
  const filtered = articles.filter((article) =>
    (!category || article.category === category) &&
    terms.every((term) => normalizeWikiSearch([article.title, article.description, wikiCategoryLabels[article.category]].join(" ")).includes(term)),
  );

  return <div data-seasonal-page className="mx-auto max-w-5xl pb-8">
    <PageIntro title="Wiki Englishphile" description="Tra cách làm từng dạng, đọc ví dụ có lời giải và tìm bài luyện trong Gym.">
      <form action="/wiki" method="get" role="search" className="grid max-w-xl grid-cols-[minmax(0,1fr)_auto] gap-2">
        <label htmlFor="wiki-search" className="col-span-2 text-sm font-semibold">Tìm cách làm bài</label>
        {category ? <input type="hidden" name="category" value={category} /> : null}
        <input id="wiki-search" type="search" name="q" defaultValue={search} maxLength={120} placeholder="Tìm cách làm bài" className="field min-h-11 min-w-0 flex-1 bg-panel" />
        <button className="btn btn-primary" type="submit"><Search className="size-4" aria-hidden="true" /> Tìm</button>
      </form>
    </PageIntro>

    <div className="mt-8 grid items-start gap-6 md:grid-cols-[10rem_minmax(0,1fr)]">
      <nav aria-label="Chủ đề Wiki" className="index-filter flex flex-wrap gap-1 md:flex-col">
        {[undefined, ...categories].map((id) => {
          const params = new URLSearchParams();
          if (id) params.set("category", id);
          if (search) params.set("q", search);
          return <Link key={id ?? "all"} href={params.size ? "/wiki?" + params.toString() : "/wiki"} aria-current={category === id ? "page" : undefined}
            className="inline-flex min-h-11 items-center rounded-md px-2 py-2 text-sm font-medium text-ink-soft hover:bg-panel-muted aria-[current=page]:bg-accent-soft aria-[current=page]:text-accent-strong">
            {id ? wikiCategoryLabels[id] : "Tất cả chủ đề"}
          </Link>;
        })}
      </nav>
      <section aria-labelledby="wiki-results">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="wiki-results" className="section-title">{search ? "Kết quả tìm kiếm" : category ? wikiCategoryLabels[category] : "Bài viết"}</h2>
          <span className="text-sm tabular-nums text-ink-soft">{filtered.length} bài</span>
        </div>
        {filtered.length ? <ul className="ruled-list">
          {filtered.map((article) => {
            const cover = wikiArticleImages[article.slug]?.cover;
            return <li key={article.slug}>
              <Link href={"/wiki/" + article.slug} className="group grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 px-2 py-5 hover:bg-panel-muted hover:text-accent-strong sm:px-3">
                <div className={cover ? "grid min-w-0 items-start gap-3 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-4" : undefined}>
                  {cover ? <Image
                    src={cover.src}
                    alt={cover.alt}
                    {...wikiImageDimensions}
                    sizes="(min-width: 640px) 160px, calc(100vw - 4rem)"
                    className="aspect-video h-auto w-full rounded-lg border border-line object-cover"
                  /> : null}
                  <div>
                    <p className="text-xs font-medium text-ink-soft">{wikiCategoryLabels[article.category]} · {article.readingTime} đọc{article.updatedAt ? " · " + formatWikiDate(article.updatedAt) : ""}</p>
                    <h3 className="mt-1.5 font-serif text-xl leading-tight font-semibold group-hover:underline">{article.title}</h3>
                    <p className="mt-1.5 text-sm leading-6 text-ink-soft">{article.description}</p>
                  </div>
                </div>
                <ArrowUpRight className="mt-1 size-4 text-accent-strong" aria-hidden="true" />
              </Link>
            </li>;
          })}
        </ul> : <p className="empty-note text-sm">Chưa tìm thấy bài phù hợp. <Link href="/wiki" className="text-accent-strong underline">Xem tất cả bài viết</Link></p>}
      </section>
    </div>
  </div>;
}
