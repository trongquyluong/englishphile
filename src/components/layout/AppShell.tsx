import Link from "next/link";
import type { ReactNode } from "react";
import type { Role } from "@prisma/client";
import { Navbar } from "@/components/layout/Navbar";
import { ThemePreferenceSync } from "@/components/layout/ThemePreference";
import { christmasActive } from "@/lib/christmas";

type AppShellProps = {
  children: ReactNode;
  user: {
    id: string;
    displayName: string;
    role: Role;
  } | null;
  vocabularyDueCount?: number;
  canAdmin: boolean;
  showUnverifiedEmailReminder: boolean;
  showDiagnosticLink?: boolean;
};

export function AppShell({ children, user, vocabularyDueCount, canAdmin, showUnverifiedEmailReminder, showDiagnosticLink = true }: AppShellProps) {
  return (
    <div data-christmas-shell={christmasActive() || undefined} className="site-shell flex min-h-dvh flex-col bg-background text-foreground">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-lg focus:bg-panel focus:px-4 focus:py-3">
        Chuyển đến nội dung chính
      </a>
      <ThemePreferenceSync />
      <div data-shell-navigation className="contents"><Navbar user={user} vocabularyDueCount={vocabularyDueCount} canAdmin={canAdmin} showDiagnosticLink={showDiagnosticLink} /></div>
      {showUnverifiedEmailReminder ? (
        <div
          data-shell-verification
          role="region"
          aria-label="Nhắc xác minh email"
          className="border-b border-warning/25 bg-warning-soft"
        >
          <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm text-warning sm:px-6 lg:px-8">
            <p className="leading-6">
              Email tài khoản của bạn chưa được xác minh. Xác minh email để có thể tự đặt lại mật khẩu khi cần.
            </p>
            <Link
              href="/profile#verify-email"
              className="inline-flex min-h-9 shrink-0 items-center font-semibold text-foreground underline underline-offset-4 hover:text-accent-strong"
            >
              Xác minh ngay
            </Link>
          </div>
        </div>
      ) : null}
      <main id="main-content" tabIndex={-1} className="mx-auto flex w-full min-w-0 flex-1 max-w-7xl flex-col px-(--page-gutter) py-6 sm:py-8">
        {children}
      </main>
      <footer data-shell-footer className="mx-auto mt-10 flex w-full max-w-7xl flex-col gap-2 border-t border-line px-4 py-6 text-sm text-ink-soft sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <p className="font-medium text-foreground">Englishphile</p>
        <nav className="flex flex-wrap gap-x-5" aria-label="Liên kết chân trang">
          <Link href="/status" className="inline-flex min-h-11 items-center font-medium hover:underline">Trạng thái</Link>
          <Link href="/privacy" className="inline-flex min-h-11 items-center font-medium transition-colors duration-150 hover:text-foreground">
            Quyền riêng tư
          </Link>
          <Link href="/terms" className="inline-flex min-h-11 items-center font-medium transition-colors duration-150 hover:text-foreground">
            Điều khoản
          </Link>
          <Link href="/contact" className="inline-flex min-h-11 items-center font-medium transition-colors duration-150 hover:text-foreground">
            Liên hệ
          </Link>
          <Link href="/contact#du-lieu-ca-nhan" className="inline-flex min-h-11 items-center font-medium transition-colors duration-150 hover:text-foreground">
            Yêu cầu về dữ liệu
          </Link>
        </nav>
      </footer>
    </div>
  );
}
