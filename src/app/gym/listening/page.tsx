import { notFound } from "next/navigation";
import { getCatalogPage, GymCatalog } from "@/components/gym/GymCatalog";
import { getCurrentUser } from "@/lib/auth/session";
import type { CatalogParams } from "@/lib/gym/catalog";
import { addPracticeResults, getProblemCatalog } from "@/lib/gym/catalog.server";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";

export default async function GymListeningPage({ searchParams }: { searchParams?: Promise<CatalogParams> } = {}) {
  if (!isListeningLearnerEnabled()) notFound();
  const [user, entries, params] = await Promise.all([getCurrentUser(), getProblemCatalog(["LISTENING"], true), searchParams]);
  const catalog = getCatalogPage(entries.map(({ row }) => row), params ?? {}, true);
  await addPracticeResults(catalog.rows, entries, user?.id);
  return <GymCatalog title="Luyện nghe" base="/gym/listening" catalog={catalog} />;
}
