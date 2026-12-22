"use server";

import { getCurrentUser } from "@/lib/auth/session";
import { getContestPractice } from "@/lib/gym/contest-projection.server";
import { saveContestPractice } from "@/lib/gym/contest-practice-history.server";

export async function submitContestPractice(id: string, revision: string, token: unknown, answers: unknown) {
  const [entry, user] = await Promise.all([
    typeof id === "string" ? getContestPractice(id) : undefined,
    getCurrentUser(),
  ]);
  if (!entry) return { error: "Bài luyện hiện chưa khả dụng." };
  return saveContestPractice(user?.id, entry, revision, token, answers);
}
