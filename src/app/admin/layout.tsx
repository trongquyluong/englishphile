import type { ReactNode } from "react";
import { AdminNavigation } from "@/components/admin/AdminNavigation";
import { NavLinks } from "@/components/layout/NavLinks";
import { requireContentAdmin } from "@/lib/auth/session";
import { decideListeningReviewFeature } from "@/lib/listening-review/feature";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireContentAdmin();

  const listening = decideListeningReviewFeature(process.env).enabled;
  const extra = listening
    ? <NavLinks links={[{ href: "/admin/listening-review", label: "Duyệt bằng chứng Nghe" }]} appearance="rail" />
    : null;

  return (
    <div data-admin-workspace className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(10.5rem,0.21fr)_minmax(0,1fr)] lg:gap-6">
      <aside className="hidden lg:sticky lg:top-[calc(var(--nav-height)+1rem)] lg:block lg:max-h-[calc(100dvh-6rem)] lg:overflow-auto lg:border-r lg:border-line lg:pr-3">
        <AdminNavigation extra={extra} />
      </aside>
      <details className="border-y border-line px-2 py-1 lg:hidden">
        <summary className="min-h-11 cursor-pointer content-center px-2 text-sm font-semibold">Khu vực quản trị</summary>
        <AdminNavigation extra={extra} />
      </details>
      <div className="admin-content min-w-0">{children}</div>
    </div>
  );
}
