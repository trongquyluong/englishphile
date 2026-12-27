import { runListeningWaveCli } from "./prepare-listening-wave";

const wave = {
  number: 6,
  exercises: 16,
  thcs: 2,
  questions: 91,
  formats: 4,
  transcriptSlugs: [
    "thpt-hsgqg-whq1706-ex3-digital-divide-short-answer",
    "thpt-hsgqg-whq1706-ex4-ebooks-publishing-short-answer",
    "thpt-hsgqg-whq1706-ex5-ereaders-privacy-short-answer",
    "thpt-hsgqg-whq1006-ex3-phony-retail-brands-short-answer",
    "thpt-hsgqg-whq1006-ex4-jane-snowball-online-shopping-short-answer",
    "thpt-hsgqg-whq1006-ex5-holiday-gift-returns-short-answer",
    "thpt-hsgqg-gf2206-ex4-london-drugs-retail-gap-fill",
  ],
  internalSourceLabel(sourceNote: string) {
    return `Đề luyện HSG – ${sourceNote}`;
  },
};

runListeningWaveCli(import.meta.url, wave);
