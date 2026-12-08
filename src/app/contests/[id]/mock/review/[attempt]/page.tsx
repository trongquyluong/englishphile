import { notFound } from "next/navigation";
import { MockReview } from "@/components/contests/MockReview";
import { requireUser } from "@/lib/auth/session";
import { sections, type MockCategory } from "@/lib/timed-mock/paper";
import { isTimedMockSlug, timedMockEnabled } from "@/lib/timed-mock/feature";
import { getMockReview } from "@/lib/timed-mock/service";

type Props = {
  params: Promise<{ id: string; attempt: string }>;
  searchParams: Promise<{ group?: string }>;
};

export default async function MockReviewPage({ params, searchParams }: Props) {
  const { id: slug, attempt } = await params;
  if (!timedMockEnabled() || !isTimedMockSlug(slug) || attempt.length > 80) notFound();
  const { group } = await searchParams;
  const initialGroup = sections.find((category: MockCategory) => category === group);
  const path = `/contests/${encodeURIComponent(slug)}/mock/review/${encodeURIComponent(attempt)}`;
  const user = await requireUser(initialGroup ? `${path}?group=${initialGroup}` : path);
  const review = await getMockReview(slug, attempt, user.id);
  if (!review) notFound();

  return <MockReview key={initialGroup ?? "all"} slug={slug} attempt={attempt} initialGroup={initialGroup} review={review} />;
}
