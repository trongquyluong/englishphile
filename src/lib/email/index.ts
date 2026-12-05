import "server-only";

import { createFileMailboxTransport } from "@/lib/email/fake-mailbox";
import { createResendTransport } from "@/lib/email/resend-transport";
import type { EmailMessage, EmailSendResult, EmailTransport } from "@/lib/email/types";

let testTransportOverride: EmailTransport | null = null;
const defaultResendTransport = createResendTransport();

export function setEmailTransportForTests(transport: EmailTransport | null): void {
  testTransportOverride = transport;
}

export function getEmailTransport(): EmailTransport {
  if (testTransportOverride) {
    return testTransportOverride;
  }

  const isVercelDeployment = process.env.VERCEL === "1" || process.env.VERCEL_ENV === "production";
  if (
    !isVercelDeployment &&
    process.env.AUTH_EMAIL_TRANSPORT === "fake-file" &&
    process.env.AUTH_EMAIL_FAKE_MAILBOX_PATH?.trim()
  ) {
    return createFileMailboxTransport(process.env.AUTH_EMAIL_FAKE_MAILBOX_PATH.trim());
  }

  return defaultResendTransport;
}

export function isEmailDeliveryConfigured(): boolean {
  return getEmailTransport().isConfigured();
}

export function sendAuthEmail(message: EmailMessage): Promise<EmailSendResult> {
  return getEmailTransport().send(message);
}
