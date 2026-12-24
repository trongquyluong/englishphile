import { notFound } from "next/navigation";
import { MockReview } from "@/components/contests/MockReview";
import { requireUser } from "@/lib/auth/session";
import { sections, type MockCategory } from "@/lib/timed-mock/paper";
import { timedMockEnabled } from "@/lib/timed-mock/feature";
import { archiveSlug } from "@/lib/timed-mock/archive-registration";
import { getMockReview } from "@/lib/timed-mock/service";
import { savedMistakeQuestionIds } from "@/lib/mistakes/store.server";
import { MockWritingRevisionPage } from "@/components/writing/MockWritingRevisionPage";
import { getWritingUpgrades } from "@/lib/writing/upgrades.server";
import { mockWritingReviewHref } from "@/lib/writing/revision";
import { isWritingGraderEnabled, writingGraderV2Enabled } from "@/lib/ai/writing-grader";
import { isContentAdminIdentity } from "@/lib/auth/content-admin-policy";

type Props = {
  params: Promise<{ id: string; attempt: string }>;
  searchParams: Promise<{ group?: string; task?: string; revise?: string; fromRevision?: string; writingSubmission?: string }>;
};

export default async function MockReviewPage({ params, searchParams }: Props) {
  const { id: slug, attempt } = await params;
  if (!timedMockEnabled() || !archiveSlug.test(slug) || attempt.length > 80) notFound();
  const { group, task, revise, fromRevision, writingSubmission } = await searchParams;
  const requestedTask = typeof task === "string" && /^[a-z0-9][a-z0-9-]{0,63}$/.test(task) ? task : undefined;
  const initialGroup = sections.find((category: MockCategory) => category === group);
  const path = `/contests/${encodeURIComponent(slug)}/mock/review/${encodeURIComponent(attempt)}`;
  if (revise !== undefined) {
    if (typeof revise !== "string" || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(revise) ||
      (fromRevision !== undefined && typeof fromRevision !== "string") ||
      (writingSubmission !== undefined && typeof writingSubmission !== "string")) notFound();
    const query = { revise, ...(fromRevision ? { fromRevision } : {}), ...(writingSubmission ? { writingSubmission } : {}) };
    const user = await requireUser(mockWritingReviewHref(slug, attempt, query));
    return <MockWritingRevisionPage user={user} slug={slug} attemptId={attempt} questionId={revise} from={fromRevision} submission={writingSubmission} />;
  }
  const user = await requireUser(requestedTask ? `${path}?task=${requestedTask}` : initialGroup ? `${path}?group=${initialGroup}` : path);
  const review = await getMockReview(slug, attempt, user.id);
  if (!review) notFound();
  const savedMistakeIds = await savedMistakeQuestionIds(user.id, slug);
  const canRevise = isWritingGraderEnabled(isContentAdminIdentity(user)) && writingGraderV2Enabled();
  const writingExtras = Object.fromEntries(await Promise.all(Object.entries(review.items).flatMap(([id, item]) => item.feedback
    ? [getWritingUpgrades(user.id, item.feedback).then(upgrades => [id, {
      upgrades, revisionHref: canRevise ? mockWritingReviewHref(slug, attempt, { revise: id }) : undefined,
    }] as const)] : [])));

  const initialTask = review.sections.some(section =>
    section.questions.some(question => question.type === "writing" && question.id === requestedTask),
  ) ? requestedTask : undefined;

  return <MockReview key={initialTask ?? initialGroup ?? "all"} slug={slug} attempt={attempt}
    initialGroup={initialGroup} initialTask={initialTask} review={review} savedMistakeIds={savedMistakeIds} writingExtras={writingExtras} />;
}
