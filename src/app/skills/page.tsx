import Link from "next/link";
import { PageIntro } from "@/components/ui/PageIntro";
import { ArrowRight } from "lucide-react";
import { skillDescriptions, skillLabels, skillOrder } from "@/lib/labels";
import { gymPathBySkill } from "@/lib/gym/catalog";
import { prisma } from "@/lib/prisma";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";

const recommendedDifficulty: Record<string, string> = {
  PRONUNCIATION: "B2 → C1",
  MULTIPLE_CHOICE: "C1",
  OPEN_CLOZE: "C1 → Chuyên",
  GUIDED_CLOZE: "C1",
  WORD_FORMATION: "C1 → Chuyên",
  SENTENCE_TRANSFORMATION: "Chuyên → HSG",
  ERROR_IDENTIFICATION: "C1 → Chuyên",
  READING: "C1 → Chuyên",
  WRITING: "Chuyên → HSG",
  TRIOS: "C1 → Chuyên",
  COLLOCATIONS: "B2 → C1",
  PHRASAL_VERBS: "C1",
  TRANSITIONS: "B2 → C1",
  GRAMMAR_FOCUS: "Chuyên",
};

export default async function SkillsPage() {
  const listeningEnabled = isListeningLearnerEnabled();
  const counts = listeningEnabled ? await prisma.problem.groupBy({
    by: ["skillType"],
    where: { contentStatus: "PUBLISHED" },
    _count: { _all: true },
  }) : [];
  const countBySkill = new Map(counts.map((item) => [item.skillType, item._count._all]));

  return (
    <div className="grid gap-5">
      <PageIntro title="Luyện theo kỹ năng" description="Chọn dạng bài để xem lời giới thiệu, độ khó và bài luyện trong Gym." />

      <section className="ruled-list bg-panel" aria-label="Các kỹ năng luyện tập">
        {skillOrder.filter((skill) => listeningEnabled || skill !== "LISTENING").map((skill) => (
          <article key={skill} className="grid min-w-0 items-center gap-x-6 gap-y-2 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:px-5">
            <div className="min-w-0">
              <h2 className="font-serif text-xl font-semibold">{skillLabels[skill]}</h2>
              <span className="text-sm tabular-nums text-ink-soft">
                {listeningEnabled ? `${countBySkill.get(skill) ?? 0} bài` : "Số lượng bài tạm thời chưa khả dụng"}
              </span>
              <p className="mt-2 text-sm leading-6 text-ink-soft">{skillDescriptions[skill]}</p>
              <p className="mt-1 text-sm text-ink-soft">Độ khó gợi ý: {recommendedDifficulty[skill]}</p>
            </div>
            <Link
              href={Object.hasOwn(gymPathBySkill, skill) ? gymPathBySkill[skill as keyof typeof gymPathBySkill] : `/problems?skill=${skill}`}
              className="btn btn-secondary w-fit"
            >
              Xem bài luyện
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </article>
        ))}
      </section>
    </div>
  );
}
