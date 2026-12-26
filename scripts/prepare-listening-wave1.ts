import { readListeningWave, runListeningWaveCli } from "./prepare-listening-wave";

const wave = { number: 1, exercises: 19, thcs: 11, questions: 140, formats: 6 };

export function readListeningWave1(input: string) {
  return readListeningWave(input, wave);
}

runListeningWaveCli(import.meta.url, wave);
