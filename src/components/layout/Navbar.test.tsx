import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Navbar } from "@/components/layout/Navbar";

vi.mock("@/app/auth/actions", () => ({ signOutAction: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

describe("Navbar", () => {
  it("gives the icon-only main menu a Vietnamese accessible name while keeping other dropdown names", () => {
    const html = renderToStaticMarkup(
      <Navbar
        user={{
          id: "student-1",
          email: "student@example.test",
          username: null,
          displayName: "Học viên",
          fullName: null,
          role: "STUDENT",
        }}
        canAdmin
      />,
    );
    const buttons = html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? [];
    const menu = buttons.find((button) => /aria-label="Menu chính"/.test(button));

    expect(menu).toBeDefined();
    const menuIcons = menu?.match(/<svg\b[^>]*>/g) ?? [];
    expect(menuIcons).toHaveLength(2);
    expect(menuIcons.every((icon) => /aria-hidden="true"/.test(icon))).toBe(true);
    expect(buttons.some((button) => />Cá nhân<svg/.test(button))).toBe(true);
    expect(buttons.some((button) => />Quản trị<svg/.test(button))).toBe(true);
  });
});
