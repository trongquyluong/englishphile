import "server-only";

export type ReviewFeatureEnvironment = {
  NODE_ENV?: string;
  VERCEL_ENV?: string;
  LISTENING_REVIEW_WORKFLOW_ENABLED?: string;
};

export type ListeningReviewFeatureDecision =
  | { enabled: true; reason: "ENABLED" }
  | { enabled: false; reason: "FLAG_OFF" | "PRODUCTION" | "NOT_PREVIEW" };

export function decideListeningReviewFeature(environment: ReviewFeatureEnvironment): ListeningReviewFeatureDecision {
  if (environment.LISTENING_REVIEW_WORKFLOW_ENABLED !== "1") return { enabled: false, reason: "FLAG_OFF" };
  if (environment.VERCEL_ENV === "production") return { enabled: false, reason: "PRODUCTION" };
  if (environment.NODE_ENV === "development" || environment.VERCEL_ENV === "preview") return { enabled: true, reason: "ENABLED" };
  return { enabled: false, reason: "NOT_PREVIEW" };
}

export class ListeningReviewFeatureUnavailableError extends Error {
  constructor() {
    super("Listening review feature is unavailable");
    this.name = "ListeningReviewFeatureUnavailableError";
  }
}

export function requireListeningReviewFeature(environment: ReviewFeatureEnvironment = process.env): void {
  if (!decideListeningReviewFeature(environment).enabled) {
    throw new ListeningReviewFeatureUnavailableError();
  }
}
