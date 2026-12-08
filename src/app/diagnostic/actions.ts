"use server";

import { redirect } from "next/navigation";
import {
  createDiagnosticAttempt,
  DiagnosticBankUnavailableError,
  DIAGNOSTIC_UNAVAILABLE_MESSAGE,
  getLatestDiagnosticAttempt,
  scoreDiagnosticAttempt,
} from "@/lib/diagnostic";
import { requireUser } from "@/lib/auth/session";
import { checkConfiguredRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit";
import { parseDiagnosticAnswerEntries } from "@/lib/security/submission-input";
import { diagnosticV2Enabled } from "@/lib/diagnostic-v2/feature";

function diagnosticErrorUrl(message: string) {
  const version = diagnosticV2Enabled() ? "version=1&" : "";
  return `/diagnostic?${version}error=${encodeURIComponent(message)}`;
}

export async function startDiagnosticAction() {
  const user = await requireUser();
  const limit = await checkConfiguredRateLimit(RATE_LIMITS.DIAGNOSTIC_START(user.id));
  if (limit.status !== "allowed") {
    const message = limit.status === "infrastructure-error"
      ? "Không thể bắt đầu diagnostic lúc này. Vui lòng thử lại sau."
      : `Bạn tạo diagnostic quá nhanh. Hãy đợi ${limit.retryAfterSeconds} giây rồi thử lại.`;
    redirect(diagnosticErrorUrl(message));
  }

  // Resume existing IN_PROGRESS attempt if one exists
  const existing = await getLatestDiagnosticAttempt(user.id, "IN_PROGRESS");
  if (existing) redirect(`/diagnostic/start?attempt=${existing.id}`);

  let attempt;
  try {
    attempt = await createDiagnosticAttempt(user.id);
  } catch (error) {
    if (error instanceof DiagnosticBankUnavailableError) {
      redirect(diagnosticErrorUrl(error.message));
    }
    throw error;
  }
  redirect(`/diagnostic/start?attempt=${attempt.id}`);
}

export async function submitDiagnosticAction(formData: FormData) {
  const user = await requireUser();
  const attemptId = String(formData.get("attemptId") ?? "");
  if (!attemptId) redirect("/diagnostic");
  const limit = await checkConfiguredRateLimit(RATE_LIMITS.DIAGNOSTIC_SUBMIT(user.id));
  if (limit.status !== "allowed") {
    const message = limit.status === "infrastructure-error"
      ? "Không thể nộp diagnostic lúc này. Vui lòng thử lại sau."
      : `Bạn nộp diagnostic quá nhanh. Hãy đợi ${limit.retryAfterSeconds} giây rồi thử lại.`;
    redirect(diagnosticErrorUrl(message));
  }

  const answers = parseDiagnosticAnswerEntries(formData.entries());

  try {
    await scoreDiagnosticAttempt(attemptId, user.id, answers);
  } catch {
    redirect(diagnosticErrorUrl(DIAGNOSTIC_UNAVAILABLE_MESSAGE));
  }
  redirect(`/diagnostic/result?attempt=${attemptId}`);
}
