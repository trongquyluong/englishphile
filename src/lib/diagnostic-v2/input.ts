import { z } from "zod";
import { bands, levels, skills } from "./types";

const uuid = z.uuid();
export const resourceId = z.string().regex(/^[a-z0-9-]{1,64}$/);
const revision = z.number().int().nonnegative();
const answers = z.record(resourceId, z.string().max(8000)).refine(values => Object.keys(values).length <= 24);
export const learnerInput = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("start"), skill: z.enum(skills), band: z.enum(bands).optional() }),
  z.object({ operation: z.enum(["save", "submit"]), id: resourceId, revision, mutationId: uuid, answers }),
  z.object({ operation: z.enum(["skip", "resume", "delete-recordings"]), id: resourceId, revision, mutationId: uuid }),
]);
export const reviewInput = z.object({
  id: resourceId, round: revision, mutationId: uuid, audioIssue: z.boolean().default(false),
  insufficientEvidence: z.boolean().default(false),
  ratings: z.record(resourceId, z.record(resourceId, z.enum(levels))).optional(),
  rationale: z.string().trim().min(12).max(1000),
}).refine(input => !(input.audioIssue && input.insufficientEvidence));
export const playInput = z.object({ id: resourceId, sourceId: resourceId, playId: uuid });
export const uploadInput = z.object({ revision: z.coerce.number().int().nonnegative(), uploadId: uuid });

export type LearnerInput = z.infer<typeof learnerInput>;
export type ReviewInput = z.infer<typeof reviewInput>;
export type PlayInput = z.infer<typeof playInput>;
export const maxRecordingBytes = 2 * 1024 * 1024;

export class PilotError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export const missing = () => new PilotError(404, "Không tìm thấy nội dung.");
export const invalid = (message = "Yêu cầu chưa hợp lệ.") => new PilotError(400, message);
export const conflict = () => new PilotError(409, "Bài đã thay đổi. Hãy tải lại để tiếp tục.");

export async function boundedBody(request: Request, limit: number) {
  const size = request.headers.get("content-length");
  if (size && (!/^\d+$/.test(size) || Number(size) > limit)) throw new PilotError(413, "Dữ liệu vượt giới hạn tải lên.");
  if (!request.body) throw invalid();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > limit) {
        await reader.cancel();
        throw new PilotError(413, "Dữ liệu vượt giới hạn tải lên.");
      }
      chunks.push(value);
    }
    return Buffer.concat(chunks, length);
  } finally {
    reader.releaseLock();
  }
}

export async function jsonBody<T>(request: Request, schema: z.ZodType<T>) {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") throw invalid();
  const body = await boundedBody(request, 128 * 1024);
  let data: unknown;
  try { data = JSON.parse(body.toString("utf8")); } catch { throw invalid(); }
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw invalid();
  return parsed.data;
}

export function recognizedRecording(bytes: Uint8Array, declared: string) {
  if (bytes.length < 512) return null;
  const mime = declared.split(";")[0].trim().toLowerCase();
  if (mime === "audio/webm" && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return mime;
  if (mime === "audio/mp4" && Buffer.from(bytes.subarray(4, 8)).toString("ascii") === "ftyp") return mime;
  if (mime === "audio/ogg" && Buffer.from(bytes.subarray(0, 4)).toString("ascii") === "OggS") return mime;
  return null;
}
