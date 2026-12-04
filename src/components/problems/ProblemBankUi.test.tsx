import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AuthForm } from "@/components/auth/AuthForm";
import { ProblemFilters } from "@/components/problems/ProblemFilters";
import { ProblemTable } from "@/components/problems/ProblemTable";

describe("Problem Bank & Auth UI regressions", () => {
  it("renders question count in ProblemTable and clear-filter link in ProblemFilters when filters are active", () => {
    const filterHtml = renderToStaticMarkup(
      <ProblemFilters
        topics={[{ id: "t1", name: "Collocations", slug: "collocations" }]}
        sources={[{ id: "s1", name: "XL001" }]}
        values={{ difficulty: "CHUYEN", type: "MCQ" }}
        listeningEnabled
        hasActiveFilters
      />,
    );
    expect(filterHtml).toContain('name="type"');
    expect(filterHtml).toContain("Xóa bộ lọc");
    expect(filterHtml).toContain('href="/problems"');

    const tableHtml = renderToStaticMarkup(
      <ProblemTable
        problems={[
          {
            id: "p1",
            title: "XL001 MCQ Chuyên 01",
            slug: "xl001-mcq-chuyen-01",
            skillType: "MULTIPLE_CHOICE",
            difficulty: "CHUYEN",
            questionCount: 4,
            acceptanceRate: 0.75,
            sourceCollection: { name: "XL001" },
            problemTopics: [{ topic: { name: "Vocabulary", slug: "vocabulary" } }],
            status: "SOLVED",
          },
        ]}
      />,
    );
    expect(tableHtml).toContain("4 câu");
    expect(tableHtml).toContain("XL001 MCQ Chuyên 01");
  });

  it("renders GOV.UK error summary and field error binding on sign-up without revealing account existence on sign-in", () => {
    const signUpHtml = renderToStaticMarkup(
      <AuthForm
        mode="sign-up"
        action={vi.fn()}
        error="Tên người dùng cần ít nhất 3 ký tự và chỉ dùng chữ, số hoặc dấu gạch dưới."
      />,
    );
    expect(signUpHtml).toContain('role="alert"');
    expect(signUpHtml).toContain('href="#auth-username"');
    expect(signUpHtml).toContain('aria-invalid="true"');
    expect(signUpHtml).toContain('id="auth-username-error"');

    const signInHtml = renderToStaticMarkup(
      <AuthForm
        mode="sign-in"
        action={vi.fn()}
        error="Email hoặc mật khẩu không đúng."
      />,
    );
    expect(signInHtml).toContain('role="alert"');
    expect(signInHtml).not.toContain('href="#auth-email"');
    expect(signInHtml).not.toContain('aria-invalid="true"');
  });
});
