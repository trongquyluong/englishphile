import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { getContestPublishErrors } from "@/lib/admin/contest-mutations";
import { parseExcelContest } from "@/lib/import/excel-contest-parser";

async function createLegacyListeningWorkbook(): Promise<ArrayBuffer> {
  const workbook = new ExcelJS.Workbook();
  const info = workbook.addWorksheet("Contest_Info");
  info.addRow(["field", "value", "required", "notes"]);
  info.addRow(["title", "Legacy Listening spreadsheet", "yes", ""]);
  info.addRow(["visibility", "PUBLIC", "yes", ""]);
  info.addRow(["duration_minutes", "120", "yes", ""]);

  const sections = workbook.addWorksheet("Sections");
  sections.addRow([
    "section_id", "order_index", "section_type", "title", "instructions",
    "question_count", "total_points", "audio_url", "transcript_admin_only",
    "passage_text", "essay_type", "target_word_count", "notes",
  ]);
  sections.addRow([
    "listening-1", 0, "LISTENING", "Listening", "", 1, 1,
    "/legacy/audio.mp3", "LEGACY_TRANSCRIPT_SENTINEL", "", "", "", "",
  ]);

  const questions = workbook.addWorksheet("Questions");
  questions.addRow([
    "section_id", "question_id", "order_index", "question_type", "prompt",
    "option_a", "option_b", "option_c", "option_d", "correct_answer",
    "accepted_answers", "root_word", "points", "explanation", "notes",
  ]);
  questions.addRow([
    "listening-1", "question-1", 0, "LISTENING_MCQ", "What do you hear?",
    "One", "Two", "Three", "", "A", "", "", 1, "", "",
  ]);

  const bytes = Buffer.from(await workbook.xlsx.writeBuffer());
  return bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
}

describe("legacy Listening contest spreadsheet boundary", () => {
  it("keeps audio_url and transcript_admin_only as legacy hints and cannot satisfy publication", async () => {
    const result = await parseExcelContest(await createLegacyListeningWorkbook());

    expect(result.errors).toEqual([]);
    expect(result.data?.sections[0]).toMatchObject({
      audioUrl: "/legacy/audio.mp3",
      transcriptAdminOnly: "LEGACY_TRANSCRIPT_SENTINEL",
    });
    expect(result.data?.sections[0]).not.toHaveProperty("metadata");

    const parsedSection = result.data?.sections[0];
    const parsedQuestion = result.data?.questions[0];
    expect(parsedSection).toBeDefined();
    expect(parsedQuestion).toBeDefined();
    const publicationErrors = getContestPublishErrors({
      id: "contest-a",
      title: result.data?.info.title ?? "",
      startsAt: null,
      endsAt: null,
      durationMinutes: result.data?.info.durationMinutes ?? null,
      sections: [{
        id: "section-a",
        title: parsedSection?.title ?? "",
        skillType: "LISTENING",
        audioUrl: parsedSection?.audioUrl ?? null,
        transcript: parsedSection?.transcriptAdminOnly ?? null,
        metadata: null,
        questions: [{
          id: "question-a",
          type: "LISTENING_MCQ",
          prompt: parsedQuestion?.prompt ?? null,
          optionsJson: [
            { id: "A", text: parsedQuestion?.optionA },
            { id: "B", text: parsedQuestion?.optionB },
            { id: "C", text: parsedQuestion?.optionC },
          ],
          answerJson: { correctOptionId: parsedQuestion?.correctAnswer },
        }],
      }],
    } as never);
    expect(publicationErrors.map((error) => error.message).join(" ")).toContain(
      "Dữ liệu Listening cũ không phải bằng chứng xuất bản",
    );
  });
});
