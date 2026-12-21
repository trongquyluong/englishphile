import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  user: vi.fn(), check: vi.fn(), start: vi.fn(), change: vi.fn(), grade: vi.fn(), origin: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/lib/security/rate-limit", () => ({ checkConfiguredRateLimit: mocks.check }));
vi.mock("@/lib/security/request-origin", () => ({
  validateRequestOrigin: mocks.origin, getOriginErrorMessage: () => "Nguồn không hợp lệ.",
}));
vi.mock("@/lib/timed-mock/feature", () => ({ timedMockEnabled: () => true }));
vi.mock("@/lib/timed-mock/service", () => ({
  startMock: mocks.start, changeMock: mocks.change, MockConflict: class extends Error {},
}));
vi.mock("@/lib/timed-mock/grading", () => ({ gradeMockWriting: mocks.grade }));
vi.mock("@/lib/mastery/service", () => ({ getTimedMockPersonalBestForState: () => null }));

import { POST } from "./route";

const slug = "synthetic-writing";
function request(operation: string, extras: Record<string, unknown> = {}) {
  return POST(new Request("http://localhost/api/contests/mock/" + slug, {
    method: "POST", body: JSON.stringify({ operation, attempt: "attempt", ...extras }),
  }), { params: Promise.resolve({ slug }) });
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.origin.mockResolvedValue({ valid: true });
  mocks.check.mockResolvedValue({ status: "rate-limited" });
});

it("lets Admin start, submit and grade without a bucket and rejects the retired regrade operation", async () => {
  mocks.user.mockResolvedValue({ id: "owner", role: "ADMIN" });
  for (const operation of ["start", "submit", "grade"])
    expect((await request(operation, { role: "STUDENT" })).status).toBe(200);
  expect((await request("regrade")).status).toBe(400);
  expect(mocks.check).not.toHaveBeenCalled();
  expect(mocks.start).toHaveBeenCalledWith(slug, "owner");
  expect(mocks.change).toHaveBeenCalledWith(slug, "attempt", "owner", { operation: "submit", attempt: "attempt" });
  expect(mocks.grade).toHaveBeenCalledExactlyOnceWith(slug, "attempt", "owner");
});

it("keeps learner limits and ignores a client-provided Admin role", async () => {
  mocks.user.mockResolvedValue({ id: "student", role: "STUDENT" });
  expect((await request("start", { role: "ADMIN" })).status).toBe(429);
  expect((await request("submit", { admin: true })).status).toBe(429);
  expect(mocks.start).not.toHaveBeenCalled();
  expect(mocks.change).not.toHaveBeenCalled();
  mocks.check.mockResolvedValue({ status: "allowed" });
  expect((await request("regrade", { admin: true })).status).toBe(400);
  expect(mocks.grade).not.toHaveBeenCalled();
});
