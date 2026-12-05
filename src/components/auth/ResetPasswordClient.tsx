"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { AuthFlowsPausedNotice } from "@/components/auth/AuthFlowsPausedNotice";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { authUrl } from "@/lib/auth/return-destination";

type ResetState =
  | { status: "loading" }
  | { status: "invalid"; reason: "EXPIRED" | "USED" | "INVALID" | "MISSING" }
  | { status: "ready"; token: string; maskedEmail: string };

function extractTokenFromHash(hash: string): string | null {
  const cleaned = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!cleaned) return null;
  const params = new URLSearchParams(cleaned);
  const token = params.get("token")?.trim() ?? "";
  return token || null;
}

export function ResetPasswordClient({ enabled = true }: { enabled?: boolean }) {
  const router = useRouter();
  const [state, setState] = useState<ResetState>({ status: "loading" });
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    const rawToken = extractTokenFromHash(window.location.hash);

    if (window.location.hash) {
      window.history.replaceState(null, "", window.location.pathname);
    }

    if (!enabled) {
      return;
    }

    async function inspect() {
      if (!rawToken) {
        if (active) setState({ status: "invalid", reason: "MISSING" });
        return;
      }

      try {
        const response = await fetch("/api/auth/reset-password/inspect", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: rawToken }),
        });
        const payload = (await response.json().catch(() => null)) as {
          ok?: boolean;
          valid?: boolean;
          reason?: "EXPIRED" | "USED" | "INVALID";
          maskedEmail?: string;
        } | null;

        if (!active) return;

        if (!response.ok || !payload?.ok || !payload.valid) {
          setState({ status: "invalid", reason: payload?.reason ?? "INVALID" });
          return;
        }

        setState({
          status: "ready",
          token: rawToken,
          maskedEmail: payload.maskedEmail ?? "***",
        });
      } catch {
        if (active) setState({ status: "invalid", reason: "INVALID" });
      }
    }

    void inspect();
    return () => {
      active = false;
    };
  }, [enabled]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state.status !== "ready") return;

    setSubmitting(true);
    setError(null);
    setErrorField(null);

    try {
      const response = await fetch("/api/auth/reset-password/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: state.token,
          password,
          confirmPassword,
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        code?: string;
        field?: string;
        message?: string;
      } | null;

      if (!response.ok || !payload?.ok) {
        if (payload?.code === "TOKEN_EXPIRED") {
          setState({ status: "invalid", reason: "EXPIRED" });
          return;
        }
        if (payload?.code === "TOKEN_USED") {
          setState({ status: "invalid", reason: "USED" });
          return;
        }
        setError(payload?.message ?? "Không thể đặt lại mật khẩu. Vui lòng thử lại.");
        setErrorField(payload?.field ?? null);
        return;
      }

      router.replace(authUrl("/auth/sign-in", undefined, undefined, "password-reset"));
    } catch {
      setError("Không thể kết nối tới máy chủ. Vui lòng thử lại.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!enabled) {
    return <AuthFlowsPausedNotice title="Đặt lại mật khẩu tạm ngưng" />;
  }

  if (state.status === "loading") {
    return (
      <section className="mx-auto w-full max-w-md rounded-2xl border border-line bg-paper p-6">
        <p className="text-sm font-semibold text-accent">Đặt lại mật khẩu</p>
        <h1 className="mt-2 font-serif text-2xl font-semibold tracking-tight">Đang kiểm tra liên kết...</h1>
        <p className="mt-2 text-sm leading-6 text-ink-soft">
          Vui lòng đợi trong giây lát.
        </p>
      </section>
    );
  }

  if (state.status === "invalid") {
    const title =
      state.reason === "EXPIRED"
        ? "Liên kết đặt lại mật khẩu đã hết hạn"
        : state.reason === "USED"
          ? "Liên kết đặt lại mật khẩu đã được sử dụng"
          : "Liên kết đặt lại mật khẩu không hợp lệ";
    const description =
      state.reason === "EXPIRED"
        ? "Liên kết đặt lại mật khẩu chỉ có hiệu lực trong 30 phút. Hãy gửi yêu cầu mới để nhận liên kết khác."
        : state.reason === "USED"
          ? "Liên kết này chỉ dùng một lần. Nếu bạn đã đổi mật khẩu, hãy đăng nhập bằng mật khẩu mới."
          : "Liên kết có thể bị thiếu ký tự, đã bị vô hiệu hóa hoặc không đúng mục đích đặt lại mật khẩu.";

    return (
      <section className="mx-auto grid w-full max-w-md gap-5">
        <div className="rounded-2xl border border-line bg-paper grid gap-4 p-6">
          <div className="flex items-center gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-danger-soft text-danger">
              <ShieldAlert className="size-5" aria-hidden="true" />
            </span>
            <h1 className="font-serif text-2xl font-semibold tracking-tight">{title}</h1>
          </div>
          <p className="text-sm leading-6 text-ink-soft">{description}</p>
          <div className="grid gap-2.5 pt-1">
            <Link href="/auth/forgot-password" className="btn btn-primary w-full rounded-lg">
              Yêu cầu liên kết đặt lại mới
            </Link>
            <Link href="/auth/sign-in" className="btn btn-secondary w-full rounded-lg">
              Quay lại đăng nhập
            </Link>
            <Link href="/contact" className="text-center text-sm font-medium text-ink-soft underline underline-offset-4 hover:text-foreground">
              Liên hệ hỗ trợ
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto grid w-full max-w-md gap-5">
      <div>
        <p className="text-sm font-semibold text-accent">Bảo mật tài khoản</p>
        <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight">Đặt lại mật khẩu</h1>
        <p className="mt-3 text-sm leading-6 text-ink-soft">
          Tạo mật khẩu mới cho tài khoản <span className="font-mono font-medium text-foreground">{state.maskedEmail}</span>. Sau khi đổi mật khẩu, tất cả phiên đăng nhập cũ sẽ được thu hồi.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="rounded-2xl border border-line bg-paper grid gap-4 p-6" noValidate>
        {error ? (
          <div
            role="alert"
            aria-labelledby="reset-error-summary-title"
            className="rounded-xl border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger"
          >
            <p id="reset-error-summary-title" className="font-semibold">
              Có thông tin cần kiểm tra
            </p>
            <p className="mt-1 leading-6">
              {errorField ? (
                <a href={`#reset-${errorField}`} className="font-medium underline underline-offset-4">
                  {error}
                </a>
              ) : (
                error
              )}
            </p>
          </div>
        ) : null}

        <div className="grid gap-1.5">
          <label htmlFor="reset-password" className="text-sm font-medium text-foreground">
            Mật khẩu mới
          </label>
          <p id="reset-password-hint" className="text-xs leading-5 text-ink-soft">
            Ít nhất 8 ký tự.
          </p>
          <PasswordInput
            id="reset-password"
            name="password"
            autoComplete="new-password"
            placeholder="Nhập mật khẩu mới"
            value={password}
            onChange={setPassword}
            ariaInvalid={errorField === "password"}
            ariaDescribedBy="reset-password-hint"
          />
        </div>

        <div className="grid gap-1.5">
          <label htmlFor="reset-confirmPassword" className="text-sm font-medium text-foreground">
            Xác nhận mật khẩu mới
          </label>
          <PasswordInput
            id="reset-confirmPassword"
            name="confirmPassword"
            autoComplete="new-password"
            placeholder="Nhập lại mật khẩu mới"
            value={confirmPassword}
            onChange={setConfirmPassword}
            ariaInvalid={errorField === "confirmPassword"}
          />
        </div>

        <button type="submit" disabled={submitting} className="btn btn-primary mt-1 w-full rounded-lg">
          {submitting ? "Đang cập nhật mật khẩu..." : "Đặt lại mật khẩu"}
        </button>
      </form>
    </section>
  );
}
