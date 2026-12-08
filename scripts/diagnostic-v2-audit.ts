import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { parseFile } from "music-metadata";
import { calibrationInput, calibrationReport } from "../src/lib/diagnostic-v2/calibration";
import { listeningCandidates } from "../src/lib/diagnostic-v2/pilot/listening-candidates";
import { listeningForm } from "../src/lib/diagnostic-v2/pilot/listening";
import { readingForm } from "../src/lib/diagnostic-v2/pilot/reading-form";
import { productiveForm } from "../src/lib/diagnostic-v2/pilot/productive";
import { allModules, moduleReady } from "../src/lib/diagnostic-v2/scoring";
import { bands, levels } from "../src/lib/diagnostic-v2/types";

const assetDir = "src/lib/diagnostic-v2/pilot/audio";
const priorAssetDir = "public/media/listening/phase2-listening-pilot-001";
const reviewAssetDir = "src/lib/diagnostic-v2/pilot/review-audio";
const paths: Record<string, [string, string]> = {
  "nasa-audience.mp3": [reviewAssetDir, "62368fcac3910ad79a3800560b4d3255e5a08f7194d06c7774cc45aed4b4581a"],
  "nasa-spacesuit.mp3": [reviewAssetDir, "d70305e2b4a4070a95993a43252b96e41ab452c25abc0060949ced5f86884b8b"],
  "voa-welcome-v1.mp3": [assetDir, "f9bd90edddbb8736f64fb5cb3a34ab5a27aecd6e99510977e7b820caf47c5cf7"],
  "voa-house-v1.mp3": [assetDir, "d0a785ada7babff5d4a8e126dd2ee7aaeab8d1ae58d996c97abd2033d6202f61"],
  "voa-gym-v1.mp3": [assetDir, "a2ea933905fe40a710160ac8d8b128631b8736c9b61dbd96cbc348c7d5a09cf5"],
  "voa-friday-v1.mp3": [assetDir, "0dfdffd9625a93125c93ebd0231da2e8810024eb0efc7e04b49fe5dfbd7b6304"],
  "continue-a-conversation-v1.mp3": [priorAssetDir, "2f358c36f0f11c8ab362af3a704ed28ba250a090c499b580e78f419edbfaba09"],
  "living-science-exhibit-v1.mp3": [priorAssetDir, "6f8db4e76e44de31f4f899ed78332abf37cf9c3cd12f9bd802f42865837ffa3c"],
};

async function audit() {
  const forms = [readingForm, listeningForm];
  const content = forms.map(form => {
    const modules = allModules(form);
    const unique = [...new Map(modules.flatMap(module => module.stimuli.map(stimulus => [stimulus.id, stimulus] as const))).values()];
    return {
      skill: form.skill, version: form.version, rules: form.ruleVersion,
      modules: modules.map(module => ({ id: module.id, ready: moduleReady(form, module), sources: module.stimuli.length })),
      sampled: levels.map(level => ({
        level, sources: unique.filter(stimulus => stimulus.level === level).length,
        items: unique.filter(stimulus => stimulus.level === level).reduce((sum, stimulus) => sum + stimulus.questions.length, 0),
      })),
    };
  });
  const audio = await Promise.all(Object.entries(paths).map(async ([filename, [folder, expected]]) => {
    const file = `${folder}/${filename}`;
    const [data, parsed] = await Promise.all([readFile(file), parseFile(file)]);
    const sha256 = createHash("sha256").update(data).digest("hex");
    return { filename, sha256, bytes: data.byteLength, duration: parsed.format.duration, verified: sha256 === expected && !!parsed.format.duration };
  }));
  const scoredAudio = new Set(allModules(listeningForm).flatMap(module => module.stimuli.map(stimulus => stimulus.audio)));
  const candidates = listeningCandidates.map(candidate => {
    const filename = `${candidate.id}.mp3`;
    const file = audio.find(asset => asset.filename === filename);
    const coverage = new Set(candidate.questions.map(question => question.target));
    const verified = Boolean(file?.verified && file.duration &&
      Math.abs(file.duration - (candidate.to - candidate.from)) < 0.25 && !scoredAudio.has(filename) &&
      candidate.band.split("/").every(level => coverage.has(level as "B2" | "C1" | "C2")) &&
      candidate.questions.every(question => question.from >= candidate.from && question.from < question.to && question.to <= candidate.to &&
        new Set(question.choices).size === 4 && question.rationale.trim().length > 0));
    return { id: candidate.id, state: "PENDING_REVIEW", band: candidate.band, items: candidate.questions.length, verified };
  });
  const productive = (["WRITING", "SPEAKING"] as const).flatMap(skill => bands.map(band => {
    const form = productiveForm(skill, band);
    return { version: form.version, rubric: form.rubric.version, tasks: form.tasks.length,
      verified: form.tasks.every(task => task.prompt.length > 40) && form.rubric.criteria.every(criterion => criterion.anchors.length === levels.length) };
  }));
  if (content.some(form => form.modules.some(module => !module.ready)) || audio.some(asset => !asset.verified) || productive.some(form => !form.verified) || candidates.some(candidate => !candidate.verified)) process.exitCode = 1;
  return { content, audio, candidates, productive, calibrated: false };
}

async function main() {
  const file = process.argv[2];
  const result = file ? calibrationReport(calibrationInput.parse(JSON.parse(await readFile(file, "utf8")))) : await audit();
  console.log(JSON.stringify(result, null, 2));
}
main().catch(() => { console.error("Tệp dữ liệu, cấu trúc đề hoặc tệp âm thanh chưa hợp lệ."); process.exitCode = 1; });
