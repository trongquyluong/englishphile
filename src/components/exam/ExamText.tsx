import { Fragment } from "react";

export function ExamText({ text, formatted }: { text: string; formatted?: boolean }) {
  if (!formatted) return text;
  return text.split(/(\*\*[^*]+\*\*|(?<!_)__[^_]+__(?!_))/).map((part, index) => {
    if (index % 2 === 0) return <Fragment key={index}>{part}</Fragment>;
    if (part.startsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    return <span key={index} className="underline">{part.slice(2, -2)}</span>;
  });
}
