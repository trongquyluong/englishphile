import "server-only";
import { getCurrentUser, isContentAdminUser } from "@/lib/auth/session";
import { getOriginErrorMessage, validateRequestOrigin } from "@/lib/security/request-origin";
import { checkConfiguredRateLimit } from "@/lib/security/rate-limit";
import { diagnosticV2Enabled, pilotLearnerAllowed, reviewerSlot } from "./feature";
import { missing, PilotError } from "./input";

const privateHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export function pilotJson(body: unknown, status = 200) {
  return Response.json(body, { status, headers: privateHeaders });
}

export function pilotAudio(audio: Uint8Array<ArrayBuffer>, mimeType: string) {
  return new Response(audio, { headers: { ...privateHeaders, "Content-Type": mimeType, "Cross-Origin-Resource-Policy": "same-origin" } });
}

export async function pilotRoute(action: () => Promise<Response>) {
  try { return await action(); }
  catch (error) {
    if (error instanceof PilotError) return pilotJson({ error: error.message }, error.status);
    return pilotJson({ error: "Chưa thể hoàn tất yêu cầu. Vui lòng thử lại." }, 503);
  }
}

export async function pilotActor({ reviewer = false, reviewerPlayback = false, mutate = false } = {}) {
  if (!diagnosticV2Enabled()) throw missing();
  const user = await getCurrentUser();
  if (!user) throw missing();
  const slot = isContentAdminUser(user) ? reviewerSlot(user.id) : null;
  if (reviewer ? !slot : !(reviewerPlayback && slot) && !pilotLearnerAllowed(user.id)) throw missing();
  if (mutate && !(await validateRequestOrigin()).valid) throw new PilotError(403, getOriginErrorMessage());
  if (mutate) {
    const limit = await checkConfiguredRateLimit({
      action: "diagnostic-v2", subject: user.id, policy: { limit: 100, windowSeconds: 600 },
    });
    if (limit.status === "infrastructure-error") throw new PilotError(503, "Chưa thể xử lý yêu cầu. Hãy thử lại.");
    if (limit.status !== "allowed") throw new PilotError(429, `Hãy đợi ${limit.retryAfterSeconds} giây rồi thử lại.`);
  }
  return { userId: user.id, slot };
}
