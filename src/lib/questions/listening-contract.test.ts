import { describe, expect, it } from "vitest";
import {
  validateListeningMCQContract,
  validateListeningShortAnswerContract,
  validateListeningMetadata,
  projectListeningPresentation,
  projectListeningMediaPresentation,
  projectListeningTranscriptReview,
} from "./listening-contract";

describe("Listening Contract", () => {
  const validMetadata = {
    listening: {
      version: 1,
      partLabel: "Part 1",
      audio: {
        assetRef: "/media/listening/pilot-001/dialogue-01-v1.mp3",
        availability: "AVAILABLE",
        mimeType: "audio/mpeg",
        byteLength: 2457600,
        durationMs: 92000,
      },
      transcript: {
        text: "Speaker A: Hello.\nSpeaker B: Hi.",
        languageTag: "en",
        availabilityPolicy: "AFTER_SUBMISSION",
      },
      attribution: {
        displayText: "Produced by Englishphile.",
      },
      rights: {
        classification: "OWNED",
        evidenceRef: "rights:listening/pilot-001/dialogue-01/v1",
      },
      unavailableBehavior: "BLOCK_PROBLEM",
    },
  };

  it("supports all ten matching choices through validation and learner presentation", () => {
    const metadata = { listening: { ...validMetadata.listening, practiceFormat: "MATCHING" } };
    const options = [..."ABCDEFGHIJ"].map(id => ({ id, text: `Choice ${id}` }));
    const answer = { correctOptionId: "J" };

    expect(validateListeningMCQContract(options, answer, metadata, "Choose a match.").issues).toEqual([]);
    expect(projectListeningPresentation(metadata, options, "LISTENING_MCQ")).toMatchObject({
      state: "READY",
      matching: true,
    });
    expect(validateListeningMCQContract(options, answer, validMetadata, "Choose a match.").valid).toBe(false);
  });

  describe("Metadata Validation", () => {
    it("accepts a valid metadata descriptor", () => {
      const issues = validateListeningMetadata(validMetadata);
      expect(issues).toHaveLength(0);
    });

    it("requires version 1", () => {
      const invalid = JSON.parse(JSON.stringify(validMetadata));
      invalid.listening.version = 2;
      let issues = validateListeningMetadata(invalid);
      expect(issues.some(i => i.code === "LISTENING_VERSION_UNSUPPORTED")).toBe(true);

      delete invalid.listening.version;
      issues = validateListeningMetadata(invalid);
      expect(issues.some(i => i.code === "LISTENING_VERSION_UNSUPPORTED")).toBe(true);
    });

    it("validates part label", () => {
      const invalid = JSON.parse(JSON.stringify(validMetadata));
      invalid.listening.partLabel = " ";
      let issues = validateListeningMetadata(invalid);
      expect(issues.some(i => i.code === "LISTENING_PART_LABEL_INVALID")).toBe(true);

      invalid.listening.partLabel = "A".repeat(81);
      issues = validateListeningMetadata(invalid);
      expect(issues.some(i => i.code === "LISTENING_PART_LABEL_INVALID")).toBe(true);

      invalid.listening.partLabel = 123;
      issues = validateListeningMetadata(invalid);
      expect(issues.some(i => i.code === "LISTENING_PART_LABEL_INVALID")).toBe(true);
    });

    describe("audio.assetRef bounds", () => {
      it("accepts valid versioned same-origin reference", () => {
        const issues = validateListeningMetadata(validMetadata);
        expect(issues).toHaveLength(0);
      });

      it.each([
        ["", "blank"],
        ["https://example.com/audio.mp3", "absolute HTTPS"],
        ["http://example.com/audio.mp3", "absolute HTTP"],
        ["//example.com/audio.mp3", "protocol-relative"],
        ["ftp://example.com/audio.mp3", "scheme"],
        ["/media/listening/audio.mp3?token=123", "query"],
        ["/media/listening/audio.mp3#hash", "fragment"],
        ["/media/listening/audio\\file.mp3", "backslash"],
        ["/media/listening/../audio.mp3", ".. segment"],
        ["/media/listening/audio.mp3" + String.fromCharCode(0), "control characters"],
        ["/media/listening/" + "A".repeat(240) + ".mp3", "over-bound length"],
      ])("rejects %s (%s)", (assetRef) => {
        const invalid = JSON.parse(JSON.stringify(validMetadata));
        invalid.listening.audio.assetRef = assetRef;
        const issues = validateListeningMetadata(invalid);
        expect(issues.some(i => i.code === "LISTENING_ASSET_REF_INVALID")).toBe(true);
      });
    });

    describe("audio.assetRef adversarial C0/C1 bounds", () => {
      it("rejects every C0 and C1 code point", () => {
        for (let i = 0; i <= 0x1F; i++) {
          const invalid = JSON.parse(JSON.stringify(validMetadata));
          invalid.listening.audio.assetRef = `/media/listening/audio${String.fromCharCode(i)}.mp3`;
          expect(validateListeningMetadata(invalid).some(issue => issue.code === "LISTENING_ASSET_REF_INVALID")).toBe(true);
        }
        for (let i = 0x7F; i <= 0x9F; i++) {
          const invalid = JSON.parse(JSON.stringify(validMetadata));
          invalid.listening.audio.assetRef = `/media/listening/audio${String.fromCharCode(i)}.mp3`;
          expect(validateListeningMetadata(invalid).some(issue => issue.code === "LISTENING_ASSET_REF_INVALID")).toBe(true);
        }
      });
    });

    it("enforces MIME type", () => {
      const invalid = JSON.parse(JSON.stringify(validMetadata));
      invalid.listening.audio.mimeType = "audio/wav";
      const issues = validateListeningMetadata(invalid);
      expect(issues.some(i => i.code === "LISTENING_MIME_UNSUPPORTED")).toBe(true);
    });

    it("enforces byteLength and durationMs limits", () => {
      const invalid = JSON.parse(JSON.stringify(validMetadata));
      invalid.listening.audio.byteLength = 20000000; // > 15MB
      invalid.listening.audio.durationMs = 4000; // < 5000
      let issues = validateListeningMetadata(invalid);
      expect(issues.some(i => i.code === "LISTENING_BYTE_LENGTH_INVALID")).toBe(true);
      expect(issues.some(i => i.code === "LISTENING_DURATION_INVALID")).toBe(true);

      invalid.listening.audio.byteLength = 0;
      invalid.listening.audio.durationMs = 900001;
      issues = validateListeningMetadata(invalid);
      expect(issues.some(i => i.code === "LISTENING_BYTE_LENGTH_INVALID")).toBe(true);
      expect(issues.some(i => i.code === "LISTENING_DURATION_INVALID")).toBe(true);

      invalid.listening.audio.byteLength = "123";
      invalid.listening.audio.durationMs = 123.45;
      issues = validateListeningMetadata(invalid);
      expect(issues.some(i => i.code === "LISTENING_BYTE_LENGTH_INVALID")).toBe(true);
      expect(issues.some(i => i.code === "LISTENING_DURATION_INVALID")).toBe(true);
    });

    it("enforces transcript bounds", () => {
      const invalid = JSON.parse(JSON.stringify(validMetadata));
      invalid.listening.transcript.text = "   "; // blank
      invalid.listening.transcript.languageTag = "e"; // too short
      let issues = validateListeningMetadata(invalid);
      expect(issues.some(i => i.code === "LISTENING_TRANSCRIPT_TEXT_INVALID")).toBe(true);
      expect(issues.some(i => i.code === "LISTENING_TRANSCRIPT_LANGUAGE_INVALID")).toBe(true);

      invalid.listening.transcript.text = "A".repeat(20001); // too long
      invalid.listening.transcript.languageTag = "A".repeat(36); // too long
      issues = validateListeningMetadata(invalid);
      expect(issues.some(i => i.code === "LISTENING_TRANSCRIPT_TEXT_INVALID")).toBe(true);
      expect(issues.some(i => i.code === "LISTENING_TRANSCRIPT_LANGUAGE_INVALID")).toBe(true);

      invalid.listening.transcript.text = "Null \0 char";
      issues = validateListeningMetadata(invalid);
      expect(issues.some(i => i.code === "LISTENING_TRANSCRIPT_TEXT_INVALID")).toBe(true);

      invalid.listening.transcript.availabilityPolicy = "ALWAYS";
      issues = validateListeningMetadata(invalid);
      expect(issues.some(i => i.code === "LISTENING_TRANSCRIPT_POLICY_INVALID")).toBe(true);
    });

    describe("transcript.text adversarial C0/C1 bounds", () => {
      it("rejects C0 and C1 code points except LF, and rejects bare CR", () => {
        for (let i = 0; i <= 0x1F; i++) {
          if (i === 0x0A) continue; // LF is allowed
          const invalid = JSON.parse(JSON.stringify(validMetadata));
          invalid.listening.transcript.text = `Transcript text ${String.fromCharCode(i)}`;
          expect(validateListeningMetadata(invalid).some(issue => issue.code === "LISTENING_TRANSCRIPT_TEXT_INVALID")).toBe(true);
        }
        for (let i = 0x7F; i <= 0x9F; i++) {
          const invalid = JSON.parse(JSON.stringify(validMetadata));
          invalid.listening.transcript.text = `Transcript text ${String.fromCharCode(i)}`;
          expect(validateListeningMetadata(invalid).some(issue => issue.code === "LISTENING_TRANSCRIPT_TEXT_INVALID")).toBe(true);
        }
      });

      it("accepts LF and normal Unicode", () => {
        const valid = JSON.parse(JSON.stringify(validMetadata));
        valid.listening.transcript.text = "Hello\n世界\nParagraph 2.";
        expect(validateListeningMetadata(valid).some(issue => issue.code === "LISTENING_TRANSCRIPT_TEXT_INVALID")).toBe(false);
      });
    });

    it("enforces attribution bounds", () => {
      const invalid = JSON.parse(JSON.stringify(validMetadata));
      invalid.listening.attribution.displayText = "   ";
      let issues = validateListeningMetadata(invalid);
      expect(issues.some(i => i.code === "LISTENING_ATTRIBUTION_INVALID")).toBe(true);

      invalid.listening.attribution.displayText = "A".repeat(241);
      issues = validateListeningMetadata(invalid);
      expect(issues.some(i => i.code === "LISTENING_ATTRIBUTION_INVALID")).toBe(true);

      invalid.listening.attribution.displayText = "Text with <html/>";
      issues = validateListeningMetadata(invalid);
      expect(issues.some(i => i.code === "LISTENING_ATTRIBUTION_INVALID")).toBe(true);
    });

    it("enforces rights bounds", () => {
      const invalid = JSON.parse(JSON.stringify(validMetadata));
      invalid.listening.rights.classification = "";
      let issues = validateListeningMetadata(invalid);
      expect(issues.some(i => i.code === "LISTENING_RIGHTS_CLASSIFICATION_REQUIRED")).toBe(true);

      invalid.listening.rights.evidenceRef = "   ";
      issues = validateListeningMetadata(invalid);
      expect(issues.some(i => i.code === "LISTENING_RIGHTS_EVIDENCE_INVALID")).toBe(true);

      invalid.listening.rights.evidenceRef = "A".repeat(201);
      issues = validateListeningMetadata(invalid);
      expect(issues.some(i => i.code === "LISTENING_RIGHTS_EVIDENCE_INVALID")).toBe(true);

      invalid.listening.rights.evidenceRef = "rights:123?q=1";
      issues = validateListeningMetadata(invalid);
      expect(issues.some(i => i.code === "LISTENING_RIGHTS_EVIDENCE_INVALID")).toBe(true);
    });

    it("enforces unavailableBehavior", () => {
      const invalid = JSON.parse(JSON.stringify(validMetadata));
      invalid.listening.unavailableBehavior = "IGNORE";
      const issues = validateListeningMetadata(invalid);
      expect(issues.some(i => i.code === "LISTENING_UNAVAILABLE_BEHAVIOR_INVALID")).toBe(true);
    });

    it("handles null/scalar/array/malformed objects safely without unsafe stringification", () => {
      expect(validateListeningMetadata(null).some(i => i.code === "LISTENING_DESCRIPTOR_REQUIRED")).toBe(true);
      expect(validateListeningMetadata("string").some(i => i.code === "LISTENING_DESCRIPTOR_REQUIRED")).toBe(true);
      expect(validateListeningMetadata(123).some(i => i.code === "LISTENING_DESCRIPTOR_REQUIRED")).toBe(true);
      expect(validateListeningMetadata([]).some(i => i.code === "LISTENING_DESCRIPTOR_REQUIRED")).toBe(true);

      const invalidAudio = JSON.parse(JSON.stringify(validMetadata));
      invalidAudio.listening.audio = "string";
      expect(validateListeningMetadata(invalidAudio).some(i => i.code === "LISTENING_AUDIO_REQUIRED")).toBe(true);

      const invalidTranscript = JSON.parse(JSON.stringify(validMetadata));
      invalidTranscript.listening.transcript = false;
      expect(validateListeningMetadata(invalidTranscript).some(i => i.code === "LISTENING_TRANSCRIPT_INVALID")).toBe(true);
    });

    it.each([undefined, null])("accepts optional transcripts for existing sources (%s)", (transcript) => {
      const metadata = { listening: { ...validMetadata.listening, transcript } };
      expect(validateListeningMetadata(metadata)).toEqual([]);
      expect(projectListeningMediaPresentation(metadata)).toMatchObject({ state: "READY", transcriptPolicy: null });
      expect(projectListeningTranscriptReview(metadata)).toBeNull();
    });

    it.each(["Đề HSG lớp 9 tỉnh mẫu", "Đề thi Chuyên Anh tỉnh mẫu", "Englishphile Mock Test (05/2024) – Part 1"])(
      "permits missing third-party evidence for documented internal sources (%s)", (internalExamSourceNote) => {
        const metadata = { listening: { ...validMetadata.listening, internalExamSourceNote, rights: null, attribution: null, transcript: null } };
        expect(validateListeningMetadata(metadata)).toEqual([]);
        const presentation = projectListeningMediaPresentation(metadata);
        expect(presentation).toMatchObject({ state: "READY", attributionText: null, transcriptPolicy: null });
        expect(JSON.stringify(presentation)).not.toContain(internalExamSourceNote);
        expect(validateListeningMetadata({ listening: { ...metadata.listening, audio: null } }).map(({ code }) => code)).toContain("LISTENING_AUDIO_REQUIRED");
      },
    );

    it("keeps question and answer validation for internal exam sources", () => {
      const metadata = { listening: { ...validMetadata.listening, internalExamSourceNote: "Đề HSG lớp 9 tỉnh mẫu", rights: null, attribution: null } };
      expect(validateListeningMCQContract(null, { correctOptionId: "A" }, metadata, "Choose.").valid).toBe(false);
      expect(validateListeningShortAnswerContract({ acceptedAnswers: [] }, metadata, "Answer.").valid).toBe(false);
    });

    it("keeps the evidence gate for unrelated sources", () => {
      const metadata = { listening: { ...validMetadata.listening, internalExamSourceNote: "Bài tải từ nguồn bên ngoài", rights: null, attribution: null } };
      expect(validateListeningMetadata(metadata).map(({ code }) => code)).toEqual(expect.arrayContaining([
        "LISTENING_INTERNAL_EXAM_SOURCE_INVALID", "LISTENING_RIGHTS_CLASSIFICATION_REQUIRED", "LISTENING_ATTRIBUTION_REQUIRED",
      ]));
    });

    it("preserves caller immutability and is deterministic", () => {
      const input = JSON.parse(JSON.stringify(validMetadata));
      Object.freeze(input);
      Object.freeze(input.listening);
      Object.freeze(input.listening.audio);

      const issues1 = validateListeningMetadata(input);
      const issues2 = validateListeningMetadata(input);

      expect(issues1).toHaveLength(0);
      expect(issues2).toHaveLength(0);
      expect(JSON.stringify(input)).toEqual(JSON.stringify(validMetadata));
    });

    it("rejects inherited/accessor values without invoking getters", () => {
      let getterCalls = 0;
      const audio = Object.create({
        assetRef: "/media/listening/pilot-001/inherited-v1.mp3",
      }) as Record<string, unknown>;
      Object.defineProperty(audio, "mimeType", {
        enumerable: true,
        get() {
          getterCalls += 1;
          return "audio/mpeg";
        },
      });
      audio.availability = "AVAILABLE";
      audio.byteLength = 2_457_600;
      audio.durationMs = 92_000;
      const invalid = structuredClone(validMetadata);
      invalid.listening.audio = audio as typeof invalid.listening.audio;

      const issues = validateListeningMetadata(invalid);

      expect(getterCalls).toBe(0);
      expect(issues.map((candidate) => candidate.code)).toEqual(
        expect.arrayContaining([
          "LISTENING_ASSET_REF_INVALID",
          "LISTENING_MIME_UNSUPPORTED",
        ]),
      );
    });

    it.each(["UNAVAILABLE", "ARCHIVED", "", null])(
      "blocks persisted media availability %s",
      (availability) => {
        const invalid = structuredClone(validMetadata) as {
          listening: { audio: { availability: unknown } };
        };
        invalid.listening.audio.availability = availability;
        expect(validateListeningMetadata(invalid)).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              code: "LISTENING_MEDIA_AVAILABILITY_INVALID",
              importLevel: "warning",
            }),
          ]),
        );
      },
    );
  });

  describe("LISTENING_MCQ", () => {
    const validOptions = [
      { id: "A", text: "Option A" },
      { id: "B", text: "Option B" },
      { id: "C", text: "Option C" },
    ];

    it("accepts valid MCQ contract (3 options)", () => {
      const answer = { correctOptionId: "B" };
      const result = validateListeningMCQContract(validOptions, answer, validMetadata, "Prompt?");
      expect(result.valid).toBe(true);
      expect(result.issues).toHaveLength(0);
    });

    it("accepts valid MCQ contract (4 options)", () => {
      const opts = [...validOptions, { id: "D", text: "Option D" }];
      const answer = { correctOptionId: "D" };
      const result = validateListeningMCQContract(opts, answer, validMetadata, "Prompt?");
      expect(result.valid).toBe(true);
      expect(result.issues).toHaveLength(0);
    });

    it("fails when prompt is empty", () => {
      const result = validateListeningMCQContract(validOptions, { correctOptionId: "B" }, validMetadata, "   ");
      expect(result.valid).toBe(false);
      expect(result.issues.some(i => i.code === "LISTENING_PROMPT_REQUIRED" && i.importLevel === "error")).toBe(true);
    });

    it("rejects too few/too many options", () => {
      let result = validateListeningMCQContract(validOptions.slice(0, 2), { correctOptionId: "B" }, validMetadata, "Prompt?");
      expect(result.valid).toBe(false);
      expect(result.issues.some(i => i.code === "LISTENING_MCQ_OPTION_COUNT_INVALID")).toBe(true);

      result = validateListeningMCQContract([...validOptions, { id: "D", text: "D" }, { id: "E", text: "E" }], { correctOptionId: "B" }, validMetadata, "Prompt?");
      expect(result.valid).toBe(false);
      expect(result.issues.some(i => i.code === "LISTENING_MCQ_OPTION_COUNT_INVALID")).toBe(true);
    });

    it("rejects missing/blank/malformed IDs", () => {
      const opts = [{ id: "A", text: "A" }, { id: " ", text: "B" }, { id: "Z", text: "C" }];
      const result = validateListeningMCQContract(opts, { correctOptionId: "A" }, validMetadata, "Prompt?");
      expect(result.valid).toBe(false);
      expect(result.issues.some(i => i.code === "LISTENING_MCQ_OPTION_ID_INVALID")).toBe(true);
    });

    it("handles canonical ID normalization and duplicate IDs", () => {
      const opts = [{ id: "a ", text: "A" }, { id: " A", text: "B" }, { id: "b", text: "C" }];
      const result = validateListeningMCQContract(opts, { correctOptionId: "B" }, validMetadata, "Prompt?");
      expect(result.valid).toBe(false);
      expect(result.issues.some(i => i.code === "LISTENING_MCQ_OPTION_ID_DUPLICATE")).toBe(true);
    });

    it("rejects missing/blank/malformed text", () => {
      const opts = [{ id: "A", text: " " }, { id: "B", text: "" }, { id: "C", text: "C" }];
      const result = validateListeningMCQContract(opts, { correctOptionId: "C" }, validMetadata, "Prompt?");
      expect(result.valid).toBe(false);
      expect(result.issues.some(i => i.code === "LISTENING_MCQ_OPTION_TEXT_INVALID")).toBe(true);
    });

    it("rejects missing/non-string/non-member answer", () => {
      let result = validateListeningMCQContract(validOptions, { correctOptionId: "" }, validMetadata, "Prompt?");
      expect(result.valid).toBe(false);
      expect(result.issues.some(i => i.code === "LISTENING_MCQ_CORRECT_OPTION_REQUIRED")).toBe(true);

      result = validateListeningMCQContract(validOptions, { correctOptionId: "D" }, validMetadata, "Prompt?");
      expect(result.valid).toBe(false);
      expect(result.issues.some(i => i.code === "LISTENING_MCQ_CORRECT_OPTION_NOT_IN_OPTIONS")).toBe(true);

      result = validateListeningMCQContract(validOptions, null, validMetadata, "Prompt?");
      expect(result.valid).toBe(false);
      expect(result.issues.some(i => i.code === "LISTENING_MCQ_CORRECT_OPTION_REQUIRED")).toBe(true);
    });

    it("never becomes answer authority from transcript/metadata", () => {
      const result = validateListeningMCQContract(validOptions, { correctOptionId: "B" }, validMetadata, "Prompt?");
      expect(result.valid).toBe(true);
    });
  });

  describe("LISTENING_SHORT_ANSWER", () => {
    it("accepts valid short answer contract", () => {
      const answer = { acceptedAnswers: ["answer 1", "answer 2"] };
      const result = validateListeningShortAnswerContract(answer, validMetadata, "Prompt?");
      expect(result.valid).toBe(true);
      expect(result.issues).toHaveLength(0);
    });

    it("rejects missing/blank/malformed variants", () => {
      let result = validateListeningShortAnswerContract({ acceptedAnswers: [] }, validMetadata, "Prompt?");
      expect(result.valid).toBe(false);
      expect(result.issues.some(i => i.code === "LISTENING_SHORT_ACCEPTED_REQUIRED")).toBe(true);

      result = validateListeningShortAnswerContract({ acceptedAnswers: ["  "] }, validMetadata, "Prompt?");
      expect(result.valid).toBe(false);
      expect(result.issues.some(i => i.code === "LISTENING_SHORT_ACCEPTED_INVALID")).toBe(true);

      result = validateListeningShortAnswerContract({ acceptedAnswers: ["valid", ""] }, validMetadata, "Prompt?");
      expect(result.valid).toBe(false);
      expect(result.issues.some(i => i.code === "LISTENING_SHORT_ACCEPTED_INVALID")).toBe(true);
    });

    it("rejects out-of-bound variants (too many or too long)", () => {
      const answerTooMany = { acceptedAnswers: ["1", "2", "3", "4", "5", "6", "7", "8", "9"] };
      let result = validateListeningShortAnswerContract(answerTooMany, validMetadata, "Prompt?");
      expect(result.valid).toBe(false);
      expect(result.issues.some(i => i.code === "LISTENING_SHORT_ACCEPTED_TOO_MANY")).toBe(true);

      const answerTooLong = { acceptedAnswers: ["A".repeat(121)] };
      result = validateListeningShortAnswerContract(answerTooLong, validMetadata, "Prompt?");
      expect(result.valid).toBe(false);
      expect(result.issues.some(i => i.code === "LISTENING_SHORT_ACCEPTED_TOO_LONG")).toBe(true);
    });

    it("fails on duplicate acceptedAnswers and normalizes spaces", () => {
      const answer = { acceptedAnswers: ["same", " same "] };
      const result = validateListeningShortAnswerContract(answer, validMetadata, "Prompt?");
      expect(result.valid).toBe(false);
      expect(result.issues.some(i => i.code === "LISTENING_SHORT_ACCEPTED_DUPLICATE")).toBe(true);
    });

    it("answer defects use fatal severity and do not become repairable", () => {
      const answer = { acceptedAnswers: [] };
      const result = validateListeningShortAnswerContract(answer, validMetadata, "Prompt?");
      expect(result.valid).toBe(false);
      expect(result.issues.some(i => i.code === "LISTENING_SHORT_ACCEPTED_REQUIRED" && i.importLevel === "error")).toBe(true);
    });
  });

  describe("projectListeningPresentation", () => {
    it("projects valid MCQ presentation as a bounded ready delivery", () => {
      const opts = [{ id: "A", text: "A" }, { id: "B", text: "B" }, { id: "C", text: "C" }];
      const result = projectListeningPresentation(validMetadata, opts, "LISTENING_MCQ");
      if (result?.state === "READY") {
        expect(result.src).toBe("/media/listening/pilot-001/dialogue-01-v1.mp3");
        expect(result.mimeType).toBe("audio/mpeg");
        expect(result.durationMs).toBe(92000);
        expect(result.partLabel).toBe("Part 1");
        expect(result.attributionText).toBe("Produced by Englishphile.");
        expect(result.transcriptPolicy).toBe("AFTER_SUBMISSION");
        expect(result.transcript).toBeNull();
        expect(result).not.toHaveProperty("assetRef");
        expect(result).not.toHaveProperty("rights");
        expect(result).not.toHaveProperty("byteLength");
      } else {
        expect.fail("Expected READY presentation");
      }
    });

    it("returns a fixed unavailable state when metadata is malformed or missing", () => {
      const opts = [{ id: "A", text: "A" }, { id: "B", text: "B" }, { id: "C", text: "C" }];
      expect(projectListeningPresentation(null, opts, "LISTENING_MCQ")).toEqual({
        state: "UNAVAILABLE",
        messageCode: "LISTENING_MEDIA_UNAVAILABLE",
      });

      const invalid = JSON.parse(JSON.stringify(validMetadata));
      invalid.listening.audio.durationMs = 1; // invalid duration
      expect(projectListeningPresentation(invalid, opts, "LISTENING_MCQ")).toEqual({
        state: "UNAVAILABLE",
        messageCode: "LISTENING_MEDIA_UNAVAILABLE",
      });
    });

    it("returns a fixed unavailable state for malformed MCQ options", () => {
      const opts = [{ id: "A", text: "A" }, { id: "B", text: "B" }]; // too few
      expect(projectListeningPresentation(validMetadata, opts, "LISTENING_MCQ")).toEqual({
        state: "UNAVAILABLE",
        messageCode: "LISTENING_MEDIA_UNAVAILABLE",
      });

      const optsInvalidId = [{ id: "A", text: "A" }, { id: "B", text: "B" }, { id: "Z", text: "C" }];
      expect(projectListeningPresentation(validMetadata, optsInvalidId, "LISTENING_MCQ")).toEqual({
        state: "UNAVAILABLE",
        messageCode: "LISTENING_MEDIA_UNAVAILABLE",
      });
    });

    it("projects valid short-answer delivery without transcript disclosure", () => {
      const result = projectListeningPresentation(validMetadata, null, "LISTENING_SHORT_ANSWER");
      if (result?.state === "READY") {
        expect(result.src).toBe("/media/listening/pilot-001/dialogue-01-v1.mp3");
        expect(result.transcript).toBeNull();
      } else {
        expect.fail("Expected READY presentation");
      }
    });

    it("returns null for non-listening types", () => {
      const result = projectListeningPresentation(validMetadata, null, "MCQ");
      expect(result).toBeNull();
    });
  });

  describe("projectListeningTranscriptReview", () => {
    it("projects only the bounded post-submission transcript fields", () => {
      const result = projectListeningTranscriptReview(validMetadata);

      expect(result).toEqual({
        partLabel: "Part 1",
        languageTag: "en",
        transcript: "Speaker A: Hello.\nSpeaker B: Hi.",
      });
      expect(JSON.stringify(result)).not.toMatch(
        /assetRef|evidenceRef|rights|byteLength|durationMs|attribution|answer/i,
      );
    });

    it("returns null for an unavailable descriptor without invoking accessors", () => {
      let getterCalls = 0;
      const listening = Object.create(validMetadata.listening) as Record<string, unknown>;
      Object.defineProperty(listening, "audio", {
        enumerable: true,
        get() {
          getterCalls += 1;
          throw new Error("must not run");
        },
      });

      expect(projectListeningTranscriptReview({ listening })).toBeNull();
      expect(projectListeningTranscriptReview(null)).toBeNull();
      expect(getterCalls).toBe(0);
    });
  });

  describe("projectListeningMediaPresentation", () => {
    it("projects a canonical standalone descriptor without question data or transcript disclosure", () => {
      const result = projectListeningMediaPresentation(validMetadata);

      expect(result).toEqual({
        state: "READY",
        src: "/media/listening/pilot-001/dialogue-01-v1.mp3",
        mimeType: "audio/mpeg",
        durationMs: 92_000,
        partLabel: "Part 1",
        attributionText: "Produced by Englishphile.",
        transcriptPolicy: "AFTER_SUBMISSION",
        transcript: null,
      });
      expect(JSON.stringify(result)).not.toMatch(
        /Speaker A|correctOptionId|acceptedAnswers|evidenceRef|rights|byteLength/i,
      );
    });

    it("fails closed for malformed, legacy-only, or accessor-backed metadata", () => {
      const malformed = structuredClone(validMetadata);
      malformed.listening.audio.availability = "ARCHIVED";
      let getterCalls = 0;
      const accessorMetadata = Object.defineProperty({}, "listening", {
        enumerable: true,
        get() {
          getterCalls += 1;
          throw new Error("must not run");
        },
      });

      for (const metadata of [
        malformed,
        { audioUrl: "/media/listening/legacy-v1.mp3", transcript: "LEGACY_TRANSCRIPT" },
        accessorMetadata,
        null,
      ]) {
        expect(projectListeningMediaPresentation(metadata)).toEqual({
          state: "UNAVAILABLE",
          messageCode: "LISTENING_MEDIA_UNAVAILABLE",
        });
      }
      expect(getterCalls).toBe(0);
    });
  });
});
