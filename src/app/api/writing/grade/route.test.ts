import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { projectionFixture } from "@/lib/gym/contest-projection.fixture";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  gradeEssay: vi.fn(),
  requestWritingJson: vi.fn(),
  getWritingGlobalDailyLimit: vi.fn(),
  isWritingGraderEnabled: vi.fn(),
  getCurrentUser: vi.fn(),
  validateRequestOrigin: vi.fn(),
  checkConfiguredRateLimit: vi.fn(),
  reserveRateLimits: vi.fn(),
  reserveWritingQuota: vi.fn(),
  markProviderStarted: vi.fn(),
  releaseProviderStartedWritingReservation: vi.fn(),
  cancelWritingReservation: vi.fn(),
  getWritingQuotaStatus: vi.fn(),
  persistCompletedWritingSubmission: vi.fn(),
  createWritingSubmission: vi.fn(),
  findWritingSubmission: vi.fn(),
  findContests: vi.fn(),
}));

vi.mock("@/lib/ai/writing-grader", () => {
  class WritingGraderError extends Error {
    constructor(
      public code: string,
      message: string,
    ) {
      super(message);
    }
  }
  return {
    gradeEssay: mocks.gradeEssay,
    requestWritingJson: mocks.requestWritingJson,
    writingPracticeV2Enabled: () => process.env.WRITING_GRADER_V2_ENABLED === "1",
    getWritingGlobalDailyLimit: mocks.getWritingGlobalDailyLimit,
    isWritingGraderEnabled: mocks.isWritingGraderEnabled,
    WritingGraderError,
  };
});

vi.mock("@/lib/auth/session", () => ({
  getCurrentUser: mocks.getCurrentUser,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { writingSubmission: { create: mocks.createWritingSubmission, findFirst: mocks.findWritingSubmission }, contest: { findMany: mocks.findContests } },
}));
vi.mock("@/lib/streak/service", () => ({ recordSubmissionActivity: vi.fn() }));

vi.mock("@/lib/security/request-origin", () => ({
  validateRequestOrigin: mocks.validateRequestOrigin,
  getOriginErrorMessage: () => "Nguồn yêu cầu không hợp lệ.",
}));

vi.mock("@/lib/security/rate-limit", () => ({
  checkConfiguredRateLimit: mocks.checkConfiguredRateLimit,
  reserveRateLimits: mocks.reserveRateLimits,
  RATE_LIMITS: {
    WRITING_GRADE: (userId: string) => ({ action: "writing-grade", subject: userId }),
    WRITING_GRADE_GLOBAL: { action: "writing-grade-global", subject: "global" },
    WRITING_GRADE_DAILY_GLOBAL: (quotaKey: string, limit: number) => ({
      action: "writing-grade-daily-global",
      subject: quotaKey,
      limit,
    }),
  },
}));

vi.mock("@/lib/security/writing-quota", () => ({
  reserveWritingQuota: mocks.reserveWritingQuota,
  markProviderStarted: mocks.markProviderStarted,
  releaseProviderStartedWritingReservation:
    mocks.releaseProviderStartedWritingReservation,
  cancelWritingReservation: mocks.cancelWritingReservation,
  getWritingQuotaStatus: mocks.getWritingQuotaStatus,
  persistCompletedWritingSubmission: mocks.persistCompletedWritingSubmission,
}));

vi.mock("@/lib/writing-prompts", async original => {
  const actual = await original<typeof import("@/lib/writing-prompts")>();
  const baseFixture = actual.getWritingPromptBySlug("machines-at-home");
  return {
    ...actual,
    getWritingPromptBySlug: (slug: string) => slug === "active-writing-fixture" && baseFixture
      ? { ...baseFixture, slug }
      : actual.getWritingPromptBySlug(slug),
  };
});

import { POST } from "@/app/api/writing/grade/route";
import {
  WritingGraderError,
  type WritingGraderErrorCode,
} from "@/lib/ai/writing-grader";

const gradeResult = {
  totalScore: 20,
  maxScore: 30,
  criteria: {
    content: { score: 6, maxScore: 9, comment: "Ổn." },
    organization: { score: 6, maxScore: 9, comment: "Ổn." },
    language: { score: 6, maxScore: 9, comment: "Ổn." },
    mechanics: { score: 2, maxScore: 3, comment: "Ổn." },
  },
  overallComment: "Cần phát triển thêm dẫn chứng.",
  strengths: [],
  priorityIssues: [],
  detailedFeedback: [],
  nextPracticeTasks: [],
  warnings: [],
};
const persistedReviewTimestamp = Date.parse("2026-07-28T12:00:00.000Z");

function request(targetWordCount = "250-300", promptSlug = "active-writing-fixture") {
  return new Request("http://localhost/api/writing/grade", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      promptSlug,
      targetWordCount,
      essayText: "Machines can save time for families and reduce repetitive household work. ".repeat(
        14,
      ),
    }),
  });
}

describe("Writing grade route daily quota boundaries", () => {
  it("persists an Admin grade without consuming a Writing reservation or rate-limit bucket", async () => {
    mocks.getCurrentUser.mockResolvedValue({ id: "admin-qa", role: "ADMIN" });
    mocks.reserveRateLimits.mockResolvedValue({ status: "rate-limited" });
    mocks.checkConfiguredRateLimit.mockResolvedValue({ status: "rate-limited" });
    mocks.reserveWritingQuota.mockResolvedValue({ allowed: false, reason: "quota-exceeded", remaining: 0 });
    mocks.gradeEssay.mockImplementationOnce(async (_input, options) => {
      expect(options).toMatchObject({ rateLimitExempt: true, authorizeFallback: undefined });
      return { ...gradeResult, model: "synthetic-fallback-model" };
    });
    mocks.createWritingSubmission.mockResolvedValue({ createdAt: new Date(persistedReviewTimestamp) });
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ result: gradeResult, reviewTimestamp: persistedReviewTimestamp });
    for (const spy of [mocks.reserveRateLimits, mocks.checkConfiguredRateLimit, mocks.reserveWritingQuota,
      mocks.markProviderStarted, mocks.persistCompletedWritingSubmission, mocks.getWritingQuotaStatus]) {
      expect(spy).not.toHaveBeenCalled();
    }
    expect(mocks.createWritingSubmission).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      userId: "admin-qa", resultJson: expect.objectContaining({ grader: expect.objectContaining({ model: "synthetic-fallback-model" }) }),
    }) }));
  });
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("WRITING_GRADER_V2_ENABLED", "1");
    mocks.reserveRateLimits.mockResolvedValue({ status: "allowed" });
    mocks.validateRequestOrigin.mockResolvedValue({ valid: true });
    mocks.getCurrentUser.mockResolvedValue({ id: "user-1", role: "STUDENT" });
    mocks.isWritingGraderEnabled.mockReturnValue(true);
    mocks.getWritingGlobalDailyLimit.mockReturnValue(100);
    mocks.checkConfiguredRateLimit.mockResolvedValue({
      status: "allowed",
      remaining: 1,
      retryAfterSeconds: 0,
    });
    mocks.reserveWritingQuota.mockResolvedValue({
      allowed: true,
      reservationId: "reservation-1",
      remaining: 1,
    });
    mocks.markProviderStarted.mockResolvedValue(true);
    mocks.releaseProviderStartedWritingReservation.mockResolvedValue(true);
    mocks.getWritingQuotaStatus.mockResolvedValue({
      used: 1,
      remaining: 1,
      total: 2,
    });
    mocks.gradeEssay.mockResolvedValue({ ...gradeResult, model: "synthetic-model" });
    mocks.persistCompletedWritingSubmission.mockResolvedValue({
      id: "submission-1",
      createdAt: new Date(persistedReviewTimestamp),
    });
  });

  afterEach(() => vi.unstubAllEnvs());

  it("rejects retired beta prompts before quota reservation, provider, or persistence", async () => {
    expect((await POST(request("250-300", "machines-at-home"))).status).toBe(410);
    expect(mocks.checkConfiguredRateLimit).not.toHaveBeenCalled();
    expect(mocks.reserveWritingQuota).not.toHaveBeenCalled();
    expect(mocks.gradeEssay).not.toHaveBeenCalled();
    expect(mocks.persistCompletedWritingSubmission).not.toHaveBeenCalled();
  });

  it("checks the global UTC-day allowance after reserving and before starting the provider", async () => {
    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(mocks.reserveRateLimits).toHaveBeenCalledTimes(1);
    expect(mocks.reserveRateLimits.mock.calls[0][0]).toMatchObject([
      { action: "writing-grade", subject: "user-1" }, { action: "writing-grade-global", subject: "global" },
    ]);
    expect(mocks.checkConfiguredRateLimit).toHaveBeenCalledTimes(1);
    expect(mocks.checkConfiguredRateLimit.mock.calls[0][0]).toMatchObject({
      action: "writing-grade-daily-global",
      limit: 100,
    });
    expect(mocks.reserveWritingQuota.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.checkConfiguredRateLimit.mock.invocationCallOrder[0],
    );
    expect(mocks.checkConfiguredRateLimit.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.markProviderStarted.mock.invocationCallOrder[0],
    );
    expect(mocks.markProviderStarted.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.gradeEssay.mock.invocationCallOrder[0],
    );
    expect(await response.json()).toEqual({
      result: gradeResult,
      reviewTimestamp: persistedReviewTimestamp,
      remaining: 1,
      submissionId: "submission-1",
      upgrades: { suggestions: [], savedIds: [] },
    });
    expect(mocks.persistCompletedWritingSubmission).toHaveBeenCalledTimes(1);
    expect(
      mocks.releaseProviderStartedWritingReservation,
    ).not.toHaveBeenCalled();
  });

  it("uses the server bank's target and keeps grader metadata out of the learner response", async () => {
    vi.stubEnv("WRITING_GRADER_V2_ENABLED", "1");
    try {
      const response = await POST(request("300-350"));
      expect(response.status).toBe(200);
      expect(mocks.gradeEssay).toHaveBeenCalledWith(expect.objectContaining({
        bankWordTarget: "250–300 từ", targetWordCount: "250-300",
      }), expect.objectContaining({ authorizeFallback: expect.any(Function), rateLimitExempt: false }));
      expect(mocks.persistCompletedWritingSubmission.mock.calls[0][2]).toMatchObject({
        targetWordCount: "250-300",
        resultJson: { totalScore: 20, grader: { schemaVersion: 2, rubricVersion: "practice-30-v1", model: "synthetic-model" } },
      });
      expect(await response.json()).toEqual({
        result: gradeResult, reviewTimestamp: persistedReviewTimestamp, remaining: 1,
        submissionId: "submission-1", upgrades: { suggestions: [], savedIds: [] },
      });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("rejects a revision of a submission outside the authenticated user's prompt", async () => {
    mocks.findWritingSubmission.mockResolvedValueOnce(null);
    const original = await request().json();
    const response = await POST(new Request("http://localhost/api/writing/grade", {
      method: "POST", body: JSON.stringify({ ...original, revisedFromId: "another-users-submission" }),
    }));
    expect(response.status).toBe(404);
    expect(mocks.findWritingSubmission).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: "user-1", promptSlug: "active-writing-fixture", id: "another-users-submission" },
    }));
    expect(mocks.gradeEssay).not.toHaveBeenCalled();
    expect(mocks.persistCompletedWritingSubmission).not.toHaveBeenCalled();
  });

  it("releases an unstarted user reservation when the site-wide free allowance is exhausted", async () => {
    mocks.checkConfiguredRateLimit
      .mockResolvedValueOnce({
        status: "rate-limited",
        remaining: 0,
        retryAfterSeconds: 86_400,
      });

    const response = await POST(request());

    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({
      error: "Hệ thống đã dùng hết lượt chấm bài hôm nay. Hãy quay lại vào ngày mai.",
      remaining: 1,
    });
    expect(mocks.cancelWritingReservation).toHaveBeenCalledWith(
      "reservation-1",
      "user-1",
    );
    expect(mocks.markProviderStarted).not.toHaveBeenCalled();
    expect(mocks.gradeEssay).not.toHaveBeenCalled();
  });

  it("fails closed and releases the reservation when the global allowance store fails", async () => {
    mocks.checkConfiguredRateLimit
      .mockResolvedValueOnce({
        status: "infrastructure-error",
        retryAfterSeconds: 30,
      });

    const response = await POST(request());

    expect(response.status).toBe(503);
    expect(mocks.cancelWritingReservation).toHaveBeenCalledWith(
      "reservation-1",
      "user-1",
    );
    expect(mocks.gradeEssay).not.toHaveBeenCalled();
  });

  it("reports the two-attempt learner policy without reaching the global allowance", async () => {
    mocks.reserveWritingQuota.mockResolvedValue({
      allowed: false,
      reason: "quota-exceeded",
      remaining: 0,
    });

    const response = await POST(request());

    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({
      error: "Bạn đã dùng hết 2 lượt chấm Writing hôm nay. Hãy quay lại vào ngày mai.",
      remaining: 0,
    });
    expect(mocks.checkConfiguredRateLimit).not.toHaveBeenCalled();
    expect(mocks.gradeEssay).not.toHaveBeenCalled();
  });

  it.each([null, "32", "999999"])("rejects actual oversized bodies with Content-Length %s before decoding", async (length) => {
    const headers = length ? { "Content-Length": length } : undefined;
    const body = "x".repeat(190_000);
    const req = new Request("http://localhost/api/writing/grade", { method: "POST", headers, body });
    const parse = vi.spyOn(JSON, "parse");
    try {
      expect((await POST(req)).status).toBe(413);
      expect(parse).not.toHaveBeenCalled();
    } finally {
      parse.mockRestore();
    }
    expect(mocks.reserveWritingQuota).not.toHaveBeenCalled();
    expect(mocks.gradeEssay).not.toHaveBeenCalled();
  });

  it.each([401, 429])("returns %s before acquiring the body reader", async (status) => {
    if (status === 401) mocks.getCurrentUser.mockResolvedValueOnce(null);
    else mocks.reserveRateLimits.mockResolvedValueOnce({ status: "rate-limited", retryAfterSeconds: 60 });
    const req = request();
    const getReader = vi.spyOn(req.body!, "getReader");
    expect((await POST(req)).status).toBe(status);
    expect(getReader).not.toHaveBeenCalled();
    expect(mocks.reserveWritingQuota).not.toHaveBeenCalled();
    expect(mocks.gradeEssay).not.toHaveBeenCalled();
  });

  it("rejects malformed input without reserving a grade or calling the provider", async () => {
    const req = new Request("http://localhost/api/writing/grade", { method: "POST", body: "{" });
    expect((await POST(req)).status).toBe(400);
    expect(mocks.reserveRateLimits).toHaveBeenCalledTimes(1);
    expect(mocks.reserveWritingQuota).not.toHaveBeenCalled();
    expect(mocks.gradeEssay).not.toHaveBeenCalled();
  });

  it.each<[WritingGraderErrorCode, number]>([
    ["NOT_CONFIGURED", 503],
    ["PROVIDER_RATE_LIMITED", 429],
    ["CONTENT_BLOCKED", 422],
    ["INVALID_RESPONSE", 502],
    ["NETWORK_ERROR", 504],
    ["PROVIDER_ERROR", 502],
  ])("returns product-safe copy for grader error %s", async (code, expectedStatus) => {
    mocks.gradeEssay.mockRejectedValue(
      new WritingGraderError(code, "INTERNAL-PROVIDER-SENTINEL"),
    );

    const response = await POST(request());
    const body = await response.json();

    expect(response.status).toBe(expectedStatus);
    expect(body.error).toEqual(expect.any(String));
    expect(body.remaining).toBe(1);
    expect(body.error).not.toMatch(/\bAI\b|Cloudflare|provider|server/i);
    expect(JSON.stringify(body)).not.toContain("INTERNAL-PROVIDER-SENTINEL");
    expect(
      mocks.releaseProviderStartedWritingReservation,
    ).toHaveBeenCalledWith("reservation-1", "user-1");
    expect(mocks.persistCompletedWritingSubmission).not.toHaveBeenCalled();
    expect(
      mocks.checkConfiguredRateLimit.mock.calls.filter(
        ([config]) => config.action === "writing-grade-daily-global",
      ),
    ).toHaveLength(1);
  });

  it("keeps failure quota conservative when exact reservation release is not confirmed", async () => {
    mocks.gradeEssay.mockRejectedValue(
      new WritingGraderError("INVALID_RESPONSE", "internal"),
    );
    mocks.releaseProviderStartedWritingReservation.mockResolvedValue(false);
    mocks.getWritingQuotaStatus.mockResolvedValue({
      used: 2,
      remaining: 0,
      total: 2,
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const response = await POST(request());

    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ remaining: 0 });
    expect(
      mocks.releaseProviderStartedWritingReservation,
    ).toHaveBeenCalledWith("reservation-1", "user-1");
  });

  it("releases the learner reservation after a persistence failure without refunding the global attempt", async () => {
    const sentinel = "PERSISTENCE-SENSITIVE-SENTINEL";
    const logger = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.persistCompletedWritingSubmission.mockRejectedValue(
      new Error(sentinel),
    );
    mocks.getWritingQuotaStatus.mockResolvedValue({
      used: 0,
      remaining: 2,
      total: 2,
    });

    const response = await POST(request());
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body.remaining).toBe(2);
    expect(body.error).not.toContain(sentinel);
    expect(
      mocks.releaseProviderStartedWritingReservation,
    ).toHaveBeenCalledWith("reservation-1", "user-1");
    expect(
      mocks.checkConfiguredRateLimit.mock.calls.filter(
        ([config]) => config.action === "writing-grade-daily-global",
      ),
    ).toHaveLength(1);
    expect(JSON.stringify(logger.mock.calls)).not.toContain(sentinel);
  });

  it("cannot persist more than two successful daily grades across concurrent requests", async () => {
    let nextReservation = 0;
    mocks.reserveWritingQuota.mockImplementation(async () => {
      nextReservation += 1;
      return nextReservation <= 2
        ? {
            allowed: true,
            reservationId: `reservation-${nextReservation}`,
            remaining: 2 - nextReservation,
          }
        : {
            allowed: false,
            reason: "quota-exceeded",
            remaining: 0,
          };
    });
    mocks.getWritingQuotaStatus.mockResolvedValue({
      used: 2,
      remaining: 0,
      total: 2,
    });

    const responses = await Promise.all(
      Array.from({ length: 8 }, () => POST(request())),
    );

    expect(responses.filter((response) => response.status === 200)).toHaveLength(2);
    expect(responses.filter((response) => response.status === 429)).toHaveLength(6);
    expect(mocks.persistCompletedWritingSubmission).toHaveBeenCalledTimes(2);
    expect(
      mocks.persistCompletedWritingSubmission.mock.calls.map(([reservationId]) => reservationId),
    ).toEqual(["reservation-1", "reservation-2"]);
  });

  it("runs proofreading then assessment on a projected report and persists a new learner-safe grade without admin quota", async () => {
    const slug = "contest-writing:archive-thpt:report";
    mocks.findContests.mockResolvedValue([projectionFixture("THPT")]);
    const proofread = { tasks: { [slug]: {
      errors: [{ quote: "Machines is useful", fix: "Machines are useful", category: "grammar", severity: "major", reason: "Cần chia động từ số nhiều." }],
      improvements: [{ quote: "A nice outcome", fix: "A favourable outcome", reason: "Dùng từ cụ thể hơn." }],
    } } };
    const assessment = { tasks: { [slug]: {
      strengths: [{ quote: "Household participation grew", reason: "Nêu được xu hướng." }],
      bands: { task: "adequate", coherence: "clear", vocabulary: "b2_solid", grammar: "noticeable_errors" },
      comments: { summary: "Xem lại độ chính xác.", task: "Có tổng quan.", coherence: "Bố cục rõ.", vocabulary: "Từ đúng.", grammar: "Chú ý số nhiều." },
      revisionPlan: ["Sửa hòa hợp chủ vị."],
    } } };
    mocks.getCurrentUser.mockResolvedValue({ id: "admin", role: "ADMIN" });
    mocks.isWritingGraderEnabled.mockReturnValue(true);
    mocks.validateRequestOrigin.mockResolvedValue({ valid: true });
    mocks.createWritingSubmission.mockResolvedValue({ createdAt: new Date(persistedReviewTimestamp) });
    mocks.requestWritingJson.mockReset();
    mocks.requestWritingJson
      .mockResolvedValueOnce({ value: proofread, model: "synthetic-70b", finishReason: "stop" })
      .mockResolvedValueOnce({ value: assessment, model: "synthetic-70b", finishReason: "stop" });
    const essayText = "Machines is useful. A nice outcome followed. Household participation grew. " +
      "The table compares results across several districts and years. ".repeat(12).trimEnd();

    const response = await POST(new Request("http://localhost/api/writing/grade", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ promptSlug: slug, essayText, targetWordCount: "150-200" }),
    }));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(mocks.requestWritingJson).toHaveBeenCalledTimes(2);
    expect(mocks.requestWritingJson.mock.calls[1][1]).toContain("verifiedErrors");
    expect(mocks.requestWritingJson.mock.calls[1][1]).toContain("District");
    expect(mocks.reserveWritingQuota).not.toHaveBeenCalled();
    expect(body.result.annotations.map((note: { kind: string }) => note.kind)).toEqual(["error", "improve", "praise"]);
    expect(body).not.toHaveProperty("rubric");
    expect(JSON.stringify(body)).not.toContain("synthetic-70b");
    expect(mocks.createWritingSubmission).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ essayText, promptText: "", resultJson: expect.objectContaining({
        grader: expect.objectContaining({ promptVersion: "practice-writing-bands-v2" }),
      }) }),
    }));
  });
});
