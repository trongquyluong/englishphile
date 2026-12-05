"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, ShieldAlert, ShieldCheck } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { AuthFlowsPausedNotice } from "@/components/auth/AuthFlowsPausedNotice";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { authUrl, safeReturnDestination } from "@/lib/auth/return-destination";

type InspectState =
  | { status: "loading" }
  | { status: "invalid"; reason: "EXPIRED" | "USED" | "INVALID" | "MISSING" }
  | { status: "signup"; token: string; maskedEmail: string; next?: string }
  | { status: "existing"; token: string; maskedEmail: string }
  | { status: "existing-done" };

function extractTokenFromHash(hash: string): string | null {
  const cleaned = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!cleaned) return null;
  const params = new URLSearchParams(cleaned);
  const token = params.get("token")?.trim() ?? "";
  return token || null;
}

export function VerifyEmailClient({ enabled = true }: { enabled?: boolean }) {
  const router = useRouter();
  const [state, setState] = useState<InspectState>({ status: "loading" });
  const [error, setError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [school, setSchool] = useState("");
  const [province, setProvince] = useState("");

  useEffect(() => {
    let active = true;
    const rawToken = extractTokenFromHash(window.location.hash);

    // Strip the fragment immediately so the bearer token does not remain in
    // the address bar or browser session history.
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
        const response = await fetch("/api/auth/verify-email/inspect", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: rawToken }),
        });
        const payload = (await response.json().catch(() => null)) as {
          ok?: boolean;
          valid?: boolean;
          reason?: "EXPIRED" | "USED" | "INVALID";
          purpose?: "SIGNUP_VERIFY" | "EXISTING_ACCOUNT_VERIFY";
          maskedEmail?: string;
          next?: string;
        } | null;

        if (!active) return;

        if (!response.ok || !payload?.ok || !payload.valid) {
          setState({ status: "invalid", reason: payload?.reason ?? "INVALID" });
          return;
        }

        if (payload.purpose === "SIGNUP_VERIFY") {
          setState({
            status: "signup",
            token: rawToken,
            maskedEmail: payload.maskedEmail ?? "***",
            next: safeReturnDestination(payload.next),
          });
          return;
        }

        if (payload.purpose === "EXISTING_ACCOUNT_VERIFY") {
          setState({
            status: "existing",
            token: rawToken,
            maskedEmail: payload.maskedEmail ?? "***",
          });
          return;
        }

        setState({ status: "invalid", reason: "INVALID" });
      } catch {
        if (active) setState({ status: "invalid", reason: "INVALID" });
      }
    }

    void inspect();
    return () => {
      active = false;
    };
  }, [enabled]);

  async function handleCompleteSignup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state.status !== "signup") return;

    setSubmitting(true);
    setError(null);
    setErrorField(null);

    try {
      const response = await fetch("/api/auth/sign-up/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: state.token,
          fullName,
          username,
          password,
          confirmPassword,
          school,
          province,
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        code?: string;
        field?: string;
        message?: string;
        next?: string;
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
        setError(payload?.message ?? "Không thể hoàn tất đăng ký. Vui lòng thử lại.");
        setErrorField(payload?.field ?? null);
        return;
      }

      const destination = safeReturnDestination(payload.next ?? state.next);
      router.replace(authUrl("/auth/sign-in", destination, undefined, "verified"));
    } catch {
      setError("Không thể kết nối tới máy chủ. Vui lòng thử lại.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmExisting() {
    if (state.status !== "existing") return;

    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/auth/verify-email/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: state.token }),
      });

      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        code?: string;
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
        setError(payload?.message ?? "Không thể xác minh email lúc này.");
        return;
      }

      setState({ status: "existing-done" });
    } catch {
      setError("Không thể kết nối tới máy chủ. Vui lòng thử lại.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!enabled) {
    return <AuthFlowsPausedNotice title="Xác minh email tạm ngưng" />;
  }

  if (state.status === "loading") {
    return (
      <section className="mx-auto w-full max-w-md rounded-2xl border border-line bg-paper p-6">
        <p className="text-sm font-semibold text-accent">Xác minh email</p>
        <h1 className="mt-2 font-serif text-2xl font-semibold tracking-tight">Đang kiểm tra liên kết...</h1>
        <p className="mt-2 text-sm leading-6 text-ink-soft">
          Vui lòng đợi trong giây lát. Hệ thống không tự kích hoạt tài khoản cho đến khi bạn bấm xác nhận.
        </p>
      </section>
    );
  }

  if (state.status === "invalid") {
    const title =
      state.reason === "EXPIRED"
        ? "Liên kết xác minh đã hết hạn"
        : state.reason === "USED"
          ? "Liên kết xác minh đã được sử dụng"
          : "Liên kết xác minh không hợp lệ";
    const description =
      state.reason === "EXPIRED"
        ? "Liên kết xác minh chỉ có hiệu lực trong 24 giờ. Hãy yêu cầu gửi lại email xác minh mới."
        : state.reason === "USED"
          ? "Liên kết này chỉ dùng một lần và đã được xác nhận trước đó. Bạn có thể đăng nhập bằng email và mật khẩu."
          : "Liên kết có thể bị thiếu ký tự, đã bị thay thế hoặc không đúng mục đích xác minh email.";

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
            <Link href="/auth/sign-up" className="btn btn-primary w-full rounded-lg">
              Yêu cầu gửi lại liên kết đăng ký
            </Link>
            <Link href="/auth/sign-in" className="btn btn-secondary w-full rounded-lg">
              Đi tới trang đăng nhập
            </Link>
            <div className="flex flex-wrap justify-between gap-2 pt-1 text-sm">
              <Link href="/profile#verify-email" className="font-medium text-accent-strong underline underline-offset-4">
                Xác minh tài khoản đã có
              </Link>
              <Link href="/contact" className="font-medium text-ink-soft underline underline-offset-4 hover:text-foreground">
                Liên hệ hỗ trợ
              </Link>
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (state.status === "existing-done") {
    return (
      <section className="mx-auto grid w-full max-w-md gap-5">
        <div className="rounded-2xl border border-line bg-paper grid gap-4 p-6">
          <div className="flex items-center gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-strong">
              <CheckCircle2 className="size-5" aria-hidden="true" />
            </span>
            <h1 className="font-serif text-2xl font-semibold tracking-tight">Email đã được xác minh</h1>
          </div>
          <p className="text-sm leading-6 text-ink-soft">
            Địa chỉ email của tài khoản bạn đã được xác minh thành công. Từ bây giờ bạn có thể dùng chức năng tự đặt lại mật khẩu khi cần.
          </p>
          <div className="grid gap-2.5 pt-1">
            <Link href="/gym" className="btn btn-primary w-full rounded-lg">
              Vào Gym luyện tập
            </Link>
            <Link href="/profile" className="btn btn-secondary w-full rounded-lg">
              Xem hồ sơ tài khoản
            </Link>
          </div>
        </div>
      </section>
    );
  }

  if (state.status === "existing") {
    return (
      <section className="mx-auto grid w-full max-w-md gap-5">
        <div className="rounded-2xl border border-line bg-paper grid gap-4 p-6">
          <div className="flex items-center gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-strong">
              <ShieldCheck className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-semibold text-accent">Xác nhận quyền sở hữu hộp thư</p>
              <h1 className="font-serif text-2xl font-semibold tracking-tight">Xác minh email tài khoản</h1>
            </div>
          </div>

          <p className="text-sm leading-6 text-ink-soft">
            Bấm nút bên dưới để hoàn tất xác minh địa chỉ <span className="font-mono font-medium text-foreground">{state.maskedEmail}</span> cho tài khoản Englishphile của bạn.
          </p>

          {error ? (
            <div role="alert" className="rounded-xl border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger">
              {error}
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => void handleConfirmExisting()}
            disabled={submitting}
            className="btn btn-primary w-full rounded-lg"
          >
            {submitting ? "Đang xác minh email..." : "Xác nhận xác minh email"}
          </button>
        </div>
      </section>
    );
  }

  // state.status === "signup"
  return (
    <section className="mx-auto grid w-full max-w-md gap-5">
      <div>
        <p className="text-sm font-semibold text-accent">Bước 2 / 2 · Hộp thư đã hợp lệ</p>
        <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight">Hoàn tất hồ sơ học viên</h1>
        <p className="mt-3 text-sm leading-6 text-ink-soft">
          Tự đặt mật khẩu và thông tin hồ sơ cho địa chỉ <span className="font-mono font-medium text-foreground">{state.maskedEmail}</span>. Tài khoản chỉ được tạo sau khi bạn bấm xác nhận.
        </p>
      </div>

      <form onSubmit={handleCompleteSignup} className="rounded-2xl border border-line bg-paper grid gap-4 p-6" noValidate>
        {error ? (
          <div
            role="alert"
            aria-labelledby="verify-signup-error-title"
            className="rounded-xl border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger"
          >
            <p id="verify-signup-error-title" className="font-semibold">
              Có thông tin cần kiểm tra
            </p>
            <p className="mt-1 leading-6">
              {errorField ? (
                <a href={`#verify-${errorField}`} className="font-medium underline underline-offset-4">
                  {error}
                </a>
              ) : (
                error
              )}
            </p>
          </div>
        ) : null}

        <div className="grid gap-1.5">
          <label htmlFor="verify-fullName" className="text-sm font-medium text-foreground">
            Họ và tên
          </label>
          <input
            id="verify-fullName"
            name="fullName"
            required
            autoComplete="name"
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            aria-invalid={errorField === "fullName" ? "true" : undefined}
            className="field min-h-11"
            placeholder="Ví dụ: Minh Anh"
          />
        </div>

        <div className="grid gap-1.5">
          <label htmlFor="verify-username" className="text-sm font-medium text-foreground">
            Tên người dùng
          </label>
          <p id="verify-username-hint" className="text-xs leading-5 text-ink-soft">
            Ít nhất 3 ký tự, chỉ dùng chữ không dấu, số hoặc dấu gạch dưới (_).
          </p>
          <input
            id="verify-username"
            name="username"
            required
            autoComplete="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            aria-invalid={errorField === "username" ? "true" : undefined}
            aria-describedby="verify-username-hint"
            className="field min-h-11"
            placeholder="minhanh09"
          />
        </div>

        <div className="grid gap-1.5">
          <label htmlFor="verify-password" className="text-sm font-medium text-foreground">
            Mật khẩu
          </label>
          <p id="verify-password-hint" className="text-xs leading-5 text-ink-soft">
            Ít nhất 8 ký tự.
          </p>
          <PasswordInput
            id="verify-password"
            name="password"
            autoComplete="new-password"
            placeholder="Ít nhất 8 ký tự"
            value={password}
            onChange={setPassword}
            ariaInvalid={errorField === "password"}
            ariaDescribedBy="verify-password-hint"
          />
        </div>

        <div className="grid gap-1.5">
          <label htmlFor="verify-confirmPassword" className="text-sm font-medium text-foreground">
            Xác nhận mật khẩu
          </label>
          <PasswordInput
            id="verify-confirmPassword"
            name="confirmPassword"
            autoComplete="new-password"
            placeholder="Nhập lại mật khẩu"
            value={confirmPassword}
            onChange={setConfirmPassword}
            ariaInvalid={errorField === "confirmPassword"}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <label htmlFor="verify-school" className="text-sm font-medium text-foreground">
              Trường <span className="font-normal text-ink-soft">(không bắt buộc)</span>
            </label>
            <input
              id="verify-school"
              name="school"
              value={school}
              onChange={(event) => setSchool(event.target.value)}
              className="field min-h-11"
              placeholder="Tên trường"
            />
          </div>
          <div className="grid gap-1.5">
            <label htmlFor="verify-province" className="text-sm font-medium text-foreground">
              Tỉnh / thành phố <span className="font-normal text-ink-soft">(không bắt buộc)</span>
            </label>
            <input
              id="verify-province"
              name="province"
              value={province}
              onChange={(event) => setProvince(event.target.value)}
              className="field min-h-11"
              placeholder="Hà Nội"
            />
          </div>
        </div>

        <button type="submit" disabled={submitting} className="btn btn-primary mt-1 w-full rounded-lg">
          {submitting ? "Đang xác minh và tạo tài khoản..." : "Xác minh và tạo tài khoản"}
        </button>
      </form>
    </section>
  );
}
