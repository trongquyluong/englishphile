import type { ReactNode } from "react";

export function renderInlineText(text: string, emphasisLang?: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\((?:https:\/\/|\/(?!\/))[^)\s]+\))/g);
  return parts.map((part, index) => {
    if (index % 2 === 0) return part;
    if (part.startsWith("**")) return <strong key={index}>{renderInlineText(part.slice(2, -2))}</strong>;
    if (part.startsWith("*")) return <em key={index} lang={emphasisLang}>{part.slice(1, -1)}</em>;
    if (part.startsWith("`")) return <code key={index} lang="en" className="rounded bg-panel-muted px-1 break-words">{part.slice(1, -1)}</code>;
    const boundary = part.indexOf("](");
    return <a key={index} className="font-medium text-accent-strong underline underline-offset-4" href={part.slice(boundary + 2, -1)}>{part.slice(1, boundary)}</a>;
  });
}
