"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

type NavLinkItem = { href: string; label: string; badge?: { text: string; description: string } };

function isActivePath(pathname: string, href: string) {
  if (href === "/" || href === "/admin") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function NavLinks({ links, appearance = "bar" }: { links: NavLinkItem[]; appearance?: "bar" | "rail" }) {
  const pathname = usePathname();

  return (
    <>
      {links.map((link) => {
        const active = isActivePath(pathname, link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center rounded px-3.5 text-sm font-medium transition-colors duration-150",
              appearance === "rail" && "w-full px-2",
              active
                ? "bg-accent-soft font-semibold text-accent-strong"
                : "text-ink-soft hover:bg-panel-muted hover:text-foreground",
            )}
          >
            {link.label}
            {link.badge && (
              <span className="ml-1.5 min-w-[1.125rem] rounded-full bg-accent px-1 text-center text-[10px] font-semibold leading-[1.125rem] text-on-accent tabular-nums">
                <span aria-hidden="true">{link.badge.text}</span>
                <span className="sr-only">, {link.badge.description}</span>
              </span>
            )}
          </Link>
        );
      })}
    </>
  );
}
