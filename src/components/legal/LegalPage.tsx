import Link from "next/link";
import { renderInlineText } from "@/components/wiki/InlineText";
import { formatWikiDate } from "@/lib/wiki-content";
import { supportEmail } from "@/lib/public-contact";
import type { LegalDocument } from "@/lib/legal/types";

const effectiveDate = "2026-12-12";
const operator = "Lương Trọng Quý";

export function LegalPage({ document }: { document: LegalDocument }) {

  return (
    <article className="reading-column mx-auto w-full space-y-7 pb-8">
      <header className="border-y border-line bg-paper p-4 sm:p-7">
        <h1 className="page-title">{document.title}</h1>
        <p className="mt-3 text-sm text-ink-soft">
          Có hiệu lực từ <time dateTime={effectiveDate}>{formatWikiDate(effectiveDate)}</time>
        </p>
        {document.intro.map((text) => <p key={text} className="mt-4 leading-7 text-ink-soft">{renderInlineText(text)}</p>)}
        <p className="mt-4 text-sm text-ink-soft">Người điều hành Englishphile là {operator}.</p>
        <p className="mt-4 text-sm leading-6">
          <Link href="/contact" className="font-semibold text-accent-strong underline underline-offset-4">Liên hệ Englishphile</Link>
          {" · "}<a href={"mailto:" + supportEmail} className="break-all text-accent-strong underline underline-offset-4">{supportEmail}</a>
        </p>
      </header>
      <nav aria-label="Mục lục" className="index-filter px-4 sm:px-7">
        <p className="font-semibold">Mục lục</p>
        <ul className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
          {document.sections.map(({ id, title }) => (
            <li key={id}><a href={"#" + id} className="inline-flex min-h-11 items-center text-accent-strong underline-offset-4 hover:underline">{title}</a></li>
          ))}
        </ul>
      </nav>
      <div className="space-y-8 px-1 sm:px-4">
        {document.sections.map(({ id, title, blocks }) => (
          <section key={id} id={id} aria-labelledby={id + "-heading"} className="wiki-heading space-y-4 leading-[1.7] text-foreground">
            <h2 id={id + "-heading"} className="section-title border-t border-line pt-4">{title}</h2>
            {blocks.map((block, index) => {
              switch (block.type) {
                case "paragraph":
                  return <p key={index}>{renderInlineText(block.text)}</p>;
                case "list":
                  return <ul key={index} className="list-disc space-y-2 pl-6 marker:text-accent">
                    {block.items.map((text) => <li key={text}>{renderInlineText(text)}</li>)}
                  </ul>;
                case "table":
                  return <div key={index} role="region" aria-labelledby={id + "-heading"} tabIndex={0} className="table-scroll border-y border-line">
                    <table className="w-full min-w-[30rem] text-left text-sm leading-6">
                      <thead className="bg-panel-muted"><tr>{block.headers.map((text) => <th key={text} scope="col" className="p-3">{text}</th>)}</tr></thead>
                      <tbody>{block.rows.map(([first, ...cells]) => <tr key={first} className="border-t border-line align-top">
                        <th scope="row" className="p-3 font-medium">{first}</th>
                        {cells.map((text) => <td key={text} className="p-3">{text}</td>)}
                      </tr>)}</tbody>
                    </table>
                  </div>;
              }
            })}
          </section>
        ))}
      </div>
    </article>
  );
}
