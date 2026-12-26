import { runListeningWaveCli } from "./prepare-listening-wave";

const wave = {
  number: 3,
  exercises: 14,
  thcs: 2,
  questions: 115,
  formats: 4,
  transcriptSlugs: [
    "thpt-hung-yen-dtqg-2021-p3-stay-safe-malware-gap-fill",
    "thpt-authentic-w1-bible-overview-tfng",
    "thpt-authentic-w1-bible-overview-short-answer",
    "thpt-authentic-w1-bible-overview-gap-fill",
  ],
  internalSourceLabel(sourceNote: string) {
    return `Đề luyện HSG – ${sourceNote}`;
  },
};

runListeningWaveCli(import.meta.url, wave);
