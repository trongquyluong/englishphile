import Link from "next/link";
import { getCatalogPage, GymCatalog } from "@/components/gym/GymCatalog";
import { getCurrentUser } from "@/lib/auth/session";
import { lexicoSkills, type CatalogParams } from "@/lib/gym/catalog";
import { addPracticeResults, getProblemCatalog } from "@/lib/gym/catalog.server";
import { skillLabels } from "@/lib/labels";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";

function LegacySkillLinks() {
  return <details className="rounded-lg border border-line bg-panel px-4">
    <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold">Luyện theo nhóm kiến thức</summary>
    <ul className="grid gap-x-4 pb-3 sm:grid-cols-2 lg:grid-cols-3">
      {lexicoSkills.filter(skill => skill !== "USE_OF_ENGLISH").map(skill => <li key={skill}>
        <Link href={"/problems?mode=use-of-english&skill=" + skill} className="inline-flex min-h-11 items-center text-sm text-accent-strong hover:underline">
          {skillLabels[skill]}
        </Link>
      </li>)}
    </ul>
  </details>;
}

export default async function GymUseOfEnglishPage({ searchParams }: { searchParams?: Promise<CatalogParams> } = {}) {
  if (!isListeningLearnerEnabled()) {
    return <section className="grid gap-4">
      <h1 className="font-serif text-4xl">Luyện từ vựng và ngữ pháp</h1>
      <p className="text-sm text-ink-soft">Số bài tạm thời không khả dụng.</p>
      <LegacySkillLinks />
    </section>;
  }
  const [user, entries, params] = await Promise.all([getCurrentUser(), getProblemCatalog(lexicoSkills, true), searchParams]);
  const catalog = getCatalogPage(entries.map(({ row }) => row), params ?? {});
  await addPracticeResults(catalog.rows, entries, user?.id);
  return <GymCatalog title="Luyện từ vựng và ngữ pháp" base="/gym/use-of-english" catalog={catalog}>
    <LegacySkillLinks />
  </GymCatalog>;
}
