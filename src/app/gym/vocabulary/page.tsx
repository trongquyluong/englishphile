import { redirect } from "next/navigation";
import { buildLegacyVocabularyRedirectTarget } from "@/lib/vocabulary/redirect";

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function LegacyGymVocabularyRedirectPage({ searchParams }: PageProps) {
  redirect(buildLegacyVocabularyRedirectTarget(await searchParams));
}
