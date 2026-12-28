import { ChevronDown } from "lucide-react";
import { kindFilterLabels, vocabularyKinds, type KindFilter } from "@/lib/vocabulary/model";

export function VocabularyKindSelect({ id, value, onChange }: {
  id?: string;
  value: KindFilter;
  onChange: (value: KindFilter) => void;
}) {
  return (
    <span className="relative block min-w-0">
      <select
        id={id}
        aria-label="Loại từ và cụm"
        className="field min-h-11 w-full min-w-0 cursor-pointer appearance-none pe-10 text-base font-normal text-foreground focus-visible:outline-accent forced-colors:appearance-auto sm:text-sm"
        value={value}
        onChange={(event) => onChange(event.target.value as KindFilter)}
      >
        {(["all", ...vocabularyKinds] as const).map((kind) => (
          <option key={kind} value={kind}>{kindFilterLabels[kind]}</option>
        ))}
      </select>
      <ChevronDown aria-hidden="true" className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-accent-strong forced-colors:hidden" />
    </span>
  );
}
