import Link from "next/link";
import { renderInlineText } from "@/components/wiki/InlineText";
import { formatWikiDate } from "@/lib/wiki-content";
import type { LegalDocument } from "@/lib/legal/types";

export function LegalPage({ document, version, effectiveDate }: {
  document: LegalDocument;
  version: string;
  effectiveDate?: string;
}) {
  const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim();
  const operator = process.env.LEGAL_OPERATOR_NAME?.trim();
  const date = effectiveDate && /^\d{4}-\d{2}-\d{2}$/.test(effectiveDate) && Number.isFinite(Date.parse(effectiveDate))
    ? effectiveDate
    : undefined;

  return (
    <article className="mx-auto max-w-3xl space-y-6 pb-8">
      <header className="rounded-2xl border border-line bg-paper p-5 sm:p-8">
        <h1 className="font-serif text-4xl tracking-tight">{document.title}</h1>
        <p className="mt-3 text-sm text-ink-soft">
          Phiên bản {version} · {date ? <>Có hiệu lực từ <time dateTime={date}>{formatWikiDate(date)}</time></> : "Bản thảo đang được duyệt"}
        </p>
        {document.intro.map((text) => <p key={text} className="mt-4 leading-7 text-ink-soft">{renderInlineText(text)}</p>)}
        {operator ? <p className="mt-4 text-sm text-ink-soft">Người vận hành: {operator}</p> : null}
        <p className="mt-4 text-sm leading-6">
          <Link href="/contact" className="font-semibold text-accent-strong underline underline-offset-4">Liên hệ Englishphile</Link>
          {contact ? <> · <a href={"mailto:" + contact} className="break-all text-accent-strong underline underline-offset-4">{contact}</a></> : null}
        </p>
      </header>
      <nav aria-label="Mục lục" className="rounded-xl border border-line bg-panel px-5 py-4 sm:px-8">
        <p className="font-semibold">Mục lục</p>
        <ul className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
          {document.sections.map(({ id, title }) => (
            <li key={id}><a href={"#" + id} className="inline-block py-1 text-accent-strong underline-offset-4 hover:underline">{title}</a></li>
          ))}
        </ul>
      </nav>
      <div className="space-y-7 px-1 sm:px-4">
        {document.sections.map(({ id, title, blocks }) => (
          <section key={id} id={id} aria-labelledby={id + "-heading"} className="scroll-mt-28 space-y-3 leading-7 text-ink-soft">
            <h2 id={id + "-heading"} className="font-serif text-2xl font-semibold text-foreground">{title}</h2>
            {blocks.map((block, index) => {
              switch (block.type) {
                case "paragraph":
                  return <p key={index}>{renderInlineText(block.text)}</p>;
                case "list":
                  return <ul key={index} className="list-disc space-y-2 pl-6 marker:text-accent">
                    {block.items.map((text) => <li key={text}>{renderInlineText(text)}</li>)}
                  </ul>;
                case "table":
                  return <div key={index} role="region" aria-labelledby={id + "-heading"} tabIndex={0} className="overflow-x-auto rounded-lg border border-line">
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
