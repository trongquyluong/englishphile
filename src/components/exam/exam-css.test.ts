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

it("scopes the compact exam labels to narrow viewports", () => {
  const css = readFileSync(new URL("../../app/exam.css", import.meta.url), "utf8");
  const compact = css.slice(css.indexOf("@media (width <= 360px)"), css.indexOf(".exam-tool {"));
  expect(css).toMatch(/\.exam-login-compact\s*\{\s*display: none;/);
  expect(compact).toMatch(/\.exam-topbar-exit-text, \.exam-login-label\s*\{\s*display: none;/);
  expect(compact).toMatch(/\.exam-login-compact\s*\{\s*display: inline;/);
});
