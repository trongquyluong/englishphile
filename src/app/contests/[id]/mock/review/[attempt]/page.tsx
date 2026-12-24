import { notFound } from "next/navigation";
import { MockReview } from "@/components/contests/MockReview";
import { requireUser } from "@/lib/auth/session";
import { sections, type MockCategory } from "@/lib/timed-mock/paper";
import { timedMockEnabled } from "@/lib/timed-mock/feature";
import { archiveSlug } from "@/lib/timed-mock/archive-registration";
import { getMockReview } from "@/lib/timed-mock/service";
import { savedMistakeQuestionIds } from "@/lib/mistakes/store.server";

type Props = {
  params: Promise<{ id: string; attempt: string }>;
  searchParams: Promise<{ group?: string; task?: string }>;
};

export default async function MockReviewPage({ params, searchParams }: Props) {
  const { id: slug, attempt } = await params;
  if (!timedMockEnabled() || !archiveSlug.test(slug) || attempt.length > 80) notFound();
  const { group, task } = await searchParams;
  const requestedTask = typeof task === "string" && /^[a-z0-9][a-z0-9-]{0,63}$/.test(task) ? task : undefined;
  const initialGroup = sections.find((category: MockCategory) => category === group);
  const path = `/contests/${encodeURIComponent(slug)}/mock/review/${encodeURIComponent(attempt)}`;
  const user = await requireUser(requestedTask ? `${path}?task=${requestedTask}` : initialGroup ? `${path}?group=${initialGroup}` : path);
  const review = await getMockReview(slug, attempt, user.id);
  if (!review) notFound();
  const savedMistakeIds = await savedMistakeQuestionIds(user.id, slug);

  const initialTask = review.sections.some(section =>
    section.questions.some(question => question.type === "writing" && question.id === requestedTask),
  ) ? requestedTask : undefined;

  return <MockReview key={initialTask ?? initialGroup ?? "all"} slug={slug} attempt={attempt}
    initialGroup={initialGroup} initialTask={initialTask} review={review} savedMistakeIds={savedMistakeIds} />;
}
