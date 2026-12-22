import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContestPracticeForm } from "@/components/gym/ContestPracticeForm";
import { toLearnerContestPractice } from "@/lib/gym/contest-projection";
import { getContestPractice } from "@/lib/gym/contest-projection.server";
import { submitContestPractice } from "./actions";

export const metadata: Metadata = { title: "Làm bài luyện Gym", robots: { index: false, follow: false } };

export default async function ContestPracticePage({ params }: { params: Promise<{ id: string }> }) {
  const entry = await getContestPractice((await params).id);
  if (!entry) notFound();
  const practice = toLearnerContestPractice(entry);
  return <ContestPracticeForm practice={practice} submit={submitContestPractice.bind(null, practice.id, practice.revision)} />;
}
