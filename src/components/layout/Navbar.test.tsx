import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Navbar } from "@/components/layout/Navbar";

vi.mock("@/app/auth/actions", () => ({ signOutAction: vi.fn() }));
const navigation = vi.hoisted(() => ({ pathname: "/", search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

describe("Navbar", () => {
  it("preserves the contest level and status filter when opening authentication", () => {
    navigation.pathname = "/contests";
    navigation.search = "level=thpt&tab=past";
    try {
      const html = renderToStaticMarkup(<Navbar user={null} canAdmin={false} />);
      expect(html).toContain('/auth/sign-in?next=%2Fcontests%3Flevel%3Dthpt%26tab%3Dpast');
      expect(html).toContain('/auth/sign-up?next=%2Fcontests%3Flevel%3Dthpt%26tab%3Dpast');
    } finally {
      navigation.pathname = "/";
      navigation.search = "";
    }
  });

  it("shows the main menu below the desktop breakpoint and keeps the account dropdowns named", () => {
    const html = renderToStaticMarkup(
      <Navbar
        user={{
          id: "learner",
          displayName: "Học viên",
          role: "STUDENT",
        }}
        canAdmin
      />,
    );
    const buttons = html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? [];
    const menu = buttons.find((button) => /aria-label="Menu chính"/.test(button));

    expect(menu).toBeDefined();
    expect(html).toMatch(/class="min-\[1440px\]:hidden"><div class="relative"><button[^>]*aria-label="Menu chính"/);
    expect(html).toMatch(/<nav class="hidden [^"]* flex-nowrap [^"]* min-\[1440px\]:flex" aria-label="Điều hướng chính"/);
    expect(menu).toContain("aria-expanded=\"false\"");
    expect(menu).not.toContain("aria-haspopup");
    const menuIcons = menu?.match(/<svg\b[^>]*>/g) ?? [];
    expect(menuIcons).toHaveLength(2);
    expect(menuIcons.every((icon) => /aria-hidden="true"/.test(icon))).toBe(true);
    expect(buttons.some((button) => />Cá nhân<svg/.test(button))).toBe(true);
    expect(buttons.some((button) => />Quản trị<svg/.test(button))).toBe(true);
    expect(buttons.some((button) => /aria-label="Thông báo"/.test(button))).toBe(true);
    expect(html).toMatch(/aria-label="Chuỗi học"[\s\S]*aria-label="Thông báo"/);
    expect(html).toContain('class="max-w-28 truncate min-[1440px]:sr-only"');
    expect(html).toContain('href="/vocabulary"');
    expect(html).toContain(">Từ vựng<");
    expect(html).toMatch(/href="\/gym"[\s\S]*href="\/vocabulary"/);
  });

  it("truncates long display names and hides duplicate header auth controls on narrow viewports", () => {
    const longName = "Nguyễn Hoàng Minh Phương Chuyên Anh";
    const studentHtml = renderToStaticMarkup(
      <Navbar
        user={{
          id: "learner",
          displayName: longName,
          role: "STUDENT",
        }}
        canAdmin={false}
      />,
    );
    expect(studentHtml).toContain(`class="max-w-28 truncate">${longName}</span>`);
    expect(studentHtml).not.toContain(">Quản trị<");
    expect(studentHtml).toMatch(/<form[^>]*class="hidden lg:block"[^>]*>[\s\S]*Đăng xuất/);

    const guestHtml = renderToStaticMarkup(<Navbar user={null} canAdmin={false} />);
    expect(guestHtml).toContain('aria-label="Menu chính"');
    expect(guestHtml.match(/role="switch"/g)).toHaveLength(1);
    expect(guestHtml).toContain('aria-label="Giao diện tối"');
    expect(guestHtml).toMatch(/class="hidden items-center gap-2 whitespace-nowrap lg:flex"/);
    expect(guestHtml).not.toContain(">Cá nhân<");
    expect(guestHtml).not.toContain('aria-label="Chuỗi học"');
    expect(guestHtml).not.toContain(">Quản trị<");
  });

  it("renders a capped vocabulary reminder only for signed-in accounts with due words", () => {
    const user = { id: "learner", displayName: "Học viên", role: "STUDENT" } as const;
    const signedIn = renderToStaticMarkup(<Navbar user={user} canAdmin={false} vocabularyDueCount={124} />);
    expect(signedIn).toMatch(/href="\/vocabulary"[^>]*>Từ vựng[\s\S]*aria-hidden="true">99\+<\/span>/);
    expect(signedIn).toContain("124 từ đến hạn ôn");
    expect(renderToStaticMarkup(<Navbar user={user} canAdmin={false} />)).not.toContain("từ đến hạn ôn");
    expect(renderToStaticMarkup(<Navbar user={null} canAdmin={false} vocabularyDueCount={124} />)).not.toContain("từ đến hạn ôn");
  });
});
