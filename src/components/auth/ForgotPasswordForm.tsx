"use client";

import Link from "next/link";
import { MailCheck, RefreshCw } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { GENERIC_PASSWORD_RESET_MESSAGE } from "@/lib/auth/policy";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  async function sendResetRequest(targetEmail: string, isResend: boolean) {
    setPending(true);
    setError(null);

    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail }),
      });

      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
        cooldownSeconds?: number;
        retryAfterSeconds?: number;
      } | null;

      if (!response.ok || !payload?.ok) {
        setError(payload?.message ?? "Không thể gửi yêu cầu lúc này. Vui lòng thử lại sau.");
        if (typeof payload?.retryAfterSeconds === "number" && payload.retryAfterSeconds > 0 && isResend) {
          setCooldownSeconds(Math.min(payload.retryAfterSeconds, 600));
        }
        return;
      }

      setSubmittedEmail(targetEmail);
      setMessage(payload.message ?? GENERIC_PASSWORD_RESET_MESSAGE);
      setCooldownSeconds(
        typeof payload.cooldownSeconds === "number" && payload.cooldownSeconds > 0
          ? payload.cooldownSeconds
          : 60,
      );
    } catch {
      setError("Không thể kết nối tới máy chủ. Vui lòng thử lại.");
    } finally {
      setPending(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendResetRequest(email.trim(), false);
  }

  if (submittedEmail) {
    return (
      <section className="mx-auto grid w-full max-w-md gap-5">
        <div className="rounded-2xl border border-line bg-paper grid gap-4 p-6">
          <div className="flex items-center gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-strong">
              <MailCheck className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-semibold text-accent">Đặt lại mật khẩu</p>
              <h1 className="font-serif text-2xl font-semibold tracking-tight">Kiểm tra hộp thư</h1>
            </div>
          </div>

          <p role="status" aria-live="polite" className="text-sm leading-6 text-foreground">
            {message}
          </p>

          <div className="rounded-xl bg-panel px-4 py-3 text-xs leading-5 text-ink-soft shadow-[inset_0_0_0_1px_var(--line)]">
            <ul className="grid gap-1.5">
              <li>• Kiểm tra cả mục <strong>Spam / Thư rác</strong> nếu bạn chưa thấy email sau 1–2 phút.</li>
              <li>• Liên kết đặt lại mật khẩu chỉ dùng một lần và có hiệu lực trong <strong>30 phút</strong>.</li>
              <li>
                • Chức năng này chỉ áp dụng cho tài khoản học viên đã xác minh email. Nếu tài khoản cũ của bạn chưa xác minh email, hãy{" "}
                <Link href="/contact" className="font-semibold text-accent-strong underline underline-offset-4">
                  liên hệ hỗ trợ
                </Link>
                .
              </li>
            </ul>
          </div>

          {error ? (
            <div role="alert" className="rounded-xl border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger">
              {error}
            </div>
          ) : null}

          <div className="grid gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => void sendResetRequest(submittedEmail, true)}
              disabled={pending || cooldownSeconds > 0}
              className="btn btn-secondary w-full rounded-lg"
            >
              <RefreshCw className={`size-4 ${pending ? "animate-spin" : ""}`} aria-hidden="true" />
              {pending
                ? "Đang gửi lại..."
                : cooldownSeconds > 0
                  ? `Gửi lại email sau ${cooldownSeconds}s`
                  : "Gửi lại email"}
            </button>
            <Link href="/auth/sign-in" className="btn btn-ghost w-full rounded-lg text-ink-soft">
              Quay lại đăng nhập
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto grid w-full max-w-md gap-5">
      <div>
        <p className="text-sm font-semibold text-accent">Khôi phục tài khoản học viên</p>
        <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight">Quên mật khẩu</h1>
        <p className="mt-3 text-sm leading-6 text-ink-soft">
          Nhập địa chỉ email đã xác minh của tài khoản học viên để nhận liên kết đặt lại mật khẩu.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="rounded-2xl border border-line bg-paper grid gap-4 p-6" noValidate>
        {error ? (
          <div role="alert" className="rounded-xl border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger">
            {error}
          </div>
        ) : null}

        <div className="grid gap-1.5">
          <label htmlFor="forgot-email" className="text-sm font-medium text-foreground">
            Email
          </label>
          <input
            id="forgot-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={error ? "true" : undefined}
            className="field min-h-11"
            placeholder="student@example.com"
          />
        </div>

        <button type="submit" disabled={pending} className="btn btn-primary mt-1 w-full rounded-lg">
          {pending ? "Đang gửi hướng dẫn..." : "Gửi hướng dẫn đặt lại mật khẩu"}
        </button>

        <p className="text-xs leading-5 text-ink-soft">
          Tài khoản cũ chưa xác minh email? Vui lòng{" "}
          <Link href="/contact" className="font-semibold text-accent-strong underline underline-offset-4">
            liên hệ hỗ trợ
          </Link>{" "}
          để được hướng dẫn khôi phục.
        </p>
      </form>

      <p className="text-center text-sm text-ink-soft">
        Nhớ lại mật khẩu rồi?{" "}
        <Link href="/auth/sign-in" className="font-semibold text-accent-strong underline underline-offset-4">
          Quay lại đăng nhập
        </Link>
      </p>
    </section>
  );
}
