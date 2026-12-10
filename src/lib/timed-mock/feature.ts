import { admissionExams, type AdmissionEdition } from "./admission-editions";

export const hsgMockSlug = "hsg-tieng-anh-9-nghe-an-2026-2027-bang-a";
export const hanoiMockSlug = "hsg-tieng-anh-9-ha-noi-2025-2026";
export const haiPhongMockSlug = "hsg-tieng-anh-thpt-hai-phong-2026-2027-bang-b";
export const hungYenMockSlug = "hsg-anh-thcs-hung-yen-2026-2027";
export const daNangMockSlug = "hsg-anh-9-da-nang-2025-2026";
export const openingContestSlug = "contest-chuyen-mo-man";

export const mockEditions = {
  "nghe-an": { durationMinutes: 150, scoreScale: 1 },
  "ha-noi": { durationMinutes: 150, scoreScale: 10 },
  "hai-phong": { durationMinutes: 90, scoreScale: 1 },
  "hung-yen": { durationMinutes: 150, scoreScale: 10 },
  "da-nang": { durationMinutes: 150, scoreScale: 10 },
  ...admissionExams,
} as const;

export function mockEditionForSlug(slug: string) {
  if (slug === openingContestSlug) return null;
  if (slug === hsgMockSlug) return "nghe-an";
  if (slug === hanoiMockSlug) return "ha-noi";
  if (slug === haiPhongMockSlug) return "hai-phong";
  if (slug === hungYenMockSlug) return "hung-yen";
  if (slug === daNangMockSlug) return "da-nang";
  const admission = (Object.keys(admissionExams) as AdmissionEdition[]).find(edition => admissionExams[edition].slug === slug);
  if (admission) return admission;
  if (slug && process.env.VERCEL_ENV !== "production" &&
    (process.env.TIMED_MOCK_TEST_SLUGS ?? "").split(",").includes(slug)) return "nghe-an";
  return null;
}

export function isTimedMockSlug(slug: string) {
  return mockEditionForSlug(slug) !== null;
}

export function hasTimedMock(contest: { slug: string; timedMockPaper?: { contestId: string } | null }) {
  return Boolean(contest.timedMockPaper) || isTimedMockSlug(contest.slug);
}

export function timedMockEnabled() {
  return process.env.TIMED_MOCK_ENABLED === "1";
}
