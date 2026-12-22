import { pilotActor, pilotAudio, pilotRoute } from "@/lib/diagnostic-v2/http";
import { jsonBody, playInput } from "@/lib/diagnostic-v2/input";
import { playPilot } from "@/lib/diagnostic-v2/service";

export function POST(request: Request) {
  return pilotRoute(async () => {
    const { userId } = await pilotActor({ mutate: true });
    return pilotAudio(await playPilot(userId, await jsonBody(request, playInput)), "audio/mpeg");
  });
}
