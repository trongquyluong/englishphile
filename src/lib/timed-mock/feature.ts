export const hsgMockSlug = "hsg-tieng-anh-9-nghe-an-2026-2027-bang-a";

export function isTimedMockSlug(slug: string) {
  return slug === hsgMockSlug || (
    process.env.VERCEL_ENV !== "production" &&
    (process.env.TIMED_MOCK_TEST_SLUGS ?? "").split(",").includes(slug)
  );
}

export function timedMockEnabled() {
  return process.env.TIMED_MOCK_ENABLED === "1";
}
