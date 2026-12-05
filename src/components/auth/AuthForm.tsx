import Link from "next/link";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { FormSubmitButton } from "@/components/ui/FormSubmitButton";
import { authUrl, safeReturnDestination } from "@/lib/auth/return-destination";

type AuthFormProps = {
  mode: "sign-in" | "sign-up";
  action: (formData: FormData) => Promise<void>;
  error?: string;
  notice?: string;
  next?: string;
};

type AuthFieldKey = "fullName" | "username" | "email" | "password" | "confirmPassword";

const FIXED_NOTICES: Record<string, string> = {
  verified:
    "Email đã được xác minh và tài khoản đã sẵn sàng. Hãy đăng nhập bằng email và mật khẩu bạn vừa đặt.",
  "password-reset":
    "Mật khẩu đã được cập nhật và toàn bộ phiên đăng nhập cũ đã được thu hồi. Vui lòng đăng nhập bằng mật khẩu mới.",
};

/**
 * Map explicit client-input validation errors to their field anchor for
 * GOV.UK-style Error Summary jump links + inline field error binding.
 * Ambiguous auth / duplicate-account errors intentionally stay summary-only
 * to prevent account enumeration.
 */
function inferFieldError(mode: "sign-in" | "sign-up", error?: string): AuthFieldKey | null {
  if (!error) return null;
  if (mode === "sign-up") {
    if (error.includes("Tên người dùng")) return "username";
    if (error.includes("Mật khẩu xác nhận")) return "confirmPassword";
    if (error.includes("Mật khẩu cần")) return "password";
  }
  return null;
}

export function AuthForm({ mode, action, error, notice, next }: AuthFormProps) {
  const isSignUp = mode === "sign-up";
  const destination = safeReturnDestination(next);
  const errorField = inferFieldError(mode, error);
  const fieldErrorId = errorField ? `auth-${errorField}-error` : undefined;
  const fixedNotice = notice ? FIXED_NOTICES[notice] : undefined;

  return (
    <section className="mx-auto grid w-full max-w-md gap-5">
      <div>
        <p className="text-sm font-semibold text-accent">
          {isSignUp ? "Tạo hồ sơ luyện thi" : "Quay lại luyện tập"}
        </p>
        <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight">
          {isSignUp ? "Đăng ký Englishphile" : "Đăng nhập"}
        </h1>
        <p className="mt-3 text-sm leading-6 text-ink-soft">
          {isSignUp
            ? "Tạo tài khoản học viên để lưu bài kiểm tra đầu vào, bài luyện, lỗi sai và tiến độ cá nhân."
            : "Đăng nhập để tiếp tục Gym, kiểm tra đầu vào và gợi ý luyện tập."}
        </p>
      </div>

      <form action={action} className="rounded-2xl border border-line bg-paper grid gap-4 p-6">
        {destination ? <input type="hidden" name="next" value={destination} /> : null}
        {fixedNotice ? (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl border-l-4 border-accent bg-accent-soft px-4 py-3 text-sm font-medium text-accent-strong"
          >
            {fixedNotice}
          </div>
        ) : null}
        {error ? (
          <div
            role="alert"
            aria-labelledby="auth-error-summary-title"
            className="rounded-xl border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger"
          >
            <p id="auth-error-summary-title" className="font-semibold">
              Có thông tin cần kiểm tra
            </p>
            <p className="mt-1 leading-6">
              {errorField ? (
                <a href={`#auth-${errorField}`} className="font-medium underline underline-offset-4">
                  {error}
                </a>
              ) : (
                error
              )}
            </p>
          </div>
        ) : null}

        {isSignUp ? (
          <div className="grid gap-1.5">
            <label htmlFor="auth-fullName" className="text-sm font-medium text-foreground">
              Họ và tên
            </label>
            <input
              id="auth-fullName"
              required
              name="fullName"
              autoComplete="name"
              className="field min-h-11"
              placeholder="Ví dụ: Minh Anh"
            />
          </div>
        ) : null}

        {isSignUp ? (
          <div className="grid gap-1.5">
            <label htmlFor="auth-username" className="text-sm font-medium text-foreground">
              Tên người dùng
            </label>
            <p id="auth-username-hint" className="text-xs leading-5 text-ink-soft">
              Ít nhất 3 ký tự, chỉ dùng chữ không dấu, số hoặc dấu gạch dưới (_).
            </p>
            <input
              id="auth-username"
              required
              name="username"
              autoComplete="username"
              aria-invalid={errorField === "username" ? "true" : undefined}
              aria-describedby={errorField === "username" ? `auth-username-hint ${fieldErrorId}` : "auth-username-hint"}
              className="field min-h-11"
              placeholder="minhanh09"
            />
            {errorField === "username" ? (
              <p id={fieldErrorId} className="text-xs font-medium text-danger">
                {error}
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="grid gap-1.5">
          <label htmlFor="auth-email" className="text-sm font-medium text-foreground">
            Email
          </label>
          <input
            id="auth-email"
            required
            name="email"
            type="email"
            autoComplete="email"
            className="field min-h-11"
            placeholder="student@example.com"
          />
        </div>

        <div className="grid gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="auth-password" className="text-sm font-medium text-foreground">
              Mật khẩu
            </label>
            {!isSignUp ? (
              <Link
                href="/auth/forgot-password"
                className="text-xs font-semibold text-accent-strong underline underline-offset-4 hover:text-foreground"
              >
                Quên mật khẩu?
              </Link>
            ) : null}
          </div>
          {isSignUp ? (
            <p id="auth-password-hint" className="text-xs leading-5 text-ink-soft">
              Ít nhất 8 ký tự.
            </p>
          ) : null}
          <PasswordInput
            id="auth-password"
            name="password"
            autoComplete={isSignUp ? "new-password" : "current-password"}
            ariaInvalid={errorField === "password"}
            ariaDescribedBy={
              isSignUp
                ? errorField === "password"
                  ? `auth-password-hint ${fieldErrorId}`
                  : "auth-password-hint"
                : undefined
            }
            placeholder="Ít nhất 8 ký tự"
          />
          {errorField === "password" ? (
            <p id={fieldErrorId} className="text-xs font-medium text-danger">
              {error}
            </p>
          ) : null}
        </div>

        {isSignUp ? (
          <div className="grid gap-1.5">
            <label htmlFor="auth-confirmPassword" className="text-sm font-medium text-foreground">
              Xác nhận mật khẩu
            </label>
            <PasswordInput
              id="auth-confirmPassword"
              name="confirmPassword"
              autoComplete="new-password"
              ariaInvalid={errorField === "confirmPassword"}
              ariaDescribedBy={errorField === "confirmPassword" ? fieldErrorId : undefined}
              placeholder="Nhập lại mật khẩu"
            />
            {errorField === "confirmPassword" ? (
              <p id={fieldErrorId} className="text-xs font-medium text-danger">
                {error}
              </p>
            ) : null}
          </div>
        ) : null}

        {isSignUp ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <label htmlFor="auth-school" className="text-sm font-medium text-foreground">
                Trường <span className="font-normal text-ink-soft">(không bắt buộc)</span>
              </label>
              <input
                id="auth-school"
                name="school"
                className="field min-h-11"
                placeholder="Tên trường"
              />
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="auth-province" className="text-sm font-medium text-foreground">
                Tỉnh / thành phố <span className="font-normal text-ink-soft">(không bắt buộc)</span>
              </label>
              <input
                id="auth-province"
                name="province"
                className="field min-h-11"
                placeholder="Hà Nội"
              />
            </div>
          </div>
        ) : null}

        <FormSubmitButton className="mt-1 rounded-lg" pendingLabel={isSignUp ? "Đang tạo tài khoản..." : "Đang đăng nhập..."}>
          {isSignUp ? "Tạo tài khoản" : "Đăng nhập"}
        </FormSubmitButton>
      </form>

      <p className="text-center text-sm text-ink-soft">
        {isSignUp ? "Đã có tài khoản?" : "Chưa có tài khoản?"}{" "}
        <Link href={authUrl(isSignUp ? "/auth/sign-in" : "/auth/sign-up", destination)} className="font-semibold text-accent-strong underline underline-offset-4">
          {isSignUp ? "Đăng nhập" : "Đăng ký"}
        </Link>
      </p>
    </section>
  );
}
