import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  resolveRemainingAttempts,
  WritingGraderForm,
} from "@/components/writing/WritingGraderForm";
import type { WritingPrompt } from "@/lib/writing-prompts";

describe("Writing grader immediate quota transition", () => {
  it("uses the successful API remaining count immediately", () => {
    expect(resolveRemainingAttempts(1, 2, 2)).toBe(1);
    expect(resolveRemainingAttempts(0, 1, 2)).toBe(0);
  });

  it("uses an authoritative recoverable-failure remaining count immediately", () => {
    expect(resolveRemainingAttempts(2, 1, 2)).toBe(2);
    expect(resolveRemainingAttempts(1, 0, 2)).toBe(1);
  });

  it("keeps the current display for malformed or out-of-range responses", () => {
    expect(resolveRemainingAttempts("1", 2, 2)).toBe(2);
    expect(resolveRemainingAttempts(3, 2, 2)).toBe(2);
    expect(resolveRemainingAttempts(-1, 2, 2)).toBe(2);
  });

  it.each([true, false])("renders persisted feedback after refresh when enabled is %s", (enabled) => {
    const essayText = "PERSISTED-ESSAY-SENTINEL";
    const html = renderToStaticMarkup(
      createElement(WritingGraderForm, {
        enabled,
        isAuthenticated: true,
        prompt: {
          slug: "machines-at-home",
          title: "Machines at home",
          statement: "Do machines bring more advantages or disadvantages?",
          essayType: "Advantage–Disadvantage essay",
          targetWordCount: "250–300 từ",
          difficulty: "Chuyên",
        },
        quota: { remaining: 1, total: 2 },
        draftKey: "a".repeat(43),
        initialReview: {
          essayText,
          targetWordCount: "250-300",
          reviewTimestamp: Date.parse("2026-07-28T12:00:00.000Z"),
          result: {
            totalScore: 20,
            maxScore: 30,
            criteria: {
              content: { score: 6, maxScore: 9, comment: "Đúng trọng tâm." },
              organization: { score: 6, maxScore: 9, comment: "Bố cục rõ." },
              language: { score: 6, maxScore: 9, comment: "Ngôn ngữ phù hợp." },
              mechanics: { score: 2, maxScore: 3, comment: "Cần kiểm tra dấu câu." },
            },
            overallComment: "PERSISTED-FEEDBACK-SENTINEL",
            strengths: [],
            priorityIssues: [],
            detailedFeedback: [],
            nextPracticeTasks: [],
            warnings: [],
          },
        },
      }),
    );

    expect(html).toContain("Còn");
    expect(html).toContain("1/2 lượt chấm hôm nay");
    expect(html).toContain(essayText);
    expect(html).toContain("PERSISTED-FEEDBACK-SENTINEL");
    expect(html).toContain("Nhận xét chung");
    expect(html).toContain('id="writing-grade-result"');
    expect(html).not.toContain("Cloudflare");
    expect(html).not.toContain("Workers AI");
    expect(html).not.toContain("thông tin nhạy cảm");
    expect(html).not.toContain("Điểm do AI");
    expect(html).toContain("giúp bạn chọn nội dung cần luyện thêm");
    expect(html).not.toContain("Đáp án đúng");
    expect(html).not.toContain("Bài viết chính xác");
  });
});

describe("Writing grader availability", () => {
  const prompt: WritingPrompt = {
    slug: "practice-prompt",
    title: "Practice prompt",
    statement: "Describe your preferred study routine.",
    essayType: "Opinion essay",
    targetWordCount: "250–300 từ",
    difficulty: "Chuyên",
  };

  it.each([true, false])(
    "explains why submission is unavailable when authenticated is %s",
    (isAuthenticated) => {
      const html = renderToStaticMarkup(
        createElement(WritingGraderForm, {
          enabled: false,
          isAuthenticated,
          prompt,
          quota: null,
          draftKey: null,
          initialReview: null,
        }),
      );

      expect(html).toContain(isAuthenticated ? "Tính năng chấm bài Writing chưa sẵn sàng." : "để viết và nộp bài.");
      expect(html).toMatch(/<textarea[^>]* readOnly=""/i);
      if (isAuthenticated) expect(html).toMatch(/<button type="submit"[^>]* disabled=""/);
      expect(html).not.toContain("Cloudflare");
      expect(html).not.toContain("Workers AI");
    },
  );

  it.each([true, false])(
    "does not show an unavailable notice when enabled and authenticated is %s",
    (isAuthenticated) => {
      const html = renderToStaticMarkup(
        createElement(WritingGraderForm, {
          enabled: true,
          isAuthenticated,
          prompt,
          quota: null,
          draftKey: null,
          initialReview: null,
        }),
      );

      expect(html).not.toContain("Tính năng chấm bài Writing chưa sẵn sàng.");
      if (!isAuthenticated) expect(html).toContain('href="/auth/sign-in?next=%2Fgym%2Fwriting%2Fgrader%3Fprompt%3Dpractice-prompt"');
    },
  );
});
