import { getContestAvailabilityDecision, type ContestAvailabilitySnapshot } from "@/lib/security/contest-start-decision";

export const contestTabs = [
  { id: "all", label: "Tất cả" },
  { id: "open", label: "Đang mở" },
  { id: "ongoing", label: "Đang diễn ra" },
  { id: "ended", label: "Đã kết thúc" },
] as const;

export type ContestTab = (typeof contestTabs)[number]["id"];
export type ContestListingState = "open" | "ongoing" | "ended" | "upcoming" | "unavailable";

export function contestListingState(
  contest: ContestAvailabilitySnapshot,
  now: Date,
  hasContent: boolean,
  playableMock: boolean,
): ContestListingState {
  if (playableMock) return "open";
  if (contest.status === "DRAFT" || contest.status === "ARCHIVED") return "unavailable";
  const { canStart } = getContestAvailabilityDecision(contest, now);
  if (contest.contestType === "LIVE_CONTEST") {
    if (contest.status === "ENDED" || (contest.endsAt && contest.endsAt <= now)) return "ended";
    if (contest.startsAt && contest.startsAt > now) return "upcoming";
    return canStart && hasContent ? "ongoing" : "unavailable";
  }
  if (canStart) return hasContent ? "open" : "unavailable";
  if (contest.startsAt && contest.startsAt > now) return "upcoming";
  return contest.status === "ENDED" ? "ended" : "unavailable";
}
