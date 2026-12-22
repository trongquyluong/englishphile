"use client";

import { useId, useState } from "react";
import type { WritingSource } from "@/lib/writing-prompts";

const sizes = [
  { label: "Nhỏ", className: "text-base" },
  { label: "Vừa", className: "text-lg" },
  { label: "Lớn", className: "text-xl" },
];

const modes = { table: "Bảng số liệu", chart: "Biểu đồ", both: "Cả hai" } as const;
type Mode = keyof typeof modes;
type Data = Extract<WritingSource, { kind: "data" }>;
const barColors = ["text-accent-strong", "text-info", "text-success", "text-warning", "text-danger"];

export function reportSeries(source: Data) {
  return source.rows.map(([label, ...values]) => ({
    label,
    values: source.columns.slice(1).map((column, index) => {
      const raw = values[index]?.trim() ?? "";
      const normalized = raw.replaceAll(",", "").replace(/^−/, "-").replace(/(?:%|\s+pp)$/u, "");
      const candidate = /^[-+]?\d+(?:\.\d+)?$/u.test(normalized) ? Number(normalized) : NaN;
      return { column, raw, value: Number.isFinite(candidate) ? candidate : null };
    }),
  }));
}

export function WritingReference({ source, report }: { source: WritingSource; report: boolean }) {
  const [size, setSize] = useState(1);
  const [mode, setMode] = useState<Mode>("table");
  const caption = useId();

  if (source.kind === "text") {
    return <article className="grid min-w-0 gap-3 rounded-xl border border-line bg-paper p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-ink-soft">Đoạn nguồn</p>
        <div role="group" aria-label="Cỡ chữ đoạn nguồn" className="flex flex-wrap gap-1">
          {sizes.map(({ label }, index) => <button key={label} type="button" aria-pressed={size === index}
            className={`min-h-11 rounded-md px-2 text-sm ${size === index ? "bg-accent-soft font-semibold text-accent-strong" : "hover:bg-panel-muted"}`}
            onClick={() => setSize(index)}>{label}</button>)}
        </div>
      </div>
      <h3 className="font-serif text-xl font-semibold wrap-anywhere">{source.title}</h3>
      <div lang="en" className={`grid gap-3 font-serif leading-relaxed wrap-anywhere ${sizes[size].className}`}>
        {source.text.split(/\r?\n(?:[\t ]*\r?\n)*/u).filter(item => item.trim()).map((paragraph, index) => <p key={index}>{paragraph}</p>)}
      </div>
    </article>;
  }

  return <section className="grid min-w-0 gap-3" aria-labelledby={caption}>
    <div>
      <h3 id={caption} lang="en" className="font-serif text-xl font-semibold wrap-anywhere">{source.title}</h3>
      {source.unit ? <p lang="en" className="mt-1 text-sm text-ink-soft wrap-anywhere">{source.unit}</p> : null}
    </div>
    {report ? <div role="group" aria-label="Cách xem số liệu" className="flex flex-wrap gap-1">
      {(Object.keys(modes) as Mode[]).map(value => <button key={value} type="button" aria-pressed={mode === value}
        className={`min-h-11 rounded-md px-2 text-sm ${mode === value ? "bg-accent-soft font-semibold text-accent-strong" : "hover:bg-panel-muted"}`}
        onClick={() => setMode(value)}>{modes[value]}</button>)}
    </div> : null}
    {mode !== "chart" ? <div role="region" aria-label="Bảng số liệu, có thể cuộn ngang" tabIndex={0}
      className="min-w-0 overflow-x-auto rounded-lg border border-line bg-panel">
      <table lang="en" aria-labelledby={caption} className="w-full text-left text-sm">
        <thead className="bg-panel-muted"><tr>{source.columns.map((column, index) =>
          <th key={index} scope="col" className={`border-b border-line px-2 py-2 ${index ? "text-right" : ""}`}>{column}</th>)}</tr></thead>
        <tbody>{source.rows.map(([label, ...values], index) => <tr key={index}>
          <th scope="row" className="border-b border-line px-2 py-2">{label}</th>
          {values.map((value, index) => <td key={index} className="border-b border-line px-2 py-2 text-right tabular-nums">{value}</td>)}
        </tr>)}</tbody>
      </table>
    </div> : null}
    {report && mode !== "table" ? <ReportChart source={source} /> : null}
  </section>;
}

export function ReportChart({ source }: { source: Data }) {
  const title = useId();
  const series = reportSeries(source);
  const values = series.flatMap(row => row.values.flatMap(({ value }) => value === null ? [] : [value]));
  if (!values.length) return <p className="text-sm text-ink-soft">Chưa có số liệu để vẽ biểu đồ.</p>;
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const position = (value: number) => 100 * (value - min) / (max - min || 1);
  const zero = position(0);

  return <figure className="grid min-w-0 gap-3 rounded-lg border border-line bg-panel p-3" aria-labelledby={title}>
    <figcaption id={title} className="text-sm font-semibold">Biểu đồ thanh</figcaption>
    <dl className="grid gap-3">
      {series.map(({ label, values }, index) => <div key={index} className="grid min-w-0 gap-1 border-t border-line pt-2">
        <dt lang="en" className="text-sm font-semibold wrap-anywhere">{label}</dt>
        {values.map(({ value, column, raw }, columnIndex) => <dd key={columnIndex}
          className="grid min-w-0 grid-cols-[minmax(2.5rem,0.33fr)_minmax(0,1fr)_auto] items-center gap-2 text-xs">
          <span lang="en" className="wrap-anywhere">{column}</span>
          <svg aria-hidden="true" viewBox="0 0 100 9" preserveAspectRatio="none" className="h-2.5 w-full overflow-visible">
            <rect width="100" height="9" className="fill-panel-muted" />
            {value !== null ? <rect x={Math.min(zero, position(value))} width={Math.abs(position(value) - zero)} height="9"
              className={`fill-current ${barColors[columnIndex % barColors.length]}`} /> : null}
            <line x1={zero} x2={zero} y2={9} className="stroke-ink-soft" vectorEffect="non-scaling-stroke" />
          </svg>
          <span className="text-right tabular-nums">{raw || "—"}</span>
        </dd>)}
      </div>)}
    </dl>
  </figure>;
}
