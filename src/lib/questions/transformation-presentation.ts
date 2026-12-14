export function transformationFrame(prompt: string, targetSentence: string | null) {
  const lines = prompt.split(/\r?\n/);
  const frameLine = lines.find(line => /^(?:Khung câu\s*[:：]|→)/i.test(line.trim()));
  const frame = frameLine?.trim().replace(/^(?:Khung câu\s*[:：]|→)\s*/i, "") ??
    (targetSentence && /_{2,}/.test(targetSentence) ? targetSentence : null);
  const fixed = frame?.split(/_{2,}/);
  return {
    original: lines.filter(line => line !== frameLine).join("\n").trim(),
    blank: fixed?.length === 2 ? { prefix: fixed[0], suffix: fixed[1] } : null,
  };
}

export function transformationGap(value: string, blank: { prefix: string; suffix: string }) {
  if (value.toLocaleLowerCase("en").startsWith(blank.prefix.toLocaleLowerCase("en")) &&
    value.toLocaleLowerCase("en").endsWith(blank.suffix.toLocaleLowerCase("en"))) {
    return value.slice(blank.prefix.length, blank.suffix ? -blank.suffix.length : undefined);
  }
  return value;
}
