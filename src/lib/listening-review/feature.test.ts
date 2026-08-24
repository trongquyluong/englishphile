import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import {
  decideListeningReviewFeature,
  ListeningReviewFeatureUnavailableError,
  requireListeningReviewFeature,
} from "@/lib/listening-review/feature";

describe("Listening review feature policy", () => {
  it.each([
    [{ NODE_ENV: "production", VERCEL_ENV: "production", LISTENING_REVIEW_WORKFLOW_ENABLED: "1" }, "PRODUCTION"],
    [{ NODE_ENV: "production", VERCEL_ENV: "preview", LISTENING_REVIEW_WORKFLOW_ENABLED: "0" }, "FLAG_OFF"],
    [{ NODE_ENV: "development", LISTENING_REVIEW_WORKFLOW_ENABLED: "0" }, "FLAG_OFF"],
    [{ NODE_ENV: "test", LISTENING_REVIEW_WORKFLOW_ENABLED: "1" }, "NOT_PREVIEW"],
  ] as const)("fails closed for %o", (environment, reason) => {
    expect(decideListeningReviewFeature(environment)).toEqual({ enabled: false, reason });
    expect(() => requireListeningReviewFeature(environment)).toThrow(ListeningReviewFeatureUnavailableError);
  });

  it.each([
    { NODE_ENV: "development", LISTENING_REVIEW_WORKFLOW_ENABLED: "1" },
    { NODE_ENV: "production", VERCEL_ENV: "preview", LISTENING_REVIEW_WORKFLOW_ENABLED: "1" },
  ])("enables only local development or Vercel Preview", (environment) => {
    expect(decideListeningReviewFeature(environment)).toEqual({ enabled: true, reason: "ENABLED" });
  });
});
