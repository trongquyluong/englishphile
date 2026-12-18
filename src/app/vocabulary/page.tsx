import { hasFilters, publicMetadata } from "@/lib/site-indexing";
import { VocabularyStudy } from "@/components/vocabulary/VocabularyStudy";
import { getCurrentUser } from "@/lib/auth/session";
import { studyVocabulary } from "@/lib/vocabulary/content";
import { isKind, isLevel } from "@/lib/vocabulary/model";

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: PageProps) {
  return publicMetadata("/vocabulary", "Học từ vựng B1–C2",
    "Học từ đơn, collocations, phrasal verbs và cụm cố định miễn phí với thẻ từ, ghép nghĩa và tự gõ trong ngữ cảnh.",
    { filtered: hasFilters(await searchParams, ["level", "kind", "review"]) });
}

export default async function VocabularyPage({ searchParams }: PageProps) {
  const [{ level, kind, review }, user] = await Promise.all([searchParams, getCurrentUser().catch(() => null)]);
  const reviewDue = review === "due";
  return (
    <VocabularyStudy
      key={JSON.stringify([user?.id, reviewDue])}
      items={studyVocabulary}
      initialLevel={isLevel(level) ? level : "B2"}
      initialKind={isKind(kind) ? kind : "all"}
      ownerId={user?.id}
      reviewDue={reviewDue}
    />
  );
}
