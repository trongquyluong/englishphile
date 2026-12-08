"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronDown, LogOut, Menu, UserRound } from "lucide-react";
import { signOutAction } from "@/app/auth/actions";
import { authUrl, returnPath } from "@/lib/auth/return-destination";
import { BrandMark } from "@/components/layout/BrandMark";
import { NavLinks } from "@/components/layout/NavLinks";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { roleLabels } from "@/lib/labels";
import { useEffect, useId, useRef, useState } from "react";
import type { Role } from "@prisma/client";
import { ThemePreferenceSelect } from "./ThemePreference";

type NavbarProps = {
  user: {
    id: string;
    email: string;
    username: string | null;
    displayName: string;
    fullName: string | null;
    role: Role;
  } | null;
  canAdmin: boolean;
  showDiagnosticLink?: boolean;
};

const mainLinks = [
  { href: "/", label: "Trang chủ" },
  { href: "/gym", label: "Gym" },
  { href: "/vocabulary", label: "Từ vựng" },
  { href: "/contests", label: "Contests" },
  { href: "/wiki", label: "Wiki" },
  { href: "/about", label: "Về Englishphile" },
];

const userLinks = [
  { href: "/diagnostic", label: "Kiểm tra đầu vào" },
  { href: "/recommendations", label: "Gợi ý luyện tập" },
  { href: "/analytics", label: "Thống kê" },
  { href: "/wrong-questions", label: "Lỗi sai" },
  { href: "/profile", label: "Hồ sơ" },
];

const adminLinks = [
  { href: "/admin", label: "Admin Dashboard" },
  { href: "/admin/import", label: "Import" },
  { href: "/admin/content-packs", label: "Content Packs" },
  { href: "/admin/content-qa", label: "Content QA" },
  { href: "/admin/review", label: "Review" },
  { href: "/admin/problems", label: "Problems" },
  { href: "/admin/sources", label: "Sources" },
  { href: "/admin/topics", label: "Topic" },
  { href: "/admin/diagnostic", label: "Diagnostic Bank" },
  { href: "/admin/contests-builder", label: "Contest Builder" },
  { href: "/admin/notifications", label: "Thông báo" },
  { href: "/admin/wiki", label: "Wiki" },
  { href: "/admin/beta-checklist", label: "Beta Checklist" },
];

const summaryPillClass =
  "flex min-h-11 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-sm font-medium text-ink-soft transition-colors hover:bg-panel-muted hover:text-foreground";

function Dropdown({
  trigger,
  children,
  className = "w-56",
  alignRight = false,
  ariaLabel,
}: {
  trigger: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  alignRight?: boolean;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const dropdownRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (dropdownRef.current?.contains(document.activeElement)) {
        triggerRef.current?.focus();
      }
      setOpen(false);
    };
    if (open) {
      document.addEventListener("keydown", handleEscape);
    }
    return () => document.removeEventListener("keydown", handleEscape);
  }, [open]);

  // Close on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  return (
    <div
      ref={dropdownRef}
      className="relative"
      onBlur={(event) => {
        if (!open) return;
        const nextFocused = event.relatedTarget as Node | null;
        if (nextFocused && !dropdownRef.current?.contains(nextFocused)) {
          setOpen(false);
        }
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((wasOpen) => !wasOpen)}
        className={summaryPillClass}
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
      >
        {trigger}
        <ChevronDown className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open && (
        <div
          id={panelId}
          className={`surface absolute z-50 mt-2 grid max-h-[calc(100dvh-5rem)] gap-1 overflow-y-auto rounded-xl border border-line p-2 ${className} ${alignRight ? "right-0" : "left-0"}`}
          onClick={(event) => {
            // Client-side navigation keeps the navbar mounted, so close the menu when an item is chosen.
            if ((event.target as HTMLElement).closest("a")) setOpen(false);
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
}

export function Navbar({ user, canAdmin, showDiagnosticLink = true }: NavbarProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const destination = pathname === "/contests" ? returnPath(pathname, {
    level: searchParams.get("level") ?? undefined,
    tab: searchParams.get("tab") ?? undefined,
  }) : undefined;
  const signInHref = authUrl("/auth/sign-in", destination);
  const signUpHref = authUrl("/auth/sign-up", destination);

  // Diagnostic is onboarding-only: once finished, it leaves the main nav.
  const visibleUserLinks = showDiagnosticLink
    ? userLinks
    : userLinks.filter((link) => link.href !== "/diagnostic");

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-panel">
      <div className="mx-auto flex min-h-16 w-full max-w-7xl items-center gap-3 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex min-h-11 shrink-0 items-center gap-2.5 rounded-lg pr-2 font-semibold">
          <BrandMark />
          <span className="text-base tracking-tight">Englishphile</span>
        </Link>

        <nav className="hidden flex-wrap items-center gap-0.5 [&>a]:px-2 xl:flex" aria-label="Điều hướng chính">
          <NavLinks links={mainLinks} />
          {user ? (
            <Dropdown trigger="Cá nhân" className="w-56">
              {visibleUserLinks.map((link) => (
                <Link key={link.href} href={link.href} className="rounded-xl px-3 py-2 text-sm hover:bg-panel-muted">
                  {link.label}
                </Link>
              ))}
            </Dropdown>
          ) : null}
          {canAdmin ? (
            <Dropdown trigger="Quản trị" className="w-64">
              {adminLinks.map((link) => (
                <Link key={link.href} href={link.href} className="rounded-xl px-3 py-2 text-sm hover:bg-panel-muted">
                  {link.label}
                </Link>
              ))}
            </Dropdown>
          ) : null}
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-2">
          <NotificationBell isAuthenticated={Boolean(user)} />
          <div className="hidden xl:block">
            <Dropdown trigger="Giao diện" alignRight>
              <ThemePreferenceSelect />
            </Dropdown>
          </div>
          <div className="xl:hidden">
            <Dropdown
              trigger={<><Menu className="size-5 shrink-0" aria-hidden="true" /><span className="max-[360px]:sr-only">Menu</span></>}
              ariaLabel="Menu chính"
              className="w-[min(15rem,calc(100vw-2rem))]"
              alignRight
            >
              <ThemePreferenceSelect />
              <nav className="grid gap-1 border-t border-line pt-1" aria-label="Điều hướng chính">
                <NavLinks links={mainLinks} />
              </nav>
              {user ? (
                <>
                  <Link href="/dashboard" className="rounded-lg px-3 py-2.5 text-sm hover:bg-panel-muted sm:hidden">
                    Tiến độ học tập
                  </Link>
                  {[...visibleUserLinks, ...(canAdmin ? adminLinks : [])].map((link) => (
                    <Link key={link.href} href={link.href} className="rounded-lg px-3 py-2.5 text-sm hover:bg-panel-muted">
                      {link.label}
                    </Link>
                  ))}
                  <form action={signOutAction} className="border-t border-line pt-1 sm:hidden">
                    <button
                      type="submit"
                      className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-foreground hover:bg-panel-muted"
                    >
                      <LogOut className="size-4 shrink-0 text-ink-soft" aria-hidden="true" />
                      Đăng xuất
                    </button>
                  </form>
                </>
              ) : (
                <div className="grid gap-1 border-t border-line pt-1 sm:hidden">
                  <Link href={signInHref} className="rounded-lg px-3 py-2.5 text-sm hover:bg-panel-muted">
                    Đăng nhập
                  </Link>
                  <Link href={signUpHref} className="rounded-lg px-3 py-2.5 text-sm hover:bg-panel-muted">
                    Tạo tài khoản
                  </Link>
                </div>
              )}
            </Dropdown>
          </div>

          {user ? (
            <>
              <Link
                href="/dashboard"
                className="hidden min-h-11 items-center gap-2 rounded-full px-2.5 text-sm text-ink-soft transition-[background-color,color] duration-150 hover:bg-panel-muted hover:text-foreground sm:flex"
              >
                <UserRound className="size-4" aria-hidden="true" />
                <span className="max-w-28 truncate">{user.displayName}</span>
                <span className="shrink-0 whitespace-nowrap rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-strong">
                  {roleLabels[user.role]}
                </span>
              </Link>
              <form action={signOutAction} className="hidden sm:block">
                <button type="submit" className="btn btn-sm btn-secondary whitespace-nowrap">
                  <LogOut className="size-4" aria-hidden="true" />
                  <span>Đăng xuất</span>
                </button>
              </form>
            </>
          ) : (
            <div className="hidden items-center gap-2 whitespace-nowrap sm:flex">
              <Link href={signInHref} className="btn btn-sm btn-ghost text-ink-soft">
                Đăng nhập
              </Link>
              <Link href={signUpHref} className="btn btn-sm btn-primary">
                Tạo tài khoản
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
