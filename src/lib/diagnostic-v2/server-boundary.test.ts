import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { getRecording, learnerView, playPilot, startPilot } from "./service";
import { POST as updateRoute } from "../../app/api/diagnostic-v2/route";
import { POST as reviewRoute } from "../../app/api/admin/diagnostic-v2/route";

const mock = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  rate: vi.fn(),
  validateOrigin: vi.fn(),
  createMany: vi.fn(),
  findUniqueOrThrow: vi.fn(),
  findUnique: vi.fn(),
  findRecording: vi.fn(),
  queryRaw: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mock.getCurrentUser, isContentAdminUser: () => false }));
vi.mock("@/lib/security/request-origin", () => ({ validateRequestOrigin: mock.validateOrigin, getOriginErrorMessage: () => "Yêu cầu không hợp lệ." }));
vi.mock("@/lib/security/rate-limit", () => ({ checkConfiguredRateLimit: mock.rate }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    diagnosticV2Attempt: { createMany: mock.createMany, findUniqueOrThrow: mock.findUniqueOrThrow, findUnique: mock.findUnique },
    diagnosticV2Recording: { findFirst: mock.findRecording },
    $transaction: (action: (tx: unknown) => unknown) => action({ $queryRaw: mock.queryRaw }),
  },
}));

function request() {
  return new Request("http://localhost/api/diagnostic-v2", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ operation: "start", skill: "READING" }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("VERCEL_ENV", undefined);
  vi.stubEnv("DIAGNOSTIC_V2_PILOT_ENABLED", "1");
  vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
  mock.getCurrentUser.mockResolvedValue({ id: "learner", role: "STUDENT" });
  mock.validateOrigin.mockResolvedValue({ valid: true });
  mock.rate.mockResolvedValue({ status: "allowed" });
});
afterEach(() => vi.unstubAllEnvs());

it("rejects the pilot route before auth or database access in Production", async () => {
  vi.stubEnv("VERCEL_ENV", "production");
  expect((await updateRoute(request())).status).toBe(404);
  expect(mock.getCurrentUser).not.toHaveBeenCalled();
  expect(mock.createMany).not.toHaveBeenCalled();
});

it("enforces the Listening flag on start, resume/read and audio delivery", async () => {
  await expect(startPilot("learner", "LISTENING")).rejects.toMatchObject({ status: 404 });
  await expect(learnerView("learner", "LISTENING")).resolves.toBeNull();
  mock.queryRaw.mockResolvedValue([{ id: "listening", skill: "LISTENING", status: "IN_PROGRESS" }]);
  await expect(playPilot("learner", {
    id: "listening", sourceId: "welcome", playId: "00000000-0000-4000-8000-000000000000",
  })).rejects.toMatchObject({ status: 404 });
  expect(mock.createMany).not.toHaveBeenCalled();
  expect(mock.findUnique).not.toHaveBeenCalled();
});

it("keeps Reading available when Listening is off and rejects cross-origin writes", async () => {
  mock.findUniqueOrThrow.mockResolvedValue({ id: "reading" });
  expect((await updateRoute(request())).status).toBe(200);
  mock.validateOrigin.mockResolvedValue({ valid: false, reason: "cross-site" });
  expect((await updateRoute(request())).status).toBe(403);
  expect(mock.createMany).toHaveBeenCalledTimes(1);
});

it("denies unassigned review API callers and scopes reads to the owner or an authorised pending reviewer", async () => {
  expect((await reviewRoute(request())).status).toBe(404);
  mock.findRecording.mockResolvedValue(null);
  await expect(getRecording("learner", null, "speaking", "talk")).resolves.toBeNull();
  expect(mock.findRecording.mock.lastCall?.[0].where.attempt.OR).toEqual([{ userId: "learner" }]);
  await getRecording("reviewer", "FIRST", "speaking", "talk");
  expect(mock.findRecording.mock.lastCall?.[0].where.attempt.OR).toEqual([{ userId: "reviewer" }, { status: "PENDING" }]);
});
