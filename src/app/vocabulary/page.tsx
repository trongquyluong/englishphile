import type { Metadata } from "next";
import { VocabularyStudy } from "@/components/vocabulary/VocabularyStudy";
import { studyVocabulary } from "@/lib/vocabulary/content";
import { isKind, isLevel } from "@/lib/vocabulary/model";

export const metadata: Metadata = {
  title: "Học từ vựng B1–C2",
  description: "Học từ đơn, collocations, phrasal verbs và cụm cố định miễn phí với thẻ từ, ghép nghĩa và tự gõ trong ngữ cảnh.",
};

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function VocabularyPage({ searchParams }: PageProps) {
  const { level, kind } = await searchParams;
  return (
    <VocabularyStudy
      items={studyVocabulary}
      initialLevel={isLevel(level) ? level : "B2"}
      initialKind={isKind(kind) ? kind : "all"}
    />
  );
}
