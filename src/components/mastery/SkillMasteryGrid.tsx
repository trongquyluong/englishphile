import Link from "next/link";
import type { SkillType } from "@prisma/client";
import type { MasteryTier } from "@/lib/mastery/logic";
import type { SkillMastery, TopicMastery } from "@/lib/mastery/service";

const tierStyles: Record<MasteryTier, { label: string; text: string; fill: string }> = {
  unstarted: { label: "Chưa luyện", text: "text-ink-soft", fill: "bg-line-strong" },
  learning: { label: "Đang làm quen", text: "text-warning", fill: "bg-warning" },
  practicing: { label: "Đang luyện", text: "text-accent-strong", fill: "bg-accent" },
  mastered: { label: "Thành thạo", text: "text-success", fill: "bg-success" },
};

const percentFormat = new Intl.NumberFormat("vi-VN", { style: "percent", maximumFractionDigits: 2 });
const countFormat = new Intl.NumberFormat("vi-VN");

function accuracyText(accuracy: number | null) {
  return accuracy === null ? "Chưa có điểm" : `${percentFormat.format(accuracy)} chính xác`;
}

function practiceHref(skill: SkillType) {
  if (skill === "READING") return "/gym/reading";
  if (skill === "WRITING") return "/gym/writing";
  if (skill === "LISTENING") return "/gym/listening";
  return `/problems?skill=${skill}`;
}

export function SkillMasteryGrid({ skills, compact = false }: { skills: SkillMastery[]; compact?: boolean }) {
  const visible = compact
    ? [...skills.filter(({ attempted }) => attempted > 0), ...skills.filter(({ attempted }) => attempted === 0)].slice(0, 5)
    : skills;

  return (
    <section className="min-w-0 border-t border-line pt-4" aria-labelledby="skill-mastery-title">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <h2 id="skill-mastery-title" className="section-title">Bản đồ làm chủ kỹ năng</h2>
        {compact ? <Link href="/analytics" className="text-sm font-semibold text-accent underline underline-offset-4">Xem tất cả kỹ năng</Link> : null}
      </div>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {visible.map((skill) => {
          const tier = tierStyles[skill.tier];
          return (
            <li key={skill.skillType} className="grid min-w-0 content-start gap-2 rounded-lg border border-line bg-panel p-3 sm:p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                <h3 className="font-semibold wrap-anywhere">{skill.label}</h3>
                <span className={`text-xs font-semibold ${tier.text}`}>{tier.label}</span>
              </div>
              <p className="flex flex-wrap gap-x-3 text-sm tabular-nums text-ink-soft">
                <span>{countFormat.format(skill.attempted)} câu đã làm</span>
                <span>{accuracyText(skill.accuracy)}</span>
              </p>
              <div role="progressbar" aria-label={`Tiến độ làm chủ ${skill.label}`} aria-valuenow={skill.progressPercent}
                className="h-1.5 overflow-hidden rounded-full bg-panel-muted ring-1 ring-inset ring-line">
                <div className={`h-full rounded-full ${tier.fill}`} style={{ width: `${skill.progressPercent}%` }} />
              </div>
              <p className="text-sm leading-5 text-ink-soft">{skill.nextGoalText}</p>
              <Link href={practiceHref(skill.skillType)} aria-label={`Luyện ${skill.label}`}
                className="w-fit text-sm font-semibold text-accent underline-offset-4 hover:underline">Luyện kỹ năng</Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function MasteryPracticeSuggestions({ focusSkills, topics }: { focusSkills: SkillMastery[]; topics: TopicMastery[] }) {
  const topTopics = topics.filter(({ attempted }) => attempted > 0).slice(0, 5);
  return (
    <div className="grid min-w-0 gap-5 lg:grid-cols-2">
      <section className="min-w-0 border-t border-line pt-4" aria-labelledby="mastery-focus-title">
        <h2 id="mastery-focus-title" className="section-title">Kỹ năng nên ưu tiên</h2>
        {focusSkills.length ? (
          <ul className="ruled-list mt-3 bg-panel">
            {focusSkills.map((skill) => (
              <li key={skill.skillType} className="grid gap-1 px-3 py-2.5 text-sm">
                <Link href={practiceHref(skill.skillType)} className="w-fit font-semibold text-accent underline-offset-4 hover:underline">{skill.label}</Link>
                <p className="tabular-nums text-ink-soft">{accuracyText(skill.accuracy)} · {skill.nextGoalText}</p>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-sm text-ink-soft">Chưa có kỹ năng cần ưu tiên.</p>}
      </section>
      <section className="min-w-0 border-t border-line pt-4" aria-labelledby="mastery-topics-title">
        <h2 id="mastery-topics-title" className="section-title">Chuyên đề đã luyện nhiều nhất</h2>
        {topTopics.length ? (
          <ul className="ruled-list mt-3 bg-panel">
            {topTopics.map((topic) => (
              <li key={topic.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-3 py-2.5 text-sm">
                <Link href={`/problems?topic=${encodeURIComponent(topic.slug)}`}
                  className="font-semibold text-accent underline-offset-4 wrap-anywhere hover:underline">{topic.name}</Link>
                <span className="tabular-nums text-ink-soft">{countFormat.format(topic.attempted)} câu · {accuracyText(topic.accuracy)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-sm text-ink-soft">Chưa có lượt luyện theo chuyên đề.</p>}
      </section>
    </div>
  );
}
