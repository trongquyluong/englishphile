import Link from "next/link";
import { Wrench } from "lucide-react";
import { AUTH_EMAIL_FLOWS_DISABLED_MESSAGE } from "@/lib/auth/policy";

type AuthFlowsPausedNoticeProps = {
  title: string;
  showSignInLink?: boolean;
};

export function AuthFlowsPausedNotice({
  title,
  showSignInLink = true,
}: AuthFlowsPausedNoticeProps) {
  return (
    <section className="mx-auto grid w-full max-w-md gap-5">
      <div className="rounded-2xl border border-line bg-paper grid gap-4 p-6">
        <div className="flex items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-warning-soft text-warning">
            <Wrench className="size-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-warning">Tạm ngưng bảo trì</p>
            <h1 className="font-serif text-2xl font-semibold tracking-tight">{title}</h1>
          </div>
        </div>
        <p role="status" className="text-sm leading-6 text-ink-soft">
          {AUTH_EMAIL_FLOWS_DISABLED_MESSAGE}
        </p>
        <div className="grid gap-2.5 pt-1">
          {showSignInLink ? (
            <Link href="/auth/sign-in" className="btn btn-primary w-full rounded-lg">
              Đi tới trang đăng nhập
            </Link>
          ) : null}
          <Link href="/contact" className="btn btn-secondary w-full rounded-lg">
            Liên hệ hỗ trợ
          </Link>
        </div>
      </div>
    </section>
  );
}
