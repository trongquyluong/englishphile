import { runListeningWaveCli } from "./prepare-listening-wave";

const wave = {
  number: 5,
  exercises: 15,
  thcs: 7,
  questions: 110,
  formats: 4,
  transcriptSlugs: [
    "thpt-hsgqg-gf2206-ex1-21st-century-education-gap-fill",
    "thpt-hsgqg-whq1706-ex1-fake-online-reviews-short-answer",
    "thpt-hsgqg-whq1706-ex2-rural-broadband-divide-short-answer",
    "thpt-hsgqg-whq1006-ex1-education-evolution-short-answer",
  ],
  internalSourceLabel(sourceNote: string) {
    return `Đề luyện HSG – ${sourceNote}`;
  },
};

runListeningWaveCli(import.meta.url, wave);
