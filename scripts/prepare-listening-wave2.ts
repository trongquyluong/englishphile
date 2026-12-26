import { readListeningWave, runListeningWaveCli } from "./prepare-listening-wave";

const ambrosiaTeamSource = /^Ambrosia (?:Authentic Listening 13\/11\/2019|HSG Listening (?:01|02|05)) \(Đội tuyển HSG THPT(?: – [^()]+)?\)$/u;

const wave = {
  number: 2,
  exercises: 13,
  thcs: 9,
  questions: 104,
  formats: 3,
  transcriptSlugs: ["thpt-ambrosia-2019-awkwardness-gap-fill"],
  internalSourceLabel(sourceNote: string) {
    return ambrosiaTeamSource.test(sourceNote) ? `Đề luyện HSG THPT – ${sourceNote}` : sourceNote;
  },
};

export function readListeningWave2(input: string) {
  return readListeningWave(input, wave);
}

runListeningWaveCli(import.meta.url, wave);
