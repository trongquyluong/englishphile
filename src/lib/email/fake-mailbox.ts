import { randomUUID } from "node:crypto";
import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";
import type { EmailErrorCode, EmailMessage, EmailSendResult, EmailTransport } from "@/lib/email/types";

export type CapturedEmail = EmailMessage & {
  messageId: string;
  sentAt: string;
};

/**
 * In-memory fake mailbox for deterministic unit & integration tests.
 */
export class InMemoryMailboxTransport implements EmailTransport {
  readonly name = "in-memory-mailbox";
  readonly messages: CapturedEmail[] = [];
  private nextFailure: { code: EmailErrorCode; retryable: boolean } | null = null;
  private configured = true;
  private seenIdempotencyKeys = new Map<string, string>();

  setConfigured(value: boolean): void {
    this.configured = value;
  }

  failNext(code: EmailErrorCode = "PROVIDER_ERROR", retryable = true): void {
    this.nextFailure = { code, retryable };
  }

  clear(): void {
    this.messages.length = 0;
    this.nextFailure = null;
    this.seenIdempotencyKeys.clear();
  }

  isConfigured(): boolean {
    return this.configured;
  }

  async send(message: EmailMessage): Promise<EmailSendResult> {
    if (!this.configured) {
      return { ok: false, code: "CONFIG_MISSING", retryable: false };
    }

    if (this.nextFailure) {
      const failure = this.nextFailure;
      this.nextFailure = null;
      return { ok: false, code: failure.code, retryable: failure.retryable };
    }

    if (message.idempotencyKey) {
      const existingId = this.seenIdempotencyKeys.get(message.idempotencyKey);
      if (existingId) {
        return { ok: true, messageId: existingId };
      }
    }

    const messageId = `fake-${randomUUID()}`;
    if (message.idempotencyKey) {
      this.seenIdempotencyKeys.set(message.idempotencyKey, messageId);
    }

    this.messages.push({
      ...message,
      messageId,
      sentAt: new Date().toISOString(),
    });

    return { ok: true, messageId };
  }
}

/**
 * Local-only NDJSON file mailbox for isolated browser E2E verification.
 * Strictly rejected on Vercel deployments.
 */
export function createFileMailboxTransport(filePath: string): EmailTransport {
  return {
    name: "file-mailbox",
    isConfigured() {
      return Boolean(filePath.trim()) && process.env.VERCEL !== "1" && process.env.VERCEL_ENV !== "production";
    },
    async send(message: EmailMessage): Promise<EmailSendResult> {
      if (!this.isConfigured()) {
        return { ok: false, code: "CONFIG_MISSING", retryable: false };
      }
      try {
        await mkdir(path.dirname(filePath), { recursive: true });
        const messageId = `file-${randomUUID()}`;
        const record: CapturedEmail = {
          ...message,
          messageId,
          sentAt: new Date().toISOString(),
        };
        await appendFile(filePath, `${JSON.stringify(record)}\n`, "utf8");
        return { ok: true, messageId };
      } catch {
        return { ok: false, code: "PROVIDER_ERROR", retryable: true };
      }
    },
  };
}
