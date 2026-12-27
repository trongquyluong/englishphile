export const listeningExerciseDirections = {
  MULTIPLE_CHOICE: "Choose the best answer.",
  NOTES_ONE_WORD: "Complete the notes with ONE WORD for each answer.",
  NOTES_THREE_WORDS_OR_NUMBER: "Complete the notes with NO MORE THAN THREE WORDS AND/OR A NUMBER for each answer.",
  NOTES_THREE_WORDS: "Complete the notes with NO MORE THAN THREE WORDS for each answer.",
  NOTES_FORMULA: "Complete the notes with NO MORE THAN TWO WORDS AND/OR A CHEMICAL FORMULA for each answer.",
  TRUE_FALSE: "Choose TRUE or FALSE according to the recording.",
} as const;

export const listeningPracticeLevels = {
  LOWER_SECONDARY_STARTER: "THCS khởi động",
  LOWER_SECONDARY_ADVANCED: "THCS nâng cao",
  UPPER_SECONDARY_ADVANCED: "THPT nâng cao",
} as const;

type ListeningPracticeLevel = keyof typeof listeningPracticeLevels;

export function readListeningPracticeLevel(metadataValue: unknown): ListeningPracticeLevel | undefined {
  const level = ownString(ownDataValue(metadataValue, "listening"), "practiceLevel");
  return level && Object.hasOwn(listeningPracticeLevels, level) ? level as ListeningPracticeLevel : undefined;
}

type ListeningExerciseGroup = keyof typeof listeningExerciseDirections;

function readExerciseGroup(metadataValue: unknown, questionType: string): ListeningExerciseGroup | undefined {
  const group = ownString(ownDataValue(metadataValue, "listening"), "exerciseGroup");
  if (!group || !Object.hasOwn(listeningExerciseDirections, group)) return undefined;
  const exerciseGroup = group as ListeningExerciseGroup;
  const isNotes = exerciseGroup.startsWith("NOTES_");
  return isNotes === (questionType === "LISTENING_SHORT_ANSWER") ? exerciseGroup : undefined;
}

export function isListeningTrueFalse(options: readonly ListeningOption[]) {
  return options.length === 2 &&
    options.some(({ id, text }) => id === "A" && text === "TRUE") &&
    options.some(({ id, text }) => id === "B" && text === "FALSE");
}

export const LISTENING_MCQ_OPTION_IDS = ["A", "B", "C", "D"] as const;
const listeningMatchingOptionIds = [...LISTENING_MCQ_OPTION_IDS, "E", "F", "G", "H", "I", "J"] as const;

export function isListeningMatching(metadata: unknown) {
  return ownString(ownDataValue(metadata, "listening"), "practiceFormat") === "MATCHING";
}

export function hasListeningTruthOptions(options: readonly ListeningOption[]) {
  return isListeningTrueFalse(options) || (options.length === 3 &&
    ["TRUE", "FALSE", "NOT GIVEN"].every(text => options.some(option => option.text.toUpperCase() === text)));
}

export const LISTENING_RIGHTS_CLASSIFICATIONS = [
  "OWNED",
  "COMMISSIONED",
  "DIRECT_PERMISSION",
  "CC_BY_4_0",
  "CC_BY_SA_4_0",
  "PUBLIC_DOMAIN",
] as const;

const LISTENING_ASSET_REF_PATTERN =
  /^\/media\/listening\/(?:[a-z0-9]+(?:[a-z0-9_-]*[a-z0-9])?\/)*[a-z0-9]+(?:[a-z0-9_-]*[a-z0-9])?-v[1-9]\d*\.mp3$/;
const LANGUAGE_TAG_PATTERN = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
const INTERNAL_EVIDENCE_REF_PATTERN = /^[A-Za-z0-9][A-Za-z0-9:._/-]*$/;
const FORBIDDEN_INLINE_CONTROLS = /[\x00-\x1F\x7F-\x9F]/;
const INTERNAL_EXAM_SOURCE_PATTERN = /^(?:Đề .*(?:\bHSG\b|Anh Chuyên|Chuyên Anh)|Englishphile Mock Test \(05\/2024\) – Part [12]$)/iu;
const FORBIDDEN_TRANSCRIPT_CONTROLS = /[\x00-\x09\x0B-\x1F\x7F-\x9F]/;

export type ListeningContractIssueCode =
  | "LISTENING_PROMPT_REQUIRED"
  | "LISTENING_MCQ_OPTIONS_REQUIRED"
  | "LISTENING_MCQ_OPTION_COUNT_INVALID"
  | "LISTENING_MCQ_OPTION_ID_INVALID"
  | "LISTENING_MCQ_OPTION_ID_DUPLICATE"
  | "LISTENING_MCQ_OPTION_TEXT_INVALID"
  | "LISTENING_MCQ_CORRECT_OPTION_REQUIRED"
  | "LISTENING_MCQ_CORRECT_OPTION_NOT_IN_OPTIONS"
  | "LISTENING_SHORT_ACCEPTED_REQUIRED"
  | "LISTENING_SHORT_ACCEPTED_INVALID"
  | "LISTENING_SHORT_ACCEPTED_TOO_MANY"
  | "LISTENING_SHORT_ACCEPTED_TOO_LONG"
  | "LISTENING_SHORT_ACCEPTED_DUPLICATE"
  | "LISTENING_DESCRIPTOR_REQUIRED"
  | "LISTENING_VERSION_UNSUPPORTED"
  | "LISTENING_AUDIO_REQUIRED"
  | "LISTENING_ASSET_REF_INVALID"
  | "LISTENING_MEDIA_AVAILABILITY_INVALID"
  | "LISTENING_MIME_UNSUPPORTED"
  | "LISTENING_BYTE_LENGTH_INVALID"
  | "LISTENING_DURATION_INVALID"
  | "LISTENING_UNAVAILABLE_BEHAVIOR_INVALID"
  | "LISTENING_PART_LABEL_INVALID"
  | "LISTENING_TRANSCRIPT_INVALID"
  | "LISTENING_INTERNAL_EXAM_SOURCE_INVALID"
  | "LISTENING_TRANSCRIPT_TEXT_INVALID"
  | "LISTENING_TRANSCRIPT_LANGUAGE_INVALID"
  | "LISTENING_TRANSCRIPT_POLICY_INVALID"
  | "LISTENING_ATTRIBUTION_REQUIRED"
  | "LISTENING_ATTRIBUTION_INVALID"
  | "LISTENING_RIGHTS_CLASSIFICATION_REQUIRED"
  | "LISTENING_RIGHTS_CLASSIFICATION_INVALID"
  | "LISTENING_RIGHTS_EVIDENCE_INVALID";

export type ListeningContractIssue = {
  code: ListeningContractIssueCode;
  path: string;
  message: string;
  importLevel: "error" | "warning";
};

export type ListeningContractResult = {
  valid: boolean;
  issues: ListeningContractIssue[];
};

export type ListeningOption = {
  id: (typeof listeningMatchingOptionIds)[number];
  text: string;
};

export type ListeningMCQAnswerContractResult = ListeningContractResult & {
  options: ListeningOption[];
  correctOptionId: ListeningOption["id"] | null;
};

export type ListeningShortAnswerContractResult = ListeningContractResult & {
  acceptedAnswers: string[];
};

export type ListeningTranscriptReviewProjection = {
  partLabel: string | null;
  languageTag: string;
  transcript: string;
};

type ListeningDescriptor = {
  version: 1;
  partLabel: string | null;
  audio: {
    assetRef: string;
    availability: "AVAILABLE";
    mimeType: "audio/mpeg";
    byteLength: number;
    durationMs: number;
  };
  transcript: {
    text: string;
    languageTag: string;
    availabilityPolicy: "AFTER_SUBMISSION";
  } | null;
  attributionText: string | null;
  unavailableBehavior: "BLOCK_PROBLEM";
};

function issue(
  code: ListeningContractIssueCode,
  path: string,
  message: string,
  importLevel: "error" | "warning",
): ListeningContractIssue {
  return { code, path, message, importLevel };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function ownDataValue(value: unknown, key: string): unknown {
  if (!isRecord(value) && !Array.isArray(value)) return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  return descriptor && Object.hasOwn(descriptor, "value")
    ? descriptor.value
    : undefined;
}

function ownString(value: unknown, key: string): string | null {
  const candidate = ownDataValue(value, key);
  return typeof candidate === "string" ? candidate : null;
}

function copyOwnDataRecord(value: unknown): Record<string, unknown> | null {
  if (!isRecord(value)) return null;
  const copy: Record<string, unknown> = {};
  for (const [key, descriptor] of Object.entries(
    Object.getOwnPropertyDescriptors(value),
  )) {
    if (Object.hasOwn(descriptor, "value")) copy[key] = descriptor.value;
  }
  return copy;
}

function normalizeOwnString(
  record: Record<string, unknown>,
  key: string,
  transform: (value: string) => string = (value) => value.trim(),
) {
  const value = ownString(record, key);
  if (value !== null) record[key] = transform(value);
}

function validateAssetRef(value: unknown) {
  return (
    typeof value === "string" &&
    value.length <= 240 &&
    LISTENING_ASSET_REF_PATTERN.test(value)
  );
}

function validateListeningMetadataDescriptor(metadata: unknown): {
  descriptor: ListeningDescriptor | null;
  issues: ListeningContractIssue[];
} {
  const issues: ListeningContractIssue[] = [];
  const listeningValue = ownDataValue(metadata, "listening");

  if (!isRecord(metadata) || !isRecord(listeningValue)) {
    return {
      descriptor: null,
      issues: [
        issue(
          "LISTENING_DESCRIPTOR_REQUIRED",
          "metadata.listening",
          "Listening cần metadata.listening hoàn chỉnh.",
          "warning",
        ),
      ],
    };
  }

  const listening = listeningValue;
  const version = ownDataValue(listening, "version");
  if (version !== 1) {
    issues.push(
      issue(
        "LISTENING_VERSION_UNSUPPORTED",
        "metadata.listening.version",
        "metadata.listening.version phải là 1.",
        "warning",
      ),
    );
  }

  const partLabelValue = ownDataValue(listening, "partLabel");
  const partLabel = typeof partLabelValue === "string" ? partLabelValue.trim() : null;
  if (
    partLabelValue !== undefined &&
    (typeof partLabelValue !== "string" ||
      partLabel === null ||
      partLabel.length === 0 ||
      partLabel.length > 80 ||
      FORBIDDEN_INLINE_CONTROLS.test(partLabel))
  ) {
    issues.push(
      issue(
        "LISTENING_PART_LABEL_INVALID",
        "metadata.listening.partLabel",
        "partLabel nếu có phải là chuỗi từ 1–80 ký tự an toàn.",
        "warning",
      ),
    );
  }

  const audioValue = ownDataValue(listening, "audio");
  if (!isRecord(audioValue)) {
    issues.push(
      issue(
        "LISTENING_AUDIO_REQUIRED",
        "metadata.listening.audio",
        "Cần metadata.listening.audio.",
        "warning",
      ),
    );
  } else {
    const assetRef = ownDataValue(audioValue, "assetRef");
    if (!validateAssetRef(assetRef)) {
      issues.push(
        issue(
          "LISTENING_ASSET_REF_INVALID",
          "metadata.listening.audio.assetRef",
          "assetRef phải là đường dẫn MP3 cùng nguồn, có phiên bản, dưới /media/listening/.",
          "warning",
        ),
      );
    }
    if (ownDataValue(audioValue, "availability") !== "AVAILABLE") {
      issues.push(
        issue(
          "LISTENING_MEDIA_AVAILABILITY_INVALID",
          "metadata.listening.audio.availability",
          "Media phải ở trạng thái AVAILABLE; UNAVAILABLE hoặc ARCHIVED không thể xuất bản.",
          "warning",
        ),
      );
    }
    if (ownDataValue(audioValue, "mimeType") !== "audio/mpeg") {
      issues.push(
        issue(
          "LISTENING_MIME_UNSUPPORTED",
          "metadata.listening.audio.mimeType",
          "Chỉ hỗ trợ mimeType audio/mpeg.",
          "warning",
        ),
      );
    }
    const byteLength = ownDataValue(audioValue, "byteLength");
    if (
      typeof byteLength !== "number" ||
      !Number.isSafeInteger(byteLength) ||
      byteLength < 1 ||
      byteLength > 15_728_640
    ) {
      issues.push(
        issue(
          "LISTENING_BYTE_LENGTH_INVALID",
          "metadata.listening.audio.byteLength",
          "byteLength phải từ 1 byte đến 15 MiB.",
          "warning",
        ),
      );
    }
    const durationMs = ownDataValue(audioValue, "durationMs");
    if (
      typeof durationMs !== "number" ||
      !Number.isSafeInteger(durationMs) ||
      durationMs < 5_000 ||
      durationMs > 900_000
    ) {
      issues.push(
        issue(
          "LISTENING_DURATION_INVALID",
          "metadata.listening.audio.durationMs",
          "durationMs phải từ 5.000 đến 900.000.",
          "warning",
        ),
      );
    }
  }

  const sourceNote = ownDataValue(listening, "internalExamSourceNote");
  const internalExam = isInternalListeningExamSourceNote(sourceNote);
  if (sourceNote !== undefined && !internalExam) {
    issues.push(issue(
      "LISTENING_INTERNAL_EXAM_SOURCE_INVALID",
      "metadata.listening.internalExamSourceNote",
      "Nguồn nội bộ phải ghi rõ đề HSG, Chuyên Anh hoặc đề mô phỏng Englishphile đã được duyệt.",
      "warning",
    ));
  }

  const transcriptValue = ownDataValue(listening, "transcript");
  if (transcriptValue != null && !isRecord(transcriptValue)) {
    issues.push(
      issue(
        "LISTENING_TRANSCRIPT_INVALID",
        "metadata.listening.transcript",
        "Transcript nếu được cung cấp phải có văn bản, ngôn ngữ và quy tắc hiển thị.",
        "warning",
      ),
    );
  } else if (isRecord(transcriptValue)) {
    const text = ownDataValue(transcriptValue, "text");
    if (
      typeof text !== "string" ||
      text.trim().length < 1 ||
      text.trim().length > 20_000 ||
      FORBIDDEN_TRANSCRIPT_CONTROLS.test(text)
    ) {
      issues.push(
        issue(
          "LISTENING_TRANSCRIPT_TEXT_INVALID",
          "metadata.listening.transcript.text",
          "Transcript phải là văn bản an toàn từ 1–20.000 ký tự.",
          "warning",
        ),
      );
    }
    const languageTag = ownDataValue(transcriptValue, "languageTag");
    if (
      typeof languageTag !== "string" ||
      languageTag.length > 35 ||
      !LANGUAGE_TAG_PATTERN.test(languageTag)
    ) {
      issues.push(
        issue(
          "LISTENING_TRANSCRIPT_LANGUAGE_INVALID",
          "metadata.listening.transcript.languageTag",
          "languageTag phải là mã BCP-47 hợp lệ.",
          "warning",
        ),
      );
    }
    if (ownDataValue(transcriptValue, "availabilityPolicy") !== "AFTER_SUBMISSION") {
      issues.push(
        issue(
          "LISTENING_TRANSCRIPT_POLICY_INVALID",
          "metadata.listening.transcript.availabilityPolicy",
          "availabilityPolicy phải là AFTER_SUBMISSION.",
          "warning",
        ),
      );
    }
  }

  const attributionValue = ownDataValue(listening, "attribution");
  if (!isRecord(attributionValue) && (!internalExam || attributionValue != null)) {
    issues.push(
      issue(
        "LISTENING_ATTRIBUTION_REQUIRED",
        "metadata.listening.attribution",
        "Cần attribution hiển thị cho người học.",
        "warning",
      ),
    );
  } else if (isRecord(attributionValue)) {
    const displayText = ownDataValue(attributionValue, "displayText");
    if (
      typeof displayText !== "string" ||
      displayText.trim().length < 1 ||
      displayText.trim().length > 240 ||
      FORBIDDEN_INLINE_CONTROLS.test(displayText) ||
      /[<>]/.test(displayText)
    ) {
      issues.push(
        issue(
          "LISTENING_ATTRIBUTION_INVALID",
          "metadata.listening.attribution.displayText",
          "displayText phải là văn bản thuần từ 1–240 ký tự.",
          "warning",
        ),
      );
    }
  }

  const rightsValue = ownDataValue(listening, "rights");
  if (!isRecord(rightsValue) && (!internalExam || rightsValue != null)) {
    issues.push(
      issue(
        "LISTENING_RIGHTS_CLASSIFICATION_REQUIRED",
        "metadata.listening.rights",
        "Cần metadata quyền sử dụng nội bộ.",
        "warning",
      ),
    );
  } else if (isRecord(rightsValue)) {
    const classification = ownDataValue(rightsValue, "classification");
    if (typeof classification !== "string" || classification.trim().length === 0) {
      issues.push(
        issue(
          "LISTENING_RIGHTS_CLASSIFICATION_REQUIRED",
          "metadata.listening.rights.classification",
          "classification là bắt buộc.",
          "warning",
        ),
      );
    } else if (
      !(LISTENING_RIGHTS_CLASSIFICATIONS as readonly string[]).includes(classification)
    ) {
      issues.push(
        issue(
          "LISTENING_RIGHTS_CLASSIFICATION_INVALID",
          "metadata.listening.rights.classification",
          "classification không thuộc nhóm quyền sử dụng được hỗ trợ.",
          "warning",
        ),
      );
    }
    const evidenceRef = ownDataValue(rightsValue, "evidenceRef");
    if (
      typeof evidenceRef !== "string" ||
      evidenceRef.trim().length < 1 ||
      evidenceRef.trim().length > 200 ||
      !INTERNAL_EVIDENCE_REF_PATTERN.test(evidenceRef) ||
      evidenceRef.includes("..") ||
      evidenceRef.includes("://") ||
      FORBIDDEN_INLINE_CONTROLS.test(evidenceRef)
    ) {
      issues.push(
        issue(
          "LISTENING_RIGHTS_EVIDENCE_INVALID",
          "metadata.listening.rights.evidenceRef",
          "evidenceRef nội bộ không hợp lệ.",
          "warning",
        ),
      );
    }
  }

  if (ownDataValue(listening, "unavailableBehavior") !== "BLOCK_PROBLEM") {
    issues.push(
      issue(
        "LISTENING_UNAVAILABLE_BEHAVIOR_INVALID",
        "metadata.listening.unavailableBehavior",
        "unavailableBehavior phải là BLOCK_PROBLEM.",
        "warning",
      ),
    );
  }

  if (issues.length > 0 || !isRecord(audioValue)) {
    return { descriptor: null, issues };
  }

  return {
    descriptor: {
      version: 1,
      partLabel,
      audio: {
        assetRef: ownString(audioValue, "assetRef") as string,
        availability: "AVAILABLE",
        mimeType: "audio/mpeg",
        byteLength: ownDataValue(audioValue, "byteLength") as number,
        durationMs: ownDataValue(audioValue, "durationMs") as number,
      },
      transcript: isRecord(transcriptValue) ? {
        text: ownString(transcriptValue, "text") as string,
        languageTag: ownString(transcriptValue, "languageTag") as string,
        availabilityPolicy: "AFTER_SUBMISSION",
      } : null,
      attributionText: ownString(attributionValue, "displayText")?.trim() ?? null,
      unavailableBehavior: "BLOCK_PROBLEM",
    },
    issues,
  };
}

export function isInternalListeningExamSourceNote(value: unknown): value is string {
  return typeof value === "string" && value.length <= 240 &&
    !FORBIDDEN_INLINE_CONTROLS.test(value) && !/[<>]/.test(value) && INTERNAL_EXAM_SOURCE_PATTERN.test(value);
}

export function validateListeningMetadata(metadata: unknown): ListeningContractIssue[] {
  return validateListeningMetadataDescriptor(metadata).issues;
}

export function projectListeningTranscriptReview(
  metadata: unknown,
): ListeningTranscriptReviewProjection | null {
  const { descriptor } = validateListeningMetadataDescriptor(metadata);
  if (!descriptor?.transcript) return null;

  return {
    partLabel: descriptor.partLabel,
    languageTag: descriptor.transcript.languageTag,
    transcript: descriptor.transcript.text,
  };
}

export function validateListeningMCQAnswerContract(
  optionsValue: unknown,
  answerValue: unknown,
  matching = false,
): ListeningMCQAnswerContractResult {
  const validIds: readonly string[] = matching ? listeningMatchingOptionIds : LISTENING_MCQ_OPTION_IDS;
  const issues: ListeningContractIssue[] = [];
  const options: ListeningOption[] = [];

  if (!Array.isArray(optionsValue) || optionsValue.length === 0) {
    issues.push(
      issue(
        "LISTENING_MCQ_OPTIONS_REQUIRED",
        "options",
        "LISTENING_MCQ cần options.",
        "error",
      ),
    );
  } else {
    const seenIds = new Set<string>();
    for (let index = 0; index < optionsValue.length; index += 1) {
      const rawOption = ownDataValue(optionsValue, String(index));
      const rawId = ownString(rawOption, "id");
      const canonicalId = rawId?.trim().toUpperCase() ?? "";
      const rawText = ownString(rawOption, "text");
      const text = rawText?.trim() ?? "";

      if (!validIds.includes(canonicalId)) {
        issues.push(
          issue(
            "LISTENING_MCQ_OPTION_ID_INVALID",
            `options.${index}.id`,
            matching ? "Mã lựa chọn phải nằm trong khoảng A–J." : "Mã lựa chọn phải là A, B, C hoặc D.",
            "error",
          ),
        );
      } else if (seenIds.has(canonicalId)) {
        issues.push(
          issue(
            "LISTENING_MCQ_OPTION_ID_DUPLICATE",
            `options.${index}.id`,
            "Mỗi mã lựa chọn chỉ được xuất hiện một lần.",
            "error",
          ),
        );
      } else {
        seenIds.add(canonicalId);
      }

      if (
        rawText === null ||
        text.length < 1 ||
        text.length > 500 ||
        FORBIDDEN_INLINE_CONTROLS.test(text)
      ) {
        issues.push(
          issue(
            "LISTENING_MCQ_OPTION_TEXT_INVALID",
            `options.${index}.text`,
            "Nội dung lựa chọn phải là văn bản an toàn từ 1–500 ký tự.",
            "error",
          ),
        );
      }

      if (
        validIds.includes(canonicalId) &&
        rawText !== null &&
        text.length > 0 &&
        text.length <= 500 &&
        !FORBIDDEN_INLINE_CONTROLS.test(text) &&
        options.every((candidate) => candidate.id !== canonicalId)
      ) {
        options.push({ id: canonicalId as ListeningOption["id"], text });
      }
    }

    const count = optionsValue.length;
    const validCount = matching
      ? count >= 5 && count <= listeningMatchingOptionIds.length
      : count === 3 || count === 4 || (count === 2 && isListeningTrueFalse(options));
    if (!validCount) {
      issues.unshift(issue(
        "LISTENING_MCQ_OPTION_COUNT_INVALID",
        "options",
        matching ? "Bài nối đáp án cần từ 5 đến 10 lựa chọn." : "LISTENING_MCQ cần đúng 3 hoặc 4 options.",
        "error",
      ));
    }
  }

  const rawCorrectOptionId = ownString(answerValue, "correctOptionId");
  const correctOptionId = rawCorrectOptionId?.trim().toUpperCase() ?? "";
  if (!correctOptionId) {
    issues.push(
      issue(
        "LISTENING_MCQ_CORRECT_OPTION_REQUIRED",
        "answer.correctOptionId",
        "LISTENING_MCQ cần correctOptionId.",
        "error",
      ),
    );
  } else if (!options.some((option) => option.id === correctOptionId)) {
    issues.push(
      issue(
        "LISTENING_MCQ_CORRECT_OPTION_NOT_IN_OPTIONS",
        "answer.correctOptionId",
        "correctOptionId phải thuộc các options hợp lệ.",
        "error",
      ),
    );
  }

  return {
    valid: issues.length === 0,
    issues,
    options: issues.some((candidate) => candidate.path.startsWith("options")) ? [] : options,
    correctOptionId:
      issues.length === 0 ? (correctOptionId as ListeningOption["id"]) : null,
  };
}

export function validateListeningMCQContract(
  optionsValue: unknown,
  answerValue: unknown,
  metadataValue: unknown,
  promptValue?: string,
): ListeningMCQAnswerContractResult {
  const answerContract = validateListeningMCQAnswerContract(optionsValue, answerValue, isListeningMatching(metadataValue));
  const issues = [...answerContract.issues];
  if (typeof promptValue !== "string" || promptValue.trim().length === 0) {
    issues.unshift(
      issue(
        "LISTENING_PROMPT_REQUIRED",
        "prompt",
        "LISTENING_MCQ cần prompt.",
        "error",
      ),
    );
  }
  issues.push(...validateListeningMetadata(metadataValue));
  return { ...answerContract, valid: issues.length === 0, issues };
}

export function validateListeningShortAnswerAnswerContract(
  answerValue: unknown,
): ListeningShortAnswerContractResult {
  const issues: ListeningContractIssue[] = [];
  const acceptedValue = ownDataValue(answerValue, "acceptedAnswers");
  const acceptedAnswers: string[] = [];

  if (!Array.isArray(acceptedValue) || acceptedValue.length === 0) {
    issues.push(
      issue(
        "LISTENING_SHORT_ACCEPTED_REQUIRED",
        "answer.acceptedAnswers",
        "LISTENING_SHORT_ANSWER cần ít nhất một acceptedAnswers không rỗng.",
        "error",
      ),
    );
  } else {
    if (acceptedValue.length > 8) {
      issues.push(
        issue(
          "LISTENING_SHORT_ACCEPTED_TOO_MANY",
          "answer.acceptedAnswers",
          "LISTENING_SHORT_ANSWER hỗ trợ tối đa 8 acceptedAnswers.",
          "error",
        ),
      );
    }

    const normalizedAnswers = new Set<string>();
    for (let index = 0; index < acceptedValue.length; index += 1) {
      const rawAnswer = ownDataValue(acceptedValue, String(index));
      const answer = typeof rawAnswer === "string" ? rawAnswer.trim() : "";
      if (!answer || FORBIDDEN_INLINE_CONTROLS.test(answer)) {
        issues.push(
          issue(
            "LISTENING_SHORT_ACCEPTED_INVALID",
            `answer.acceptedAnswers.${index}`,
            "Accepted answer phải là văn bản không rỗng.",
            "error",
          ),
        );
      } else if (answer.length > 120) {
        issues.push(
          issue(
            "LISTENING_SHORT_ACCEPTED_TOO_LONG",
            `answer.acceptedAnswers.${index}`,
            "Mỗi accepted answer tối đa 120 ký tự.",
            "error",
          ),
        );
      } else {
        const duplicateKey = answer.normalize("NFKC").toLocaleLowerCase("en");
        if (normalizedAnswers.has(duplicateKey)) {
          issues.push(
            issue(
              "LISTENING_SHORT_ACCEPTED_DUPLICATE",
              `answer.acceptedAnswers.${index}`,
              "Các accepted answer không được trùng lặp.",
              "error",
            ),
          );
        } else {
          normalizedAnswers.add(duplicateKey);
          acceptedAnswers.push(answer);
        }
      }
    }
  }

  return {
    valid: issues.length === 0,
    issues,
    acceptedAnswers: issues.length === 0 ? acceptedAnswers : [],
  };
}

export function validateListeningShortAnswerContract(
  answerValue: unknown,
  metadataValue: unknown,
  promptValue?: string,
): ListeningShortAnswerContractResult {
  const answerContract = validateListeningShortAnswerAnswerContract(answerValue);
  const issues = [...answerContract.issues];
  if (typeof promptValue !== "string" || promptValue.trim().length === 0) {
    issues.unshift(
      issue(
        "LISTENING_PROMPT_REQUIRED",
        "prompt",
        "LISTENING_SHORT_ANSWER cần prompt.",
        "error",
      ),
    );
  }
  issues.push(...validateListeningMetadata(metadataValue));
  return { ...answerContract, valid: issues.length === 0, issues };
}

export function normalizeListeningMetadataForImport(metadataValue: unknown): unknown {
  const metadata = copyOwnDataRecord(metadataValue);
  if (!metadata) return metadataValue ?? null;
  const listening = copyOwnDataRecord(ownDataValue(metadataValue, "listening"));
  if (!listening) return metadata;

  normalizeOwnString(listening, "partLabel");
  normalizeOwnString(listening, "internalExamSourceNote");
  normalizeOwnString(listening, "unavailableBehavior", (value) =>
    value.trim().toUpperCase(),
  );

  const audio = copyOwnDataRecord(ownDataValue(listening, "audio"));
  if (audio) {
    normalizeOwnString(audio, "assetRef");
    normalizeOwnString(audio, "availability", (value) => value.trim().toUpperCase());
    normalizeOwnString(audio, "mimeType", (value) => value.trim().toLowerCase());
    listening.audio = audio;
  }

  const transcript = copyOwnDataRecord(ownDataValue(listening, "transcript"));
  if (transcript) {
    normalizeOwnString(transcript, "text", (value) => value.replace(/\r\n/g, "\n"));
    normalizeOwnString(transcript, "languageTag");
    normalizeOwnString(transcript, "availabilityPolicy", (value) =>
      value.trim().toUpperCase(),
    );
    listening.transcript = transcript;
  }

  const attribution = copyOwnDataRecord(ownDataValue(listening, "attribution"));
  if (attribution) {
    normalizeOwnString(attribution, "displayText");
    listening.attribution = attribution;
  }

  const rights = copyOwnDataRecord(ownDataValue(listening, "rights"));
  if (rights) {
    normalizeOwnString(rights, "classification", (value) => value.trim().toUpperCase());
    normalizeOwnString(rights, "evidenceRef");
    listening.rights = rights;
  }

  metadata.listening = listening;
  return metadata;
}

export function normalizeListeningOptionsForImport(optionsValue: unknown): unknown {
  if (!Array.isArray(optionsValue)) return optionsValue;
  return optionsValue.map((rawOption) => {
    const option = copyOwnDataRecord(rawOption);
    if (!option) return rawOption;
    normalizeOwnString(option, "id", (value) => value.trim().toUpperCase());
    normalizeOwnString(option, "text");
    return option;
  });
}

export function normalizeListeningAnswerForImport(
  questionType: string,
  answerValue: unknown,
): unknown {
  const answer = copyOwnDataRecord(answerValue);
  if (!answer) return answerValue;
  if (questionType === "LISTENING_MCQ") {
    normalizeOwnString(answer, "correctOptionId", (value) =>
      value.trim().toUpperCase(),
    );
  }
  if (questionType === "LISTENING_SHORT_ANSWER") {
    const acceptedAnswers = ownDataValue(answer, "acceptedAnswers");
    if (Array.isArray(acceptedAnswers)) {
      answer.acceptedAnswers = acceptedAnswers.map((value) =>
        typeof value === "string" ? value.trim() : value,
      );
    }
  }
  return answer;
}

export type ListeningPresentationDTO =
  | {
      state: "READY";
      src: string;
      mimeType: "audio/mpeg";
      durationMs: number;
      partLabel: string | null;
      attributionText: string | null;
      exerciseGroup?: ListeningExerciseGroup;
      matching?: true;
      gapFill?: true;
      practiceLevel?: ListeningPracticeLevel;
      transcriptPolicy: "AFTER_SUBMISSION" | null;
      transcript: null;
    }
  | {
      state: "UNAVAILABLE";
      messageCode: "LISTENING_MEDIA_UNAVAILABLE";
    };

export function isReadyListeningPresentation(
  value: unknown,
): value is Extract<ListeningPresentationDTO, { state: "READY" }> {
  if (!isRecord(value) || ownDataValue(value, "state") !== "READY") return false;
  const src = ownDataValue(value, "src");
  const durationMs = ownDataValue(value, "durationMs");
  const partLabel = ownDataValue(value, "partLabel");
  const attributionText = ownDataValue(value, "attributionText");
  return (
    validateAssetRef(src) &&
    ownDataValue(value, "mimeType") === "audio/mpeg" &&
    typeof durationMs === "number" &&
    Number.isSafeInteger(durationMs) &&
    durationMs >= 5_000 &&
    durationMs <= 900_000 &&
    (partLabel === null ||
      (typeof partLabel === "string" && partLabel.length >= 1 && partLabel.length <= 80)) &&
    (attributionText === null || (typeof attributionText === "string" && attributionText.length >= 1 && attributionText.length <= 240)) &&
    (ownDataValue(value, "matching") === undefined || ownDataValue(value, "matching") === true) &&
    (ownDataValue(value, "transcriptPolicy") === "AFTER_SUBMISSION" || ownDataValue(value, "transcriptPolicy") === null) &&
    (ownDataValue(value, "gapFill") === undefined || ownDataValue(value, "gapFill") === true) &&
    ownDataValue(value, "transcript") === null
  );
}

function unavailablePresentation(): ListeningPresentationDTO {
  return {
    state: "UNAVAILABLE",
    messageCode: "LISTENING_MEDIA_UNAVAILABLE",
  };
}

export function projectListeningMediaPresentation(
  metadataValue: unknown,
): ListeningPresentationDTO {
  const { descriptor } = validateListeningMetadataDescriptor(metadataValue);
  if (!descriptor) return unavailablePresentation();

  return {
    state: "READY",
    src: descriptor.audio.assetRef,
    mimeType: descriptor.audio.mimeType,
    durationMs: descriptor.audio.durationMs,
    partLabel: descriptor.partLabel,
    attributionText: descriptor.attributionText,
    transcriptPolicy: descriptor.transcript?.availabilityPolicy ?? null,
    transcript: null,
  };
}

export function projectListeningPresentation(
  metadataValue: unknown,
  optionsValue: unknown,
  questionType: string,
): ListeningPresentationDTO | null {
  if (
    questionType !== "LISTENING_MCQ" &&
    questionType !== "LISTENING_SHORT_ANSWER"
  ) {
    return null;
  }

  const presentation = projectListeningMediaPresentation(metadataValue);
  if (!isReadyListeningPresentation(presentation)) return presentation;

  const matching = questionType === "LISTENING_MCQ" && isListeningMatching(metadataValue);
  if (questionType === "LISTENING_MCQ") {
    const presentationOptions = validateListeningMCQAnswerContract(
      optionsValue,
      { correctOptionId: ownString(ownDataValue(optionsValue, "0"), "id") },
      matching,
    );
    if (
      presentationOptions.issues.some((candidate) =>
        candidate.path.startsWith("options"),
      )
    ) {
      return unavailablePresentation();
    }
  }

  const exerciseGroup = readExerciseGroup(metadataValue, questionType);
  const practiceLevel = readListeningPracticeLevel(metadataValue);
  return {
    ...presentation,
    ...(exerciseGroup ? { exerciseGroup } : {}),
    ...(matching ? { matching: true as const } : {}),
    ...(questionType === "LISTENING_SHORT_ANSWER" &&
      ownString(ownDataValue(metadataValue, "listening"), "practiceFormat") === "GAP_FILLING" ? { gapFill: true as const } : {}),
    ...(practiceLevel ? { practiceLevel } : {}),
  };
}
