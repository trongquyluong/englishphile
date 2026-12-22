import Link from "next/link";
import type { ReactNode } from "react";
import type { Role } from "@prisma/client";
import { Navbar } from "@/components/layout/Navbar";
import { isContentAdminUser } from "@/lib/auth/session";

type AppShellProps = {
  children: ReactNode;
  user: {
    id: string;
    email: string;
    username: string | null;
    displayName: string;
    fullName: string | null;
    role: Role;
  } | null;
  showDiagnosticLink?: boolean;
};

export function AppShell({ children, user, showDiagnosticLink = true }: AppShellProps) {
  const canAdmin = isContentAdminUser(user);
  return (
    <div className="site-shell min-h-screen bg-background text-foreground">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-lg focus:bg-panel focus:px-4 focus:py-3">
        Chuyển đến nội dung chính
      </a>
      <div className="site-navigation contents">
        <Navbar user={user} canAdmin={canAdmin} showDiagnosticLink={showDiagnosticLink} />
      </div>
      <main id="main-content" tabIndex={-1} className="mx-auto flex w-full max-w-7xl scroll-mt-24 flex-col px-4 py-6 sm:px-6 lg:px-8">
        {children}
      </main>
      <footer className="mx-auto mt-10 flex w-full max-w-7xl flex-col gap-2 border-t border-line px-4 py-6 text-sm text-ink-soft sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <p className="font-medium text-foreground">Englishphile - Engcrease your English</p>
        <nav className="flex flex-wrap gap-x-6" aria-label="Liên kết chân trang">
          <Link href="/privacy" className="inline-flex min-h-11 items-center font-medium transition-colors duration-150 hover:text-foreground">
            Privacy
          </Link>
          <Link href="/terms" className="inline-flex min-h-11 items-center font-medium transition-colors duration-150 hover:text-foreground">
            Terms
          </Link>
        </nav>
      </footer>
    </div>
  );
}
