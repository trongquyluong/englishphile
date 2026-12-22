import { redirect } from "next/navigation";
import { GymCatalog } from "@/components/gym/GymCatalog";
import { getCurrentUser } from "@/lib/auth/session";
import { catalogHref, catalogSelection, lexicoSkills, type CatalogParams } from "@/lib/gym/catalog";
import { getProblemCatalog } from "@/lib/gym/catalog.server";
import { contestPracticeSupplement, getContestPracticeIndex } from "@/lib/gym/contest-projection.server";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";

import { gymCatalogMetadata } from "@/lib/gym/catalog-metadata";

export async function generateMetadata({ searchParams }: { searchParams: Promise<CatalogParams> }) {
  return gymCatalogMetadata("/gym/use-of-english", "Luyện từ vựng và ngữ pháp", "Luyện từ vựng, ngữ pháp và các dạng bài Use of English trong Gym Englishphile.", await searchParams);
}

export default async function GymUseOfEnglishPage({ searchParams }: { searchParams?: Promise<CatalogParams> } = {}) {
  const listeningEnabled = isListeningLearnerEnabled();
  const params = (await searchParams) ?? {};
  const filters = catalogSelection(params, false, true);
  const [user, projection] = await Promise.all([filters.level ? getCurrentUser() : null, getContestPracticeIndex()]);
  const supplements = projection.filter(entry => entry.bank === "use-of-english").map(contestPracticeSupplement);
  const catalog = await getProblemCatalog(lexicoSkills, listeningEnabled, filters, user?.id, supplements, false, params.random === "1");
  if (catalog.selected?.randomHref) redirect(catalog.selected.randomHref);
  if (catalog.selected && catalog.selected.filters.format.length !== filters.format.length) {
    redirect(catalogHref("/gym/use-of-english", catalog.selected.filters));
  }
  return <GymCatalog title="Luyện từ vựng và ngữ pháp" base="/gym/use-of-english" catalog={catalog} showProgress />;
}
