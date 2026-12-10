import type { ReactNode } from "react";

export function renderInlineText(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\((?:https:\/\/|\/(?!\/))[^)\s]+\))/g);
  return parts.map((part, index) => {
    if (index % 2 === 0) return part;
    if (part.startsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("*")) return <em key={index}>{part.slice(1, -1)}</em>;
    const boundary = part.indexOf("](");
    return <a key={index} className="font-medium text-accent-strong underline underline-offset-4" href={part.slice(boundary + 2, -1)}>{part.slice(1, boundary)}</a>;
  });
}
