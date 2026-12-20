import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SubmissionResult } from "@/components/submissions/SubmissionResult";
import { requireUser } from "@/lib/auth/session";
import { getLearnerSubmissionResult } from "@/lib/learner-submission-review";

export const metadata: Metadata = {
  title: "Kết quả bài luyện",
  robots: { index: false, follow: false },
};

export default async function SubmissionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser("/submissions/" + encodeURIComponent(id));
  const result = await getLearnerSubmissionResult({ submissionId: id, userId: user.id, practiceReview: true });
  if (!result) notFound();

  return (
    <div className="grid min-w-0 gap-5">
      <header>
        <Link href="/gym" className="text-sm font-semibold text-accent underline">Về Gym</Link>
        <h1 className="page-title mt-2">Kết quả bài luyện</h1>
      </header>
      <SubmissionResult result={result} gym />
    </div>
  );
}
