import { pilotActor, pilotAudio, pilotJson, pilotRoute } from "@/lib/diagnostic-v2/http";
import { boundedBody, invalid, maxRecordingBytes, missing, recognizedRecording, resourceId, uploadInput } from "@/lib/diagnostic-v2/input";
import { getRecording, saveRecording } from "@/lib/diagnostic-v2/service";

type Params = { params: Promise<{ id: string; taskId: string }> };

async function keys({ params }: Params) {
  const { id, taskId } = await params;
  if (!resourceId.safeParse(id).success || !resourceId.safeParse(taskId).success) throw missing();
  return { id, taskId };
}

export function GET(_request: Request, context: Params) {
  return pilotRoute(async () => {
    const { userId, slot } = await pilotActor({ reviewerPlayback: true });
    const { id, taskId } = await keys(context);
    const record = await getRecording(userId, slot, id, taskId);
    if (!record) throw missing();
    return pilotAudio(record.audio, record.mimeType);
  });
}

export function PUT(request: Request, context: Params) {
  return pilotRoute(async () => {
    const { userId } = await pilotActor({ mutate: true });
    const { id, taskId } = await keys(context);
    const parsed = uploadInput.safeParse({
      revision: request.headers.get("x-pilot-revision") ?? undefined,
      uploadId: request.headers.get("x-pilot-upload-id"),
    });
    if (!parsed.success) throw invalid();
    const audio = await boundedBody(request, maxRecordingBytes);
    const mimeType = recognizedRecording(audio, request.headers.get("content-type") ?? "");
    if (!mimeType) throw invalid("Bản ghi chưa hợp lệ. Hãy thử thu lại và nghe thử trước khi lưu.");
    return pilotJson(await saveRecording(userId, id, taskId, { ...parsed.data, audio, mimeType }));
  });
}
