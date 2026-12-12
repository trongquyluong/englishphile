import Link from "next/link";
import { GymCatalog } from "@/components/gym/GymCatalog";
import { getCurrentUser } from "@/lib/auth/session";
import { catalogSelection, lexicoSkills, type CatalogParams } from "@/lib/gym/catalog";
import { getProblemCatalog } from "@/lib/gym/catalog.server";
import { skillLabels } from "@/lib/labels";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";

export default async function GymUseOfEnglishPage({ searchParams }: { searchParams?: Promise<CatalogParams> } = {}) {
  const listeningEnabled = isListeningLearnerEnabled();
  const filters = catalogSelection((await searchParams) ?? {});
  const user = filters.level ? await getCurrentUser() : null;
  const catalog = await getProblemCatalog(lexicoSkills, listeningEnabled, filters, user?.id);
  return <GymCatalog title="Luyện từ vựng và ngữ pháp" base="/gym/use-of-english" catalog={catalog} shortcut={
    <details>
      <summary className="min-h-11 w-fit cursor-pointer content-center text-sm font-semibold text-accent-strong hover:underline">
        Luyện theo nhóm kiến thức
      </summary>
      <ul className="grid gap-x-4 sm:grid-cols-2 lg:grid-cols-3">
        {lexicoSkills.filter(skill => skill !== "USE_OF_ENGLISH").map(skill => (
          <li key={skill}>
            <Link href={"/problems?mode=use-of-english&skill=" + skill} prefetch={false}
              className="inline-flex min-h-11 items-center text-sm text-accent-strong hover:underline">
              {skillLabels[skill]}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  } />;
}
