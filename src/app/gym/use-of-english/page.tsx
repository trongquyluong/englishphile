import { GymCatalog } from "@/components/gym/GymCatalog";
import { getCurrentUser } from "@/lib/auth/session";
import { catalogSelection, lexicoSkills, type CatalogParams } from "@/lib/gym/catalog";
import { getProblemCatalog } from "@/lib/gym/catalog.server";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";

export default async function GymUseOfEnglishPage({ searchParams }: { searchParams?: Promise<CatalogParams> } = {}) {
  const listeningEnabled = isListeningLearnerEnabled();
  const filters = catalogSelection((await searchParams) ?? {});
  const user = filters.level ? await getCurrentUser() : null;
  const catalog = await getProblemCatalog(lexicoSkills, listeningEnabled, filters, user?.id);
  return <GymCatalog title="Luyện từ vựng và ngữ pháp" base="/gym/use-of-english" catalog={catalog} />;
}
