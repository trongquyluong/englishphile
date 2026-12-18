import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ContestCard } from "./ContestCard";

describe("ContestCard", () => {
  it("separates the kind badge from the title and retains the original accessible name and links", () => {
    const html = renderToStaticMarkup(<ContestCard title="[CHUYÊN] Hà Nội 2026 - 2027" displayTitle="Hà Nội 2026 - 2027"
      examKind="CHUYEN" session="2026-2027" durationMinutes={150} privateContest status="Đang diễn ra"
      structure={{ questionCount: 126, hasWriting: false, autoScored: true }}
      detailsHref="/contests/ha-noi" primary={{ label: "Vào làm", href: "/contests/ha-noi/mock" }}
      secondary={{ label: "Xem lại", href: "/contests/ha-noi/mock/review/result" }} />);

    expect(html).toMatch(/aria-hidden="true"[^>]*>Chuyên<\/span>/);
    expect(html).toContain('aria-label="[CHUYÊN] Hà Nội 2026 - 2027"');
    expect(html).toContain(">Hà Nội 2026 - 2027</a>");
    expect(html).toContain("2026–2027");
    expect(html).toContain("126 câu");
    expect(html).toContain("100% tự động");
    expect(html).toContain("Riêng tư");
    expect(html).toContain("Đang diễn ra");
    expect(html).toContain('class="sr-only">Chưa có điểm</span>');
    expect(html).toContain('href="/contests/ha-noi/mock"');
    expect(html).toContain('href="/contests/ha-noi/mock/review/result"');
  });

  it("retains the score breakdown and pending score note", () => {
    const html = renderToStaticMarkup(<ContestCard title="Hải Phòng" examKind="HSG"
      structure={{ questionCount: 90, hasWriting: true, autoScored: false, excludedListening: true }}
      score={{ total: null, max: null, scale: 10, note: "Điểm sơ bộ", sections: [
        { label: "Đọc", points: 85, max: 100 }, { label: "Viết", points: null, max: 100, note: "Chờ chấm" },
      ] }} primary={{ label: "Xem kết quả", href: "/contests/hai-phong/mock?attempt=mine" }} />);

    expect(html).toContain(">HSG</span>");
    expect(html).toContain("Có Writing");
    expect(html).toContain("Lược Nghe");
    expect(html).toContain("Chưa công bố tổng điểm");
    expect(html).toContain("Điểm sơ bộ");
    expect(html).toContain("8,5 / 10");
    expect(html).toContain("Chờ chấm");
  });
});
