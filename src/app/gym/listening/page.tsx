import { notFound } from "next/navigation";
import { GymCatalog } from "@/components/gym/GymCatalog";
import { getCurrentUser } from "@/lib/auth/session";
import { catalogSelection, type CatalogParams } from "@/lib/gym/catalog";
import { getProblemCatalog } from "@/lib/gym/catalog.server";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";

import { gymCatalogMetadata } from "@/lib/gym/catalog-metadata";

export async function generateMetadata({ searchParams }: { searchParams: Promise<CatalogParams> }) {
  return gymCatalogMetadata("/gym/listening", "Luyện nghe", "Luyện nghe tiếng Anh theo cấp học với câu hỏi chọn đáp án hoặc điền từ.", await searchParams);
}

export default async function GymListeningPage({ searchParams }: { searchParams?: Promise<CatalogParams> } = {}) {
  const listeningEnabled = isListeningLearnerEnabled();
  if (!listeningEnabled) notFound();
  const filters = catalogSelection((await searchParams) ?? {}, true);
  const user = filters.level ? await getCurrentUser() : null;
  const catalog = await getProblemCatalog(["LISTENING"], listeningEnabled, filters, user?.id);
  return <GymCatalog title="Luyện nghe" base="/gym/listening" catalog={catalog} showGenres />;
}
