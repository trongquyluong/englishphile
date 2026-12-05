export type EmailTemplateKind =
  | "signup-verify"
  | "existing-account-verify"
  | "password-reset"
  | "password-changed-notice";

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
  idempotencyKey?: string;
  kind: EmailTemplateKind;
};

export type EmailErrorCode =
  | "CONFIG_MISSING"
  | "QUOTA_EXCEEDED"
  | "RATE_LIMITED"
  | "PROVIDER_ERROR"
  | "TIMEOUT";

export type EmailSendResult =
  | { ok: true; messageId: string }
  | { ok: false; code: EmailErrorCode; retryable: boolean };

export type EmailTransport = {
  readonly name: string;
  isConfigured(): boolean;
  send(message: EmailMessage): Promise<EmailSendResult>;
};
