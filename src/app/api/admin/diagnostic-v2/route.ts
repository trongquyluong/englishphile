import { pilotActor, pilotJson, pilotRoute } from "@/lib/diagnostic-v2/http";
import { jsonBody, missing, reviewInput } from "@/lib/diagnostic-v2/input";
import { submitReview } from "@/lib/diagnostic-v2/service";

export function POST(request: Request) {
  return pilotRoute(async () => {
    const { userId, slot } = await pilotActor({ reviewer: true, mutate: true });
    if (!slot) throw missing();
    return pilotJson(await submitReview(userId, slot, await jsonBody(request, reviewInput)));
  });
}
