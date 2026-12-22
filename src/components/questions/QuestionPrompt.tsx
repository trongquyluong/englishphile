export function QuestionPrompt({ text }: { text: string }) {
  return text.split(/(⟦[^⟦⟧]+⟧)/u).map((part, index) =>
    part.startsWith("⟦") && part.endsWith("⟧")
      ? <u key={index} className="underline-offset-4">{part.slice(1, -1)}</u>
      : part,
  );
}
