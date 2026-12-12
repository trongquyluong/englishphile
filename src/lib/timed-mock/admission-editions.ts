import { formatPastExamTitle } from "./contest-titles";

type Category = "LEXICO_GRAMMAR" | "READING" | "WRITING";
type QuestionType = "choice" | "text" | "correction";
type Section = [id: string, category: Category, type: QuestionType, count: number, pointsPerQuestion: number, firstNumber?: number];

const lexico = "LEXICO_GRAMMAR";
const reading = "READING";
const writing = "WRITING";
const earlySections = [
  ["i", lexico, "choice", 40, 1],
  ["ii", lexico, "choice", 15, 2],
  ["iii", lexico, "choice", 10, 1],
  ["iv", reading, "choice", 10, 2],
  ["v", lexico, "text", 15, 2],
  ["vi", reading, "text", 15, 2],
  ["vii", writing, "text", 10, 4],
] satisfies Section[];
const sections2017 = [
  ["i-a", lexico, "choice", 30, 5],
  ["i-b", lexico, "choice", 15, 10],
  ["ii-a", reading, "choice", 10, 10],
  ["ii-b", reading, "choice", 5, 10],
  ["ii-c1", reading, "text", 10, 10],
  ["ii-c2", reading, "text", 10, 10, 11],
  ["iii", lexico, "correction", 5, 10],
  ["iv", lexico, "text", 10, 10],
  ["v", writing, "text", 10, 20],
] satisfies Section[];
const hcmSections = [
  ["i-a", lexico, "choice", 20, 1],
  ["i-b1", lexico, "choice", 10, 2],
  ["i-b2", lexico, "choice", 10, 2],
  ["ii-a", reading, "choice", 10, 2],
  ["ii-b", reading, "choice", 5, 2],
  ["ii-c1", reading, "text", 10, 2],
  ["ii-c2", reading, "text", 10, 2],
  ["iii", lexico, "correction", 5, 2],
  ["iv", lexico, "text", 10, 2],
  ["v", writing, "text", 10, 4],
] satisfies Section[];
const ptnkSections = [
  ["p1-1", reading, "choice", 10, 2],
  ["p1-2", reading, "choice", 10, 2],
  ["p1-3", reading, "choice", 6, 2],
  ["p1-4", reading, "choice", 7, 2],
  ["p2", lexico, "choice", 24, 1],
  ["p3", lexico, "text", 10, 2],
  ["p4-1", reading, "text", 10, 2],
  ["p4-2", reading, "text", 10, 2, 11],
  ["p5", writing, "text", 10, 4],
  ["p6", lexico, "correction", 5, 2],
] satisfies Section[];

type Exam = {
  slug: string;
  title: string;
  sourceName: string;
  provinceCode: "ho-chi-minh";
  durationMinutes: number;
  originalMax: number;
  scoreScale: number;
  sections: Section[];
  writingRange?: [min: number, max: number];
  excludedQuestions?: readonly string[];
};

function hcm(year: string, durationMinutes: number, originalMax: number, scoreScale: number,
  sections: Section[], writingRange?: Exam["writingRange"], excludedQuestions?: Exam["excludedQuestions"]): Exam {
  return {
    slug: "chuyen-anh-vao-10-hcm-" + year,
    title: formatPastExamTitle("CHUYÊN", "TP.HCM", year),
    sourceName: "Sở GD&ĐT TP.HCM", provinceCode: "ho-chi-minh", durationMinutes, originalMax, scoreScale, sections, writingRange, excludedQuestions,
  };
}

export const admissionExams = {
  "hcm-2012-2013": hcm("2012-2013", 120, 100, 2, earlySections, undefined, ["iii-3", "iv-10"]),
  "hcm-2014-2015": hcm("2014-2015", 120, 100, 2, earlySections),
  "hcm-2017-2018": hcm("2017-2018", 150, 10, 100, sections2017),
  "hcm-2019-2020": hcm("2019-2020", 150, 100, 2, hcmSections, [3, 8]),
  "hcm-2022-2023": hcm("2022-2023", 150, 100, 2, hcmSections, [3, 8], ["iii-1", "iii-3", "iii-4"]),
  "hcm-2023-2024": hcm("2023-2024", 150, 100, 2, hcmSections, undefined, ["iii-2", "iii-3", "iii-4", "v-9"]),
  "hcm-2024-2025": hcm("2024-2025", 150, 100, 2, hcmSections, [3, 10], ["iii-3"]),
  "hcm-2025-2026": hcm("2025-2026", 150, 100, 2, hcmSections, [3, 10], ["ii-a-5"]),
  "ptnk-2021-2022": {
    slug: "chuyen-anh-vao-10-ptnk-2021-2022",
    title: formatPastExamTitle("CHUYÊN", "Phổ Thông Năng Khiếu HCM", "2021-2022"),
    sourceName: "Trường Phổ thông Năng khiếu, ĐHQG TP.HCM",
    provinceCode: "ho-chi-minh",
    durationMinutes: 120, originalMax: 100, scoreScale: 2, sections: ptnkSections, writingRange: [3, 8],
  } satisfies Exam,
} satisfies Record<string, Exam>;
export type AdmissionEdition = keyof typeof admissionExams;

export function admissionExam(edition: string | undefined): Exam | undefined {
  if (edition && Object.hasOwn(admissionExams, edition)) return admissionExams[edition as AdmissionEdition];
}

export const admissionExamSlugs = Object.values(admissionExams).map(exam => exam.slug);
