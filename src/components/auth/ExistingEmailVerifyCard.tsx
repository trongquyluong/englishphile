"use client";

import { CheckCircle2, MailWarning, RefreshCw } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { AUTH_EMAIL_FLOWS_DISABLED_MESSAGE } from "@/lib/auth/policy";

type ExistingEmailVerifyCardProps = {
  emailVerifiedAtIso: string | null;
  maskedEmail: string;
  emailFlowsEnabled?: boolean;
};

export function ExistingEmailVerifyCard({
  emailVerifiedAtIso,
  maskedEmail,
  emailFlowsEnabled = true,
}: ExistingEmailVerifyCardProps) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  if (emailVerifiedAtIso) {
    const formattedDate = new Date(emailVerifiedAtIso).toLocaleDateString("vi-VN");
    return (
      <section id="verify-email" className="surface rounded-2xl p-5">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-strong">
            <CheckCircle2 className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-semibold">Email đã được xác minh</h2>
            <p className="mt-1 text-sm leading-6 text-ink-soft">
              Địa chỉ <span className="font-mono text-foreground">{maskedEmail}</span> đã được xác minh vào ngày {formattedDate}.
            </p>
          </div>
        </div>
      </section>
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);

    try {
      const response = await fetch("/api/auth/verify-email/request-existing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword }),
      });

      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
        cooldownSeconds?: number;
        retryAfterSeconds?: number;
      } | null;

      if (!response.ok || !payload?.ok) {
        setError(payload?.message ?? "Không thể gửi email xác minh lúc này.");
        if (typeof payload?.retryAfterSeconds === "number" && payload.retryAfterSeconds > 0) {
          setCooldownSeconds(Math.min(payload.retryAfterSeconds, 600));
        }
        return;
      }

      setCurrentPassword("");
      setSentMessage(
        payload.message ?? "Chúng tôi đã gửi liên kết xác minh tới email đang gắn với tài khoản của bạn.",
      );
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

  return (
    <section id="verify-email" className="surface rounded-2xl border border-warning/30 p-5">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-warning-soft text-warning">
          <MailWarning className="size-5" aria-hidden="true" />
        </span>
        <div className="grid gap-1">
          <h2 className="text-base font-semibold">Email chưa được xác minh</h2>
          <p className="text-sm leading-6 text-ink-soft">
            Tài khoản cũ của bạn vẫn giữ đầy đủ quyền đăng nhập và dữ liệu học. Hãy xác minh địa chỉ{" "}
            <span className="font-mono text-foreground">{maskedEmail}</span> để có thể tự đặt lại mật khẩu khi cần.
          </p>
        </div>
      </div>

      {sentMessage ? (
        <div role="status" aria-live="polite" className="mt-4 rounded-xl bg-accent-soft px-4 py-3 text-sm text-accent-strong">
          <p className="font-semibold">Kiểm tra hộp thư</p>
          <p className="mt-1 leading-6">{sentMessage}</p>
          <p className="mt-1 text-xs leading-5">
            Nếu chưa thấy email sau 1–2 phút, hãy kiểm tra thư mục <strong>Spam / Thư rác</strong>. Liên kết có hiệu lực trong 24 giờ.
          </p>
        </div>
      ) : null}

      {error ? (
        <div role="alert" className="mt-4 rounded-xl border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger">
          {error}
        </div>
      ) : null}

      {!emailFlowsEnabled ? (
        <p role="status" className="mt-4 rounded-xl bg-warning-soft px-4 py-3 text-sm leading-6 text-warning">
          {AUTH_EMAIL_FLOWS_DISABLED_MESSAGE}
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="mt-4 grid gap-3" noValidate>
          <div className="grid gap-1.5">
            <label htmlFor="profile-verify-password" className="text-sm font-medium text-foreground">
              Nhập lại mật khẩu hiện tại để gửi liên kết xác minh
            </label>
            <PasswordInput
              id="profile-verify-password"
              name="currentPassword"
              autoComplete="current-password"
              placeholder="Mật khẩu hiện tại của bạn"
              value={currentPassword}
              onChange={setCurrentPassword}
              disabled={pending}
            />
          </div>

          <button
            type="submit"
            disabled={pending || cooldownSeconds > 0}
            className="btn btn-primary w-full rounded-lg sm:w-fit"
          >
            {sentMessage ? <RefreshCw className={`size-4 ${pending ? "animate-spin" : ""}`} aria-hidden="true" /> : null}
            {pending
              ? "Đang gửi email xác minh..."
              : cooldownSeconds > 0
                ? `Gửi lại sau ${cooldownSeconds}s`
                : sentMessage
                  ? "Gửi lại email xác minh"
                  : "Gửi liên kết xác minh email"}
          </button>
        </form>
      )}
    </section>
  );
}
