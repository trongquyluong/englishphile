// @vitest-environment happy-dom
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import WikiArticlePage, { generateMetadata } from "@/app/wiki/[slug]/page";
import WikiPage from "@/app/wiki/page";
import sitemap from "@/app/sitemap";
import { siteOrigin } from "@/lib/site-indexing";
import { formatWikiDate, getWikiArticle, getWikiArticles } from "@/lib/wiki-content";
import { wikiArticleImages, wikiImageDimensions } from "@/lib/wiki/images";

const articles = [
  { slug: "dao-ngu-trong-tieng-anh", queries: ["đảo ngữ", "dao ngu"], practice: "/gym/use-of-english" },
  { slug: "cach-lam-word-formation", queries: ["word formation", "bien doi tu"], practice: "/gym/use-of-english" },
  { slug: "cach-lam-cau-hoi-suy-luan-reading", queries: ["suy luận", "suy luan"], practice: "/gym/reading" },
  { slug: "cach-viet-agree-or-disagree-essay", queries: ["agree or disagree"], practice: "/gym/writing" },
  { slug: "cach-viet-doan-van-tieng-anh", queries: ["viết đoạn văn", "viet doan van"], practice: "/gym/writing" },
  { slug: "cach-viet-discussion-essay", queries: ["discussion essay", "discuss both views"], practice: "/gym/writing" },
  { slug: "cach-viet-summary-tieng-anh", queries: ["summary", "tóm tắt"], practice: "/gym/reading" },
  { slug: "cach-viet-problem-solution-essay", queries: ["problem solution", "problem–solution"], practice: "/gym/writing" },
  { slug: "cach-lam-bai-viet-lai-cau-tieng-anh", queries: ["viết lại câu", "viet lai cau", "sentence transformation"], practice: "/gym/writing?level=THCS&format=transformation" },
];

function parse(html: string) {
  return new DOMParser().parseFromString(html, "text/html");
}

async function renderArticle(slug: string) {
  return parse(renderToStaticMarkup(await WikiArticlePage({ params: Promise.resolve({ slug }) })));
}

afterEach(() => vi.unstubAllEnvs());

describe("Wiki images", () => {
  const slugs = Object.keys(wikiArticleImages);

  it("renders a cover on every Wiki card in the image pack", async () => {
    expect(slugs).toHaveLength(15);
    expect(slugs.toSorted()).toEqual(getWikiArticles().map(({ slug }) => slug).sort());
    const index = parse(renderToStaticMarkup(await WikiPage({ searchParams: Promise.resolve({}) })));
    for (const slug of slugs) {
      const cover = index.querySelector(`a[href="/wiki/${slug}"] img`);
      expect(cover?.getAttribute("alt")).toBe(wikiArticleImages[slug]?.cover.alt);
      expect(cover?.getAttribute("width")).toBe("1344");
      expect(cover?.getAttribute("height")).toBe("756");
    }
  });

  it.each(slugs)("renders and describes both JPGs for %s", async (slug) => {
    const images = wikiArticleImages[slug];
    expect(images).toBeDefined();
    if (!images) return;

    const { cover, inline } = images;
    const inlineDimensions = inline.dimensions ?? wikiImageDimensions;
    for (const [image, dimensions] of [[cover, wikiImageDimensions], [inline, inlineDimensions]] as const) {
      expect(image.src).toMatch(new RegExp(`^/images/wiki/${slug}/[a-z0-9-]+\\.jpg$`));
      expect(image.alt.trim()).not.toBe("");
      await expect(sharp("public" + image.src).metadata()).resolves.toMatchObject({
        format: "jpeg", ...dimensions,
      });
    }
    expect(inline.src).not.toBe(cover.src);
    expect(inline.caption.trim()).not.toBe("");

    const url = `https://englishphile.vn/images/wiki/${slug}/cover.jpg`;
    const shareImage = { url, width: 1344, height: 756, alt: cover.alt };
    const metadata = await generateMetadata({ params: Promise.resolve({ slug }) });
    expect(metadata.openGraph?.images).toEqual([shareImage]);
    expect(metadata.twitter).toMatchObject({ card: "summary_large_image", images: [shareImage] });

    const document = await renderArticle(slug);
    const coverElement = document.querySelector("article header img");
    expect(coverElement?.getAttribute("alt")).toBe(cover.alt);
    expect(coverElement?.getAttribute("loading")).toBe("eager");
    expect(coverElement?.getAttribute("fetchpriority")).toBe("high");

    const figure = document.querySelector(`section[id="${inline.afterSectionId}"] > figure`);
    expect(document.querySelectorAll("article figure")).toHaveLength(1);
    expect(figure?.previousElementSibling?.tagName).toBe("H2");
    expect(figure?.querySelector("figcaption")?.textContent).toBe(inline.caption);
    expect(figure?.querySelector("img")?.getAttribute("alt")).toBe(inline.alt);
    expect(figure?.querySelector("img")?.getAttribute("loading")).toBe("lazy");
    expect(figure?.querySelector("img")?.getAttribute("width")).toBe(String(inlineDimensions.width));
    expect(figure?.querySelector("img")?.getAttribute("height")).toBe(String(inlineDimensions.height));

    const structured = JSON.parse(document.querySelector('script[type="application/ld+json"]')!.textContent!);
    expect(structured["@graph"]).toContainEqual(expect.objectContaining({ "@type": "Article", image: url }));
  });

  it("renders the four-step infographic in the inference guide", async () => {
    const document = await renderArticle("cach-lam-cau-hoi-suy-luan-reading");
    const figure = document.querySelector("#cach-lam-cau-hoi-suy-luan-trong-bon-buoc > figure");
    const image = figure?.querySelector("img");
    const src = new URL(image?.getAttribute("src") ?? "", siteOrigin);

    expect(src.searchParams.get("url")).toBe("/images/wiki/cach-lam-cau-hoi-suy-luan-reading/4-buoc-xu-ly-suy-luan.jpg");
    expect(image?.getAttribute("alt")).toBe("Infographic quy trình 4 bước làm câu hỏi suy luận Reading: định vị dẫn chứng, soi từ chỉ mức độ, tự rút kết luận và loại bẫy suy diễn");
    expect(image?.getAttribute("width")).toBe("2688");
    expect(image?.getAttribute("height")).toBe("1512");
    expect(figure?.querySelector("figcaption")?.textContent).toBe("Quy trình 4 bước xử lý câu hỏi suy luận (Inference) bám sát dẫn chứng và tránh bẫy suy diễn.");
  });
});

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

  it.each([
    { slug: "cach-viet-doan-van-tieng-anh", model: "doan-van-mau-120-150-tu", paragraphs: 1 },
    { slug: "cach-viet-discussion-essay", model: "bai-mau-discussion-essay", paragraphs: 4 },
    { slug: "cach-viet-summary-tieng-anh", model: "bai-luyen-summary-75-90-tu", paragraphs: 1 },
    { slug: "cach-viet-problem-solution-essay", model: "bai-mau-problem-solution-essay", paragraphs: 4 },
  ])("renders the model and practice guidance as native disclosures for $slug", async ({ slug, model, paragraphs }) => {
    const document = await renderArticle(slug);
    expect(getWikiArticle(slug)?.category).toBe("writing");
    expect(document.querySelectorAll("article section details:not([open]) > summary")).toHaveLength(2);
    expect(document.querySelectorAll(`#${model} details p[lang=en]`)).toHaveLength(paragraphs);
    expect(document.querySelector("article table th[scope=col]")).not.toBeNull();
  });

  it("preserves the 16 paired prompts and answer disclosure for sentence transformation", async () => {
    const document = await renderArticle("cach-lam-bai-viet-lai-cau-tieng-anh");
    const exercise = document.getElementById("bai-luyen-viet-lai-cau-gom-16-cau")!;
    const lists = Array.from(exercise.querySelectorAll("ol[lang=en]"));
    expect(lists.map((list) => list.children.length)).toEqual([6, 10]);
    expect(lists[1]?.getAttribute("start")).toBe("7");
    const prompts = Array.from(exercise.querySelectorAll("ol[lang=en] > li"));
    expect(prompts.every((prompt) => prompt.classList.contains("whitespace-pre-line") && prompt.textContent!.split("\n").length === 2)).toBe(true);
    expect(exercise.textContent).toContain("2–7 từ");
    expect(document.getElementById("hai-dang-bai-viet-lai-cau-thuong-gap")?.textContent).toMatch(/2–5 từ.*3–6 từ/);

    const disclosure = exercise.querySelector("details:not([open])")!;
    expect(disclosure.querySelector("summary")?.textContent).toBe("Xem đáp án và giải thích từng câu");
    const answers = Array.from(disclosure.querySelectorAll("ol > li"), (answer) => answer.textContent);
    expect(answers).toHaveLength(16);
    expect(answers[7]).toMatch(/denied deleting.*denied having deleted/);
    expect(answers[8]).toMatch(/need not have printed.*đã xảy ra/);
    expect(answers[9]).toContain("Had it not been for");
    expect(answers[13]).toMatch(/was not until after.*that we counted/);
    expect(document.querySelectorAll("article table")).toHaveLength(3);
    expect(document.querySelectorAll("article blockquote[lang=en]")).toHaveLength(3);
    expect(document.querySelector('article a[href="/contests?level=thcs"]')).not.toBeNull();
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
