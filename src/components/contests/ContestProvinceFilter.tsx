"use client";

import { useRouter } from "next/navigation";
import { contestLevelHref, type ContestLevel } from "@/lib/contest-education";
import { isContestProvinceCode, type ContestProvinceCode } from "@/lib/contest-province";
import type { ContestTab } from "@/lib/contest-listing";

export function ContestProvinceFilter({ level, tab, province, options }: {
  level: ContestLevel;
  tab: ContestTab;
  province: ContestProvinceCode | undefined;
  options: { code: ContestProvinceCode; label: string }[];
}) {
  const router = useRouter();

  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <label htmlFor="contest-province" className="shrink-0 text-sm font-medium text-ink-soft">Tỉnh/thành</label>
      <select
        id="contest-province"
        className="field min-h-10 w-full min-w-0 lg:w-44"
        value={province ?? ""}
        onChange={event => {
          const code = event.currentTarget.value;
          router.push(contestLevelHref(level, tab, isContestProvinceCode(code) ? code : undefined), { scroll: false });
        }}
      >
        <option value="">Tất cả tỉnh/thành</option>
        {options.map(option => <option key={option.code} value={option.code}>{option.label}</option>)}
      </select>
    </div>
  );
}
