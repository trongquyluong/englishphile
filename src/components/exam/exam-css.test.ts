import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("keeps relational focus selectors valid without nesting :has()", () => {
  const css = readFileSync(new URL("../../app/exam.css", import.meta.url), "utf8");
  const parentheses: boolean[] = [];
  for (const [token] of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/:has\(|[()]/g)) {
    if (token === ")") parentheses.pop();
    else {
      if (token === ":has(") expect(parentheses).not.toContain(true);
      parentheses.push(token === ":has(");
    }
  }
  expect(css).toContain("#main-content [data-exam-focus]");
});
