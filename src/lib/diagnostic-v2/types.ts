export const levels = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
export const skills = ["LISTENING", "SPEAKING", "READING", "WRITING"] as const;
export const bands = ["LOW", "MID", "HIGH"] as const;
export type Level = typeof levels[number];
export type Skill = typeof skills[number];
export type Band = typeof bands[number];
export type ObjectiveSkill = "READING" | "LISTENING";
export type ProductiveSkill = "SPEAKING" | "WRITING";
export type Status = "IN_PROGRESS" | "SKIPPED" | "RECORD_AGAIN" | "PENDING" | "INSUFFICIENT" | "ESTIMATE";
export type Reason = "objective" | "boundary" | "thin-bank" | "below-floor" | "inconsistent" | "human" | "limited-task" | "audio" | "deleted" | "expired";
export type Outcome = { status: "ESTIMATE" | "INSUFFICIENT"; reason: Reason; low?: Level; high?: Level };
export type Question = { id: string; prompt: string; options: string[]; key: number; rationale: string; target: string };
export type Source = { page: string; originalAudio: string; license: string; credit: string; transcript: string };
export type Stimulus = { id: string; level: Level; text?: string; audio?: string; source?: Source; questions: Question[] };
export type Module = { id: string; stimuli: Stimulus[] };
export type ObjectiveForm = {
  kind: "objective"; version: string; keyVersion: string; ruleVersion: string; skill: ObjectiveSkill;
  publication: "PUBLISHED"; stageOne: Module;
  routes: Partial<Record<Band, Module>>; fallback?: Module;
  confirmation: Partial<Record<Level, Module>>;
  rules: { routeLowMax: number; routeHighMin: number; minimumRouteSources: number;
    levelCuts: Partial<Record<Level, { pass: number; minimumSources: number; near: number }>>;
    decisionLevels: Record<string, [Level, Level]>;
    fallbackRange?: { levels: [Level, Level]; minHitsOnEachSource: number };
    maxPlays: number };
};
export type Task = { id: string; title: string; prompt: string };
export type Rubric = { version: string; criteria: Array<{ id: string; label: string; anchors: string[] }> };
export type ProductiveForm = {
  kind: "productive"; version: string; ruleVersion: string; skill: ProductiveSkill; publication: "PUBLISHED";
  band: Band; tasks: [Task, Task]; rubric: Rubric;
};
export type Form = ObjectiveForm | ProductiveForm;
export type Answers = Record<string, string>;
export type Evidence = { id: string; sourceId: string; level: Level; correct: boolean };
export type Progress = {
  modules: string[]; answers: Answers; evidence: Evidence[];
  plays: Record<string, string[]>; outcome?: Outcome;
  reviewDecision?: "AGREEMENT" | "ADJUDICATED";
};
export type TaskRatings = Record<string, Record<string, Level>>;
export const skillLabels: Record<Skill, string> = {
  LISTENING: "Nghe", SPEAKING: "Nói", READING: "Đọc", WRITING: "Viết",
};
export const bandLevels: Record<Band, [Level, Level]> = { LOW: ["A1", "A2"], MID: ["B1", "B2"], HIGH: ["C1", "C2"] };
export const statusLabels: Record<Status, string> = {
  IN_PROGRESS: "Đang làm", SKIPPED: "Đã bỏ qua", RECORD_AGAIN: "Cần ghi âm lại",
  PENDING: "Đang chờ chấm", INSUFFICIENT: "Chưa đủ bằng chứng", ESTIMATE: "Ước lượng pilot",
};
