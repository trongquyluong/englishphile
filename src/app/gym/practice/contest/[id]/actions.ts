"use server";

import { getContestPractice } from "@/lib/gym/contest-projection.server";
import { gradeContestPractice } from "@/lib/gym/contest-practice-grading.server";

export async function submitContestPractice(id: string, revision: string, answers: unknown) {
  const entry = typeof id === "string" ? await getContestPractice(id) : undefined;
  if (!entry) return { error: "Bài luyện hiện chưa khả dụng." };
  return gradeContestPractice(entry, revision, answers);
}
