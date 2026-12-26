import { notFound, redirect } from "next/navigation";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";
import { prisma } from "@/lib/prisma";

export default async function ListeningExercisePage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ submission?: string | string[]; retry?: string }>;
}) {
  if (!isListeningLearnerEnabled()) notFound();
  const { slug } = await params;
  const exercise = await prisma.problem.findFirst({
    where: { slug, skillType: "LISTENING", contentStatus: "PUBLISHED" },
    select: { slug: true },
  });
  if (!exercise) notFound();
  const { submission, retry } = await searchParams;
  const query = new URLSearchParams();
  const attempt = Array.isArray(submission) ? submission[0] : submission;
  if (attempt) query.set("submission", attempt);
  if (retry === "1") query.set("retry", retry);
  redirect(`/problems/${encodeURIComponent(exercise.slug)}${query.size ? `?${query}` : ""}`);
}
