import Link from "next/link";
import { ArrowUpRight, Search } from "lucide-react";
import { christmasActive } from "@/lib/christmas";
import { isIndexableDeployment, wikiMetadata } from "@/lib/site-indexing";
import { formatWikiDate, getWikiArticles, normalizeWikiSearch, wikiCategoryLabels, wikiCategoryOrder } from "@/lib/wiki-content";

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: PageProps) {
  const { category, q } = await searchParams;
  return {
    ...wikiMetadata("/wiki", "Wiki Englishphile", "Tra cứu cách làm bài tiếng Anh theo dạng, đọc ví dụ có lời giải và luyện tiếp trong Gym.", "website"),
    ...(!isIndexableDeployment() || category || q ? { robots: { index: false, follow: true } } : {}),
  };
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
    <header className="christmas-surface rounded-2xl border border-line bg-paper px-5 py-7 sm:px-9 sm:py-10" data-christmas={christmasActive() || undefined}>
      <h1 className="font-serif text-4xl tracking-tight sm:text-5xl">Wiki Englishphile</h1>
      <p className="mt-3 max-w-[54ch] leading-7 text-ink-soft">Tra cứu cách làm bài tiếng Anh, xem ví dụ có lời giải và luyện tiếp trong Gym.</p>
      <form action="/wiki" method="get" role="search" className="mt-6 flex max-w-xl flex-wrap gap-2">
        <label htmlFor="wiki-search" className="sr-only">Tìm cách làm bài</label>
        {category ? <input type="hidden" name="category" value={category} /> : null}
        <input id="wiki-search" type="search" name="q" defaultValue={search} maxLength={120} placeholder="Tìm cách làm bài" className="field min-h-11 min-w-0 flex-1 bg-panel" />
        <button className="btn btn-primary" type="submit"><Search className="size-4" aria-hidden="true" /> Tìm</button>
      </form>
    </header>

    <div className="mt-8 grid items-start gap-6 md:grid-cols-[10rem_minmax(0,1fr)]">
      <nav aria-label="Chủ đề Wiki" className="flex flex-wrap gap-2 md:flex-col">
        {[undefined, ...categories].map((id) => {
          const params = new URLSearchParams();
          if (id) params.set("category", id);
          if (search) params.set("q", search);
          return <Link key={id ?? "all"} href={params.size ? "/wiki?" + params.toString() : "/wiki"} aria-current={category === id ? "page" : undefined}
            className="rounded-md px-3 py-2 text-sm font-medium text-ink-soft hover:bg-panel-muted aria-[current=page]:bg-accent-soft aria-[current=page]:text-accent-strong">
            {id ? wikiCategoryLabels[id] : "Tất cả chủ đề"}
          </Link>;
        })}
      </nav>
      <section aria-labelledby="wiki-results">
        <h2 id="wiki-results" className="mb-3 text-lg font-semibold">{search ? "Kết quả tìm kiếm" : category ? wikiCategoryLabels[category] : "Bài viết"}</h2>
        {filtered.length ? <ul className="divide-y divide-line border-y border-line">
          {filtered.map((article) => <li key={article.slug}>
            <Link href={"/wiki/" + article.slug} className="group grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 py-4 hover:text-accent-strong">
              <div>
                <p className="text-xs font-medium text-ink-soft">{wikiCategoryLabels[article.category]} · {article.readingTime} đọc{article.updatedAt ? " · " + formatWikiDate(article.updatedAt) : ""}</p>
                <h3 className="mt-1.5 font-semibold group-hover:underline">{article.title}</h3>
                <p className="mt-1.5 text-sm leading-6 text-ink-soft">{article.description}</p>
              </div>
              <ArrowUpRight className="mt-1 size-4 text-accent-strong" aria-hidden="true" />
            </Link>
          </li>)}
        </ul> : <p className="border-t border-line pt-4 text-sm text-ink-soft">Chưa tìm thấy bài phù hợp. <Link href="/wiki" className="text-accent-strong underline">Xem tất cả bài viết</Link></p>}
      </section>
    </div>
  </div>;
}
