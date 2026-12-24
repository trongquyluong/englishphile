import { Fragment, type ReactNode } from "react";

export function ExamText({ text, formatted, renderText = (part) => part }: {
  text: string;
  formatted?: boolean;
  renderText?: (text: string, offset: number) => ReactNode;
}) {
  if (!formatted) return renderText(text, 0);
  let offset = 0;
  return text.split(/(\*\*[^*]+\*\*|(?<!_)__[^_]+__(?!_))/).map((part, index) => {
    const start = offset;
    offset += part.length;
    if (index % 2 === 0) return <Fragment key={index}>{renderText(part, start)}</Fragment>;
    const content = renderText(part.slice(2, -2), start + 2);
    if (part.startsWith("**")) return <strong key={index}>{content}</strong>;
    return <span key={index} className="underline">{content}</span>;
  });
}
