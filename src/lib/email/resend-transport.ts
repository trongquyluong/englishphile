import "server-only";

import type { EmailMessage, EmailSendResult, EmailTransport } from "@/lib/email/types";

const RESEND_API_ENDPOINT = "https://api.resend.com/emails";
const RESEND_TIMEOUT_MS = 8_000;

export type ResendConfig = {
  apiKey: string;
  from: string;
  replyTo?: string;
};

export function readResendConfig(environment: NodeJS.ProcessEnv = process.env): ResendConfig | null {
  const apiKey = environment.RESEND_API_KEY?.trim() ?? "";
  const from = environment.AUTH_EMAIL_FROM?.trim() ?? "";
  const replyTo = environment.AUTH_EMAIL_REPLY_TO?.trim() || undefined;

  if (!apiKey || !from) {
    return null;
  }

  return { apiKey, from, replyTo };
}

/**
 * Server-side Resend REST transport.
 *
 * Click and open tracking MUST remain disabled on the verified sending domain
 * in the Resend dashboard so auth links are never rewritten through tracking
 * redirects and no tracking pixels are injected.
 */
export function createResendTransport(
  options: {
    config?: ResendConfig | null;
    fetchImpl?: typeof fetch;
  } = {},
): EmailTransport {
  const fetchImpl = options.fetchImpl ?? fetch;
  const resolveConfig = () => (options.config !== undefined ? options.config : readResendConfig());

  return {
    name: "resend",
    isConfigured() {
      return resolveConfig() !== null;
    },
    async send(message: EmailMessage): Promise<EmailSendResult> {
      const config = resolveConfig();
      if (!config) {
        return { ok: false, code: "CONFIG_MISSING", retryable: false };
      }

      const headers: Record<string, string> = {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      };
      if (message.idempotencyKey) {
        headers["Idempotency-Key"] = message.idempotencyKey;
      }

      const payload: Record<string, unknown> = {
        from: config.from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
        headers: {
          "Auto-Submitted": "auto-generated",
          ...(message.idempotencyKey ? { "X-Entity-Ref-ID": message.idempotencyKey } : {}),
        },
        tags: [{ name: "category", value: message.kind }],
      };
      if (config.replyTo) {
        payload.reply_to = config.replyTo;
      }

      try {
        const response = await fetchImpl(RESEND_API_ENDPOINT, {
          method: "POST",
          headers,
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
        });

        if (response.ok) {
          let messageId = "resend-accepted";
          try {
            const data = (await response.json()) as { id?: unknown };
            if (typeof data.id === "string" && data.id.trim()) {
              messageId = data.id.trim();
            }
          } catch {
            // Keep generic id when response body is unreadable.
          }
          return { ok: true, messageId };
        }

        if (response.status === 429) {
          let code: "QUOTA_EXCEEDED" | "RATE_LIMITED" = "RATE_LIMITED";
          try {
            const body = (await response.json()) as { name?: unknown; message?: unknown };
            const hint = `${String(body.name ?? "")} ${String(body.message ?? "")}`.toLowerCase();
            if (hint.includes("quota") || hint.includes("daily")) {
              code = "QUOTA_EXCEEDED";
            }
          } catch {
            // Classify generic 429 as RATE_LIMITED.
          }
          return { ok: false, code, retryable: true };
        }

        if (response.status === 401 || response.status === 403 || response.status === 422) {
          return { ok: false, code: "CONFIG_MISSING", retryable: false };
        }

        return { ok: false, code: "PROVIDER_ERROR", retryable: response.status >= 500 };
      } catch (error) {
        if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
          return { ok: false, code: "TIMEOUT", retryable: true };
        }
        return { ok: false, code: "PROVIDER_ERROR", retryable: true };
      }
    },
  };
}
