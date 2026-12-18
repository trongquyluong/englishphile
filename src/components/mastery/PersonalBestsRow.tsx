import type { PersonalBests } from "@/lib/mastery/service";

const countFormat = new Intl.NumberFormat("vi-VN");
const percentFormat = new Intl.NumberFormat("vi-VN", { style: "percent", maximumFractionDigits: 2 });

export function PersonalBestsRow({ bests }: { bests: PersonalBests }) {
  const items = [
    { label: "Điểm đề cao nhất", value: bests.bestContestRatio === null ? "—" : percentFormat.format(bests.bestContestRatio) },
    { label: "Chuỗi dài nhất", value: `${countFormat.format(bests.longestStreak)} ngày` },
    { label: "Tuần đạt mục tiêu", value: countFormat.format(bests.weeklyGoalsHit) },
    { label: "Từ thành thạo", value: countFormat.format(bests.masteredVocabulary) },
  ];

  return (
    <section className="min-w-0 border-t border-line pt-4" aria-labelledby="personal-bests-title">
      <h2 id="personal-bests-title" className="section-title">Kỷ lục cá nhân</h2>
      <dl className="mt-3 grid grid-cols-2 border-y border-line bg-panel md:grid-cols-4">
        {items.map(({ label, value }) => (
          <div key={label} className="grid min-w-0 content-between gap-1 border-line px-3 py-3 even:border-l nth-[n+3]:border-t md:border-l md:nth-[n+3]:border-t-0 md:first:border-l-0 sm:px-4">
            <dt className="text-sm leading-5 text-ink-soft">{label}</dt>
            <dd className="font-serif text-2xl font-semibold tabular-nums text-accent-strong">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
