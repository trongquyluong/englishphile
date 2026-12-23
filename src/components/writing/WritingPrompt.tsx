import Image from "next/image";
import type { ReactNode } from "react";

const chartDirectory = "/images/exams/chon-dtqg-2026-2027/";
const chartDimensions = new Map<string, readonly [number, number]>([
  ["chon-dtqg-tieng-anh-chuyen-thai-binh-2026-2027-w1-1.png", [1443, 946]],
  ["chon-dtqg-tieng-anh-dak-lak-2026-2027-ngay-1-w1-1.png", [790, 363]],
  ["chon-dtqg-tieng-anh-dong-nai-2026-2027-w1-1.png", [875, 523]],
  ["chon-dtqg-tieng-anh-lam-dong-2026-2027-w1-1.png", [1039, 694]],
  ["chon-dtqg-tieng-anh-quang-tri-2026-2027-vong-2-w1-1.png", [989, 589]],
  ["chon-dtqg-tieng-anh-quang-tri-2026-2027-vong-2-w1-2.png", [786, 467]],
  ["chon-dtqg-tieng-anh-son-la-2026-2027-w1-1.png", [1491, 584]],
  ["chon-dtqg-tieng-anh-thai-nguyen-2026-2027-w1-1.png", [835, 593]],
  ["chon-dtqg-tieng-anh-thai-nguyen-2026-2027-w1-2.png", [1209, 474]],
  ["chon-dtqg-tieng-anh-thanh-hoa-2026-2027-ngay-1-w1-1.png", [1347, 443]],
  ["chon-dtqg-tieng-anh-thanh-hoa-2026-2027-ngay-1-w1-2.png", [1298, 430]],
  ["chon-dtqg-tieng-anh-thanh-hoa-2026-2027-ngay-1-w1-3.png", [1202, 364]],
  ["chon-dtqg-tieng-anh-tuyen-quang-2026-2027-w1-1.png", [1347, 1040]],
]);

type PromptBlock =
  | { kind: "text"; text: string }
  | { kind: "image"; alt: string; src: string; width: number; height: number }
  | { kind: "table"; columns: string[]; rows: string[][] };

function readImage(line: string): PromptBlock | undefined {
  const match = line.trim().match(/^!\[([^\]]*)\]\((\/images\/exams\/chon-dtqg-2026-2027\/[a-z0-9-]+\.png)\)$/u);
  if (!match) return;
  const [, alt, src] = match;
  const dimensions = chartDimensions.get(src.slice(chartDirectory.length));
  if (!dimensions) return;
  const [width, height] = dimensions;
  return { kind: "image", alt: alt.trim() || "Biểu đồ của đề bài", src, width, height };
}

function tableRow(line: string | undefined) {
  const trimmed = line?.trim();
  if (!trimmed?.startsWith("|") || !trimmed.endsWith("|")) return;
  return trimmed.slice(1, -1).split(/(?<!\\)\|/u).map(cell => cell.trim().replaceAll("\\|", "|"));
}

function readTable(lines: string[], start: number) {
  const columns = tableRow(lines[start]);
  const divider = tableRow(lines[start + 1]);
  if (!columns || columns.length < 2 || !divider || divider.length !== columns.length ||
      !divider.every(cell => /^:?-{3,}:?$/u.test(cell))) return;

  const rows: string[][] = [];
  let end = start + 2;
  for (let row = tableRow(lines[end]); row; row = tableRow(lines[++end])) {
    if (row.length !== columns.length) return;
    rows.push(row);
  }
  if (rows.length) return { columns, rows, end };
}

function promptBlocks(text: string): PromptBlock[] {
  const lines = text.split(/\r?\n/u);
  const blocks: PromptBlock[] = [];
  let paragraph: string[] = [];

  const flushText = () => {
    const content = paragraph.join("\n").trim();
    if (content) blocks.push({ kind: "text", text: content });
    paragraph = [];
  };

  for (let index = 0; index < lines.length; index++) {
    const image = readImage(lines[index]);
    const table = image ? undefined : readTable(lines, index);
    if (image || table) {
      flushText();
      if (image) blocks.push(image);
      if (table) {
        blocks.push({ kind: "table", columns: table.columns, rows: table.rows });
        index = table.end - 1;
      }
    } else {
      paragraph.push(lines[index]);
    }
  }
  flushText();
  return blocks;
}

function renderBold(text: string) {
  const bold = /(?<![\\*])\*\*(?![\s*])((?:[^*\r\n]|\*(?!\*))+?)(?<![\\\s])\*\*(?!\*)/u;
  return text.split(bold).map((part, index) =>
    index % 2 === 0 ? part : <strong key={index}>{part}</strong>,
  );
}

export function WritingPrompt({ text, heading, renderText }: {
  text: string;
  heading?: (text: string) => ReactNode;
  renderText?: (text: string) => ReactNode;
}) {
  const blocks = promptBlocks(text);
  const first = blocks[0];
  const leadingText = heading && first?.kind === "text" ? first.text : undefined;
  return <div data-writing-prompt className="grid min-w-0 gap-3" lang="en">
    {heading?.(leadingText ?? "Đề bài viết")}
    {(leadingText === undefined ? blocks : blocks.slice(1)).map((block, index) => {
      if (block.kind === "text") {
        return <p key={index} className="text-base leading-7 whitespace-pre-line wrap-anywhere">
          {renderText ? renderText(block.text) : renderBold(block.text)}
        </p>;
      }
      if (block.kind === "image") {
        return <Image key={index} src={block.src} alt={block.alt} width={block.width} height={block.height}
          unoptimized className="h-auto max-w-full rounded-lg bg-white" />;
      }
      return <div key={index} role="region" aria-label="Bảng số liệu, có thể cuộn ngang" tabIndex={0}
        className="min-w-0 overflow-x-auto rounded-lg border border-line bg-panel focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
        <table className="w-full text-left text-sm" aria-label="Bảng số liệu của đề bài">
          <thead className="bg-panel-muted"><tr>{block.columns.map((label, column) =>
            <th key={column} scope="col" className="border-b border-line px-3 py-2">{renderBold(label)}</th>
          )}</tr></thead>
          <tbody>{block.rows.map(([label, ...cells], row) => <tr key={row}>
            <th scope="row" className="border-b border-line px-3 py-2">{renderBold(label)}</th>
            {cells.map((cell, column) => <td key={column} className="border-b border-line px-3 py-2 tabular-nums">{renderBold(cell)}</td>)}
          </tr>)}</tbody>
        </table>
      </div>;
    })}
  </div>;
}
