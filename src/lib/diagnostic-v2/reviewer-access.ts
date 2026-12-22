import "server-only";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/session";
import { diagnosticV2Enabled, reviewerSlot } from "./feature";

export async function requirePilotReviewer() {
  if (!diagnosticV2Enabled()) notFound();
  const user = await requireAdmin();
  const slot = reviewerSlot(user.id);
  if (!slot) notFound();
  return { userId: user.id, slot };
}
