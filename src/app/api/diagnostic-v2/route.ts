import { pilotActor, pilotJson, pilotRoute } from "@/lib/diagnostic-v2/http";
import { jsonBody, learnerInput } from "@/lib/diagnostic-v2/input";
import { updatePilot } from "@/lib/diagnostic-v2/service";

export function POST(request: Request) {
  return pilotRoute(async () => {
    const { userId } = await pilotActor({ mutate: true });
    return pilotJson(await updatePilot(userId, await jsonBody(request, learnerInput)));
  });
}
