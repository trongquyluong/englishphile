import { runListeningWaveCli } from "./prepare-listening-wave";

const wave = {
  number: 4,
  exercises: 16,
  thcs: 8,
  questions: 100,
  formats: 6,
  minimumQuestions: 4,
  transcriptSlugs: [
    "thcs-maska24-m1-p1a-food-waste-mcq",
    "thcs-maska24-m1-p1b-food-waste-matching",
    "thcs-ninh-binh-2022-p3-trina-trevose-mcq",
    "thpt-english-hub-adol03-sleep-gap-fill",
    "thpt-authentic-w3-history-of-alcohol-tfng",
    "thpt-authentic-w3-history-of-alcohol-short-answer",
    "thpt-authentic-w3-history-of-alcohol-gap-fill",
    "thpt-authentic-w4-social-media-brain-matching",
    "thpt-authentic-w4-social-media-brain-short-answer",
    "thpt-authentic-w4-social-media-brain-gap-fill",
    "thpt-authentic-w4-social-media-brain-mcq",
  ],
  internalSourceLabel(sourceNote: string) {
    return `Đề luyện HSG – ${sourceNote}`;
  },
};

runListeningWaveCli(import.meta.url, wave);
