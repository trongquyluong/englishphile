// @vitest-environment happy-dom
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import WikiArticlePage, { generateMetadata } from "@/app/wiki/[slug]/page";
import WikiPage from "@/app/wiki/page";
import sitemap from "@/app/sitemap";
import { siteOrigin } from "@/lib/site-indexing";
import { formatWikiDate, getWikiArticle } from "@/lib/wiki-content";

const articles = [
  { slug: "dao-ngu-trong-tieng-anh", queries: ["đảo ngữ", "dao ngu"], practice: "/gym/use-of-english" },
  { slug: "cach-lam-word-formation", queries: ["word formation", "bien doi tu"], practice: "/gym/use-of-english" },
  { slug: "cach-lam-cau-hoi-suy-luan-reading", queries: ["suy luận", "suy luan"], practice: "/gym/reading" },
  { slug: "cach-viet-agree-or-disagree-essay", queries: ["agree or disagree"], practice: "/gym/writing" },
];

function parse(html: string) {
  return new DOMParser().parseFromString(html, "text/html");
}

async function renderArticle(slug: string) {
  return parse(renderToStaticMarkup(await WikiArticlePage({ params: Promise.resolve({ slug }) })));
}

afterEach(() => vi.unstubAllEnvs());

describe("Wiki study guides", () => {
  it.each(articles)("renders unique metadata, live links and an article discoverable through Wiki search for $slug", async ({ slug, queries, practice }) => {
    vi.stubEnv("VERCEL_ENV", "production");
    const path = "/wiki/" + slug;
    const article = getWikiArticle(slug)!;
    const metadata = await generateMetadata({ params: Promise.resolve({ slug }) });
    const document = await renderArticle(slug);

    expect(metadata).toMatchObject({
      title: article.seoTitle,
      description: article.description,
      alternates: { canonical: siteOrigin + path },
      robots: { index: true, follow: true },
    });
    expect(sitemap().filter(({ url }) => url === siteOrigin + path)).toHaveLength(1);
    expect(document.querySelectorAll("h1")).toHaveLength(1);
    expect(document.querySelector("h1")?.textContent).toBe(article.title);
    expect(document.querySelector("article header")?.textContent).toContain(article.description);
    expect(document.querySelector("article header")?.textContent).toContain(formatWikiDate(article.updatedAt ?? article.publishedAt!));
    expect(document.querySelector('article a[href="' + practice + '"]')).not.toBeNull();
    for (const { id } of article.sections) expect(document.querySelectorAll("#" + id)).toHaveLength(1);
    for (const href of document.querySelectorAll<HTMLAnchorElement>('article a[href^="/wiki/"]')) {
      expect(getWikiArticle(href.getAttribute("href")!.slice(6))).not.toBeNull();
    }
    const structured = JSON.parse(document.querySelector('script[type="application/ld+json"]')!.textContent!);
    expect(structured["@graph"]).toMatchObject([
      { "@type": "Article", headline: article.title, mainEntityOfPage: siteOrigin + path },
      { "@type": "BreadcrumbList", itemListElement: [{ item: siteOrigin + "/" }, { item: siteOrigin + "/wiki" }, { item: siteOrigin + path }] },
    ]);

    expect(structured["@graph"][0].datePublished).toBe(article.publishedAt);
    expect(structured["@graph"][0].dateModified).toBe(article.updatedAt);

    for (const q of queries) {
      const index = parse(renderToStaticMarkup(await WikiPage({ searchParams: Promise.resolve({ q }) })));
      expect(index.querySelector('a[href="' + path + '"]')).not.toBeNull();
    }
  });

  it("preserves all inversion questions and the C–A–D–B key", async () => {
    const document = await renderArticle("dao-ngu-trong-tieng-anh");
    const exercise = document.getElementById("bai-luyen-dao-ngu")!;
    expect(exercise.querySelectorAll("ol[lang=en] > li")).toHaveLength(8);
    expect(exercise.querySelector("ol[start='5']")).not.toBeNull();
    expect(exercise.querySelectorAll("details:not([open]) > div li")).toHaveLength(8);
    const key = Array.from(exercise.querySelectorAll("details li strong"), (answer) => answer.textContent!.charAt(0));
    expect(key.slice(0, 4)).toEqual(["C", "A", "D", "B"]);
  });

  it("preserves the existing Word Formation URL and includes the eight new numbered gaps and answers", async () => {
    const document = await renderArticle("cach-lam-word-formation");
    const exercise = document.getElementById("bai-luyen-word-formation-gom-8-o")!;
    expect(document.querySelector("#khoanh-cau-truc")).not.toBeNull();
    expect(document.querySelector("#luyen-tiep")).not.toBeNull();
    expect([...exercise.textContent!.matchAll(/\((\d+)\) __________ \([A-Z]+\)/g)].map((match) => match[1])).toEqual(["1", "2", "3", "4", "5", "6", "7", "8"]);
    expect(Array.from(exercise.querySelectorAll("details li strong"), (answer) => answer.textContent)).toEqual([
      "inequality.", "misleading.", "underestimated.", "failures.", "considerably.", "viability.", "inconclusive.", "independent.",
    ]);
  });

  it("preserves six Reading questions with A–D choices and the B–D–A–C–B–D key", async () => {
    const document = await renderArticle("cach-lam-cau-hoi-suy-luan-reading");
    const exercise = document.getElementById("bai-luyen-cau-hoi-suy-luan")!;
    const questions = Array.from(exercise.querySelectorAll("ol[lang=en] > li"), (item) => item.textContent!);
    expect(questions).toHaveLength(6);
    expect(questions.every((item) => /\nA\..*\nB\..*\nC\..*\nD\./.test(item))).toBe(true);
    expect(Array.from(exercise.querySelectorAll("details li strong"), (answer) => answer.textContent)).toEqual(["B.", "D.", "A.", "C.", "B.", "D."]);
  });

  it("includes the English model essay and both writing prompts with guidance", async () => {
    const document = await renderArticle("cach-viet-agree-or-disagree-essay");
    const model = document.getElementById("bai-mau-agree-or-disagree-ve-generation-gap")!;
    const practice = document.getElementById("bai-luyen-lap-dan-y")!;
    expect(model.querySelectorAll("details p[lang=en]")).toHaveLength(4);
    expect(Array.from(practice.querySelectorAll(":scope > p strong"), (prompt) => prompt.textContent)).toEqual(["A.", "B."]);
    expect(Array.from(practice.querySelectorAll("details strong"), (guidance) => guidance.textContent)).toEqual(["A.", "B."]);
  });
});
