export const leaderboardNamePattern = "[a-z0-9_]{3,32}";
const leaderboardNameRegex = new RegExp(`^${leaderboardNamePattern}$`);

export function isLeaderboardName(value: string): boolean {
  return leaderboardNameRegex.test(value);
}

export function publicLeaderboardName(value: string | null | undefined): string {
  return value && isLeaderboardName(value) ? value : "Học viên ẩn danh";
}
