import type { ReactNode } from "react";
import { NavLinks } from "@/components/layout/NavLinks";

export const adminGroups = [
  {
    label: "Công việc",
    links: [
      { href: "/admin", label: "Tổng quan" },
      { href: "/admin/analytics", label: "Thống kê" },
      { href: "/admin/notifications", label: "Thông báo" },
      { href: "/admin/beta-checklist", label: "Kiểm tra trước beta" },
    ],
  },
  {
    label: "Nội dung",
    links: [
      { href: "/admin/problems", label: "Kho bài luyện" },
      { href: "/admin/review", label: "Hàng chờ duyệt" },
      { href: "/admin/content-qa", label: "Kiểm tra chất lượng" },
      { href: "/admin/import", label: "Nhập dữ liệu" },
      { href: "/admin/content-packs", label: "Gói nội dung" },
      { href: "/admin/sources", label: "Nguồn tài liệu" },
      { href: "/admin/topics", label: "Chủ đề" },
    ],
  },
  {
    label: "Đề và tài liệu",
    links: [
      { href: "/admin/diagnostic", label: "Kho câu hỏi đầu vào" },
      { href: "/admin/contests-builder", label: "Soạn đề Contests" },
      { href: "/admin/contests", label: "Danh sách Contests" },
      { href: "/admin/wiki", label: "Wiki" },
    ],
  },
];

export function AdminNavigation({ extra }: { extra?: ReactNode }) {
  return (
    <nav className="grid gap-3" aria-label="Điều hướng quản trị">
      {adminGroups.map(({ label, links }) => (
        <div key={label} className="grid border-b border-line pb-2 last:border-0">
          <p className="px-2 pb-1 text-xs font-semibold text-ink-soft">{label}</p>
          <NavLinks links={links} appearance="rail" />
        </div>
      ))}
      {extra}
    </nav>
  );
}
