import { readFile } from "node:fs/promises";
import path from "node:path";
import { pilotActor, pilotAudio, pilotRoute } from "@/lib/diagnostic-v2/http";
import { missing } from "@/lib/diagnostic-v2/input";
import { listeningCandidates } from "@/lib/diagnostic-v2/pilot/listening-candidates";

export function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return pilotRoute(async () => {
    await pilotActor({ reviewer: true });
    const { id } = await params;
    const candidate = listeningCandidates.find(item => item.id === id);
    if (!candidate) throw missing();
    const audio = await readFile(path.join(process.cwd(), "src/lib/diagnostic-v2/pilot/review-audio", `${candidate.id}.mp3`));
    return pilotAudio(audio, "audio/mpeg");
  });
}
