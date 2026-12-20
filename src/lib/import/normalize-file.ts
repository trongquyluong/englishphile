import { MAX_IMPORT_CSV_COLUMNS, MAX_IMPORT_CSV_ROWS, MAX_IMPORT_STRING_LENGTH } from "@/lib/import/resource-limits";
import { assertImportFileSize, ImportTextLimitExceeded, parseBoundedImportJson } from "@/lib/import/text-resource-limits";
import { readingLayoutFindings } from "@/lib/questions/reading-layout";
import { catalogTopicIssue } from "@/lib/gym/catalog";
import type { Difficulty, QuestionType, SkillType, SourceType } from "@prisma/client";
import type {
  ImportIssue,
  NormalizedImportPayload,
  NormalizedProblem,
} from "@/lib/import/types";
import {
  normalizeJsonPayload,
  normalizeQuestion,
  normalizeSourceCollection,
  parseJsonText,
} from "@/lib/import/validation";
import { generateSlug } from "@/lib/import/slug";

const requiredCsvColumns = [
  "sourceName",
  "problemTitle",
  "problemSlug",
  "skillType",
  "questionType",
  "difficulty",
  "topicTags",
  "statement",
  "instructions",
  "prompt",
  "passage",
  "optionsJson",
  "answerJson",
  "explanation",
  "rootWord",
  "keyword",
  "targetSentence",
  "metadataJson",
];

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let state: "plain" | "quoted" | "closed" = "plain";
  let rowCount = 0;
  const endField = () => {
    if (row.length >= MAX_IMPORT_CSV_COLUMNS) throw new ImportTextLimitExceeded("CSV có quá nhiều cột.");
    row.push(field);
    field = "";
    state = "plain";
  };
  const endRow = () => {
    endField();
    if (++rowCount > MAX_IMPORT_CSV_ROWS) throw new ImportTextLimitExceeded("CSV có quá nhiều dòng.");
    if (row.some((cell) => cell.trim())) rows.push(row);
    row = [];
  };

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (state === "quoted") {
      if (char === '"' && text[index + 1] === '"') {
        field += '"';
        index++;
      } else if (char === '"') {
        state = "closed";
      } else {
        field += char;
      }
    } else if (char === ",") {
      endField();
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index++;
      endRow();
    } else if (char === '"' && state === "plain" && field.length === 0) {
      state = "quoted";
    } else if (state === "closed" && (char === " " || char === "\t")) {
      continue;
    } else if (char === '"' || state === "closed") {
      throw new SyntaxError("Invalid CSV quote");
    } else {
      field += char;
    }
    if (field.length > MAX_IMPORT_STRING_LENGTH) throw new ImportTextLimitExceeded("Một ô CSV vượt giới hạn 20.000 ký tự.");
  }
  if (state === "quoted") throw new SyntaxError("Unclosed CSV quote");
  endRow();
  return rows;
}

function parseJsonCell(value: string, path: string, issues: ImportIssue[]) {
  if (!value.trim()) return null;
  try {
    return parseBoundedImportJson(value);
  } catch (error) {
    issues.push({
      level: "error",
      path,
      message: error instanceof ImportTextLimitExceeded ? error.message : "JSON trong ô này không hợp lệ.",
    });
    return null;
  }
}

export function parseCsvImport(text: string) {
  const issues: ImportIssue[] = [];
  let rows: string[][];
  try {
    assertImportFileSize(text);
    rows = parseCsv(text.trim());
  } catch (error) {
    return { rows: [], issues: [{
      level: "error" as const, path: "csv",
      message: error instanceof ImportTextLimitExceeded ? error.message : "CSV có dấu ngoặc kép không hợp lệ.",
    }] };
  }

  if (rows.length < 2) {
    return {
      rows: [],
      issues: [
        {
          level: "error" as const,
          path: "csv",
          message: "CSV cần header và ít nhất một dòng dữ liệu.",
        },
      ],
    };
  }

  const headers = rows[0].map((header) => header.trim());
  const missingColumns = requiredCsvColumns.filter((column) => !headers.includes(column));
  if (missingColumns.length) {
    issues.push({
      level: "error",
      path: "csv.header",
      message: `Thiếu cột: ${missingColumns.join(", ")}.`,
    });
  }

  return {
    rows: rows.slice(1).map((row, rowIndex) => {
      const record: Record<string, string> = Object.create(null);
      headers.forEach((header, index) => {
        record[header] = row[index]?.trim() ?? "";
      });
      return { rowNumber: rowIndex + 2, record };
    }),
    issues,
  };
}

export function normalizeCsvText(text: string) {
  const parsed = parseCsvImport(text);
  const issues: ImportIssue[] = [...parsed.issues];
  const grouped = new Map<string, NormalizedProblem>();

  for (const { rowNumber, record } of parsed.rows) {
    const rowPath = `rows.${rowNumber}`;
    const sourceCollection = normalizeSourceCollection(
      {
        name: record.sourceName,
        description: `Nguồn CSV: ${record.sourceName || "Không tên"}`,
        sourceType: "CSV" as SourceType,
        copyrightNote: "Imported from admin-approved CSV.",
      },
      "CSV",
    );

    if (!sourceCollection) {
      issues.push({ level: "error", path: `${rowPath}.sourceName`, message: "sourceName là bắt buộc." });
      continue;
    }

    const options = parseJsonCell(record.optionsJson, `${rowPath}.optionsJson`, issues);
    const answer = parseJsonCell(record.answerJson, `${rowPath}.answerJson`, issues);
    const metadata = parseJsonCell(record.metadataJson, `${rowPath}.metadataJson`, issues);
    const topicTags = record.topicTags
      .split(",")
      .map((topic) => topic.trim())
      .filter(Boolean);
    const slug = generateSlug(record.problemSlug || record.problemTitle);
    const groupKey = slug || generateSlug(record.problemTitle);

    if (!record.problemTitle.trim()) {
      issues.push({ level: "error", path: `${rowPath}.problemTitle`, message: "problemTitle là bắt buộc." });
      continue;
    }

    if (!record.statement.trim()) {
      issues.push({ level: "error", path: `${rowPath}.statement`, message: "statement là bắt buộc." });
      continue;
    }

    const result = normalizeQuestion(
      {
        type: record.questionType,
        skillType: record.skillType,
        difficulty: record.difficulty,
        prompt: record.prompt,
        passage: record.passage || null,
        options,
        answer,
        explanation: record.explanation || null,
        rootWord: record.rootWord || null,
        keyword: record.keyword || null,
        targetSentence: record.targetSentence || null,
        metadata,
      },
      `${rowPath}.question`,
      grouped.get(groupKey)?.questions.length ?? 0,
    );
    issues.push(...result.issues);
    if (!result.question) continue;

    if (!grouped.has(groupKey)) {
      grouped.set(groupKey, {
        title: record.problemTitle.trim(),
        slug: groupKey,
        skillType: record.skillType as SkillType,
        questionType: record.questionType as QuestionType,
        difficulty: record.difficulty as Difficulty,
        sourceCollection,
        statement: record.statement.trim(),
        instructions: record.instructions || null,
        estimatedMinutes: null,
        topics: topicTags,
        questions: [],
        orderIndex: grouped.size,
      });
    }

    const problem = grouped.get(groupKey);
    if (problem) {
      problem.questions.push({ ...result.question, orderIndex: problem.questions.length });
      problem.topics = [...new Set([...problem.topics, ...topicTags])];
    }
  }

  const problems = [...grouped.values()].filter(problem => {
    issues.push(...readingLayoutFindings(problem).map(({ path, code, message }) => ({
      level: "warning" as const, path: `problems.${problem.slug}.${path}`, code, message,
    })));
    const topicIssue = catalogTopicIssue(problem.topics);
    if (!topicIssue) return true;
    issues.push({ level: "error", path: "problems." + problem.slug + ".topics", message: topicIssue });
    return false;
  });
  return {
    payload: {
      importType: "CSV" as const,
      problems,
    } satisfies NormalizedImportPayload,
    issues,
  };
}

export function normalizeJsonText(text: string) {
  const parsed = parseJsonText(text);
  if (!parsed.data) {
    return {
      payload: null,
      issues: parsed.issues,
    };
  }
  return normalizeJsonPayload(parsed.data);
}

export function normalizeImportFile(importType: "JSON" | "CSV", text: string) {
  return importType === "CSV" ? normalizeCsvText(text) : normalizeJsonText(text);
}
