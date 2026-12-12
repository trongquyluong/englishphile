"use client";

import Link from "next/link";
import { MailCheck, RefreshCw } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { authUrl, safeReturnDestination } from "@/lib/auth/return-destination";

type SignUpEmailFormProps = {
  next?: string;
  initialError?: string;
};

type SentState = {
  email: string;
  maskedEmail: string;
  message: string;
};

export function SignUpEmailForm({ next, initialError }: SignUpEmailFormProps) {
  const destination = safeReturnDestination(next);
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState<SentState | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  async function submitEmail(targetEmail: string, isResend: boolean) {
    setPending(true);
    setError(null);
    if (isResend) setStatusMessage(null);

    try {
      const response = await fetch("/api/auth/sign-up/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail, next: destination }),
      });

      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
        maskedEmail?: string;
        cooldownSeconds?: number;
        retryAfterSeconds?: number;
      } | null;

      if (!response.ok || !payload?.ok) {
        setError(payload?.message ?? "Không thể gửi email xác minh lúc này. Vui lòng thử lại sau.");
        if (typeof payload?.retryAfterSeconds === "number" && payload.retryAfterSeconds > 0 && isResend) {
          setCooldownSeconds(Math.min(payload.retryAfterSeconds, 600));
        }
        return;
      }

      setSent({
        email: targetEmail,
        maskedEmail: payload.maskedEmail ?? "***",
        message:
          payload.message ??
          "Nếu email này chưa có tài khoản, chúng tôi đã gửi liên kết xác minh tới hộp thư của bạn.",
      });
      setCooldownSeconds(
        typeof payload.cooldownSeconds === "number" && payload.cooldownSeconds > 0
          ? payload.cooldownSeconds
          : 60,
      );
      if (isResend) {
        setStatusMessage("Đã gửi lại yêu cầu xác minh. Hãy kiểm tra hộp thư đến và thư mục Spam.");
      }
    } catch {
      setError("Không thể kết nối tới máy chủ. Vui lòng kiểm tra mạng và thử lại.");
    } finally {
      setPending(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitEmail(email.trim(), false);
  }

  if (sent) {
    return (
      <section className="mx-auto grid w-full max-w-md gap-5">
        <div className="rounded-2xl border border-line bg-paper grid gap-4 p-6">
          <div className="flex items-center gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-strong">
              <MailCheck className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-semibold text-accent">Bước 1 / 2</p>
              <h1 className="font-serif text-2xl font-semibold tracking-tight">Kiểm tra hộp thư</h1>
            </div>
          </div>

          <p className="text-sm leading-6 text-foreground">{sent.message}</p>

          <div className="rounded-xl bg-panel px-4 py-3 text-sm shadow-[inset_0_0_0_1px_var(--line)]">
            <p className="font-medium text-foreground">
              Địa chỉ đã nhập: <span className="font-mono">{sent.maskedEmail}</span>
            </p>
            <ul className="mt-2 grid gap-1.5 text-xs leading-5 text-ink-soft">
              <li>• Mở liên kết trong email để tự đặt mật khẩu và hoàn tất hồ sơ học viên.</li>
              <li>• Nếu chưa thấy email sau 1–2 phút, hãy kiểm tra mục <strong>Spam / Thư rác</strong> hoặc Quảng cáo.</li>
              <li>• Liên kết chỉ dùng một lần và có hiệu lực trong <strong>24 giờ</strong>.</li>
            </ul>
          </div>

          {statusMessage ? (
            <p role="status" aria-live="polite" className="rounded-xl bg-accent-soft px-4 py-2.5 text-sm font-medium text-accent-strong">
              {statusMessage}
            </p>
          ) : null}

          {error ? (
            <div role="alert" className="rounded-xl border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger">
              {error}
            </div>
          ) : null}

          <div className="grid gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => void submitEmail(sent.email, true)}
              disabled={pending || cooldownSeconds > 0}
              className="btn btn-secondary w-full rounded-lg"
            >
              <RefreshCw className={`size-4 ${pending ? "animate-spin" : ""}`} aria-hidden="true" />
              {pending
                ? "Đang gửi lại email..."
                : cooldownSeconds > 0
                  ? `Gửi lại email sau ${cooldownSeconds}s`
                  : "Gửi lại email"}
            </button>

            <button
              type="button"
              onClick={() => {
                setSent(null);
                setError(null);
                setStatusMessage(null);
                setCooldownSeconds(0);
              }}
              className="btn btn-ghost w-full rounded-lg text-ink-soft"
            >
              Dùng địa chỉ email khác
            </button>
          </div>
        </div>

        <p className="text-center text-sm text-ink-soft">
          Đã có tài khoản?{" "}
          <Link href={authUrl("/auth/sign-in", destination)} className="font-semibold text-accent-strong underline underline-offset-4">
            Đăng nhập
          </Link>
        </p>
      </section>
    );
  }

  return (
    <section className="mx-auto grid w-full max-w-md gap-5">
      <div>
        <p className="text-sm font-semibold text-accent">Tạo hồ sơ luyện thi</p>
        <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight">Đăng ký Englishphile</h1>
        <p className="mt-3 text-sm leading-6 text-ink-soft">
          Nhập email của bạn để nhận liên kết xác minh. Sau khi mở liên kết trong hộp thư, bạn sẽ tự đặt mật khẩu và hoàn tất hồ sơ học viên.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="rounded-2xl border border-line bg-paper grid gap-4 p-6" noValidate>
        {error ? (
          <div
            role="alert"
            aria-labelledby="signup-error-summary-title"
            className="rounded-xl border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger"
          >
            <p id="signup-error-summary-title" className="font-semibold">
              Có thông tin cần kiểm tra
            </p>
            <p className="mt-1 leading-6">{error}</p>
          </div>
        ) : null}

        <div className="grid gap-1.5">
          <label htmlFor="signup-email" className="text-sm font-medium text-foreground">
            Email
          </label>
          <p id="signup-email-hint" className="text-xs leading-5 text-ink-soft">
            Chúng tôi sẽ gửi liên kết xác minh một lần đến địa chỉ này.
          </p>
          <input
            id="signup-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={error ? "true" : undefined}
            aria-describedby="signup-email-hint"
            className="field min-h-11"
            placeholder="student@example.com"
          />
        </div>

        <p className="text-xs leading-5 text-ink-soft">
          Xem <Link href="/terms" className="font-semibold text-accent-strong underline">Điều khoản sử dụng</Link> và{" "}
          <Link href="/privacy" className="font-semibold text-accent-strong underline">Chính sách quyền riêng tư</Link>.
        </p>
        <button type="submit" disabled={pending} className="btn btn-primary mt-1 w-full rounded-lg">
          {pending ? "Đang gửi liên kết xác minh..." : "Gửi liên kết xác minh"}
        </button>
      </form>

      <p className="text-center text-sm text-ink-soft">
        Đã có tài khoản?{" "}
        <Link href={authUrl("/auth/sign-in", destination)} className="font-semibold text-accent-strong underline underline-offset-4">
          Đăng nhập
        </Link>
      </p>
    </section>
  );
}
