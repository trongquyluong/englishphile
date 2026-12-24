import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ContestCard } from "./ContestCard";

describe("ContestCard", () => {
  it("keeps the guest title, access state, links and verified structure", () => {
    const html = renderToStaticMarkup(<ContestCard title="[CHUYÊN] Hà Nội 2026 - 2027" displayTitle="Hà Nội 2026 - 2027"
      examKind="CHUYEN" durationMinutes={150} privateContest status="Đang diễn ra"
      structure={{ questionCount: 81, hasWriting: false, autoScored: true, hasListening: true }}
      detailsHref="/contests/ha-noi" primary={{ label: "Vào làm", href: "/contests/ha-noi/mock" }}
      secondary={{ label: "Xem lại", href: "/contests/ha-noi/mock/review/result" }} />);

    expect(html).toMatch(/aria-hidden="true"[^>]*>Chuyên<\/span>/);
    expect(html).toContain('aria-label="[CHUYÊN] Hà Nội 2026 - 2027"');
    expect(html).toContain(">Hà Nội 2026 - 2027</a>");
    expect(html).toContain("150 phút");
    expect(html).toContain("81 câu");
    expect(html).toContain("Có Nghe");
    expect(html).not.toMatch(/2026–2027|100% tự động|data-progress|Chưa làm|Chưa có điểm/);
    expect(html).toContain("Riêng tư");
    expect(html).toContain("Đang diễn ra");

    expect(html).toContain('href="/contests/ha-noi/mock"');
    expect(html).toContain('href="/contests/ha-noi/mock/review/result"');
  });

  it.each([undefined, 0])("displays duration alone when the question count is %s", questionCount => {
    const html = renderToStaticMarkup(<ContestCard title="Hà Nội" durationMinutes={150}
      structure={questionCount === undefined ? undefined : { questionCount, hasWriting: false, autoScored: false }}
      progress="todo" primary={{ label: "Vào làm", href: "/contests/ha-noi", intent: "start" }} />);

    expect(html).toContain("150 phút");
    expect(html).toContain('data-progress="todo"');
    expect(html).toContain(">Chưa làm</span>");
    expect(html).toContain('data-intent="start"');
    expect(html).not.toMatch(/0 câu|Có Nghe|Chưa có điểm|<meter/);
  });

  it("shows the completed score and distinguishes zero-point skills", () => {
    const html = renderToStaticMarkup(<ContestCard title="Nghệ An (Bảng A) 2026 - 2027" examKind="HSG" durationMinutes={150}
      structure={{ questionCount: 107, hasWriting: true, autoScored: false }}
      progress="completed" score={{ total: 149, max: 200, scale: 1, sections: [
        { label: "Nghe", points: 0, max: 50 }, { label: "Từ vựng và ngữ pháp", points: 20, max: 20 },
        { label: "Đọc", points: 70, max: 70 }, { label: "Viết", points: 59, max: 60 },
      ] }} primary={{ label: "Làm lại", href: "/contests/nghe-an/mock?mode=retry" }}
      secondary={{ label: "Xem lại", href: "/contests/nghe-an/mock/review/result" }} />);

    expect(html).toContain("107 câu");
    expect(html).toContain('data-progress="completed"');
    expect(html).toContain(">Đã làm</span>");
    expect(html).toMatch(/<meter [^>]*max="200" value="149"/);
    expect(html).toMatch(/bg-panel-muted text-ink-soft"><dt[^>]*>Nghe<\/dt><dd[^>]*>0\/50<\/dd>/);
    expect(html).toMatch(/bg-accent-soft text-accent-strong"><dt[^>]*>Đọc<\/dt><dd[^>]*>70\/70<\/dd>/);
    expect(html).toContain('<span aria-hidden="true">Từ vựng–NP</span><span class="sr-only">Từ vựng và ngữ pháp</span>');
    expect(html).toContain(">149</strong><span> / 200</span>");
    expect(html).toContain(">Làm lại</a>");
    expect(html).toContain(">Xem lại</a>");
    expect(html).not.toContain("Có Writing");
  });

  it("keeps provisional and per-skill notes without publishing an unavailable total", () => {
    const html = renderToStaticMarkup(<ContestCard title="Hải Phòng" examKind="HSG"
      structure={{ questionCount: 90, hasWriting: true, autoScored: false, excludedListening: true }}
      score={{ total: null, max: null, scale: 10, note: "Điểm sơ bộ", sections: [
        { label: "Đọc", points: 85, max: 100 }, { label: "Viết", points: null, max: 100, note: "Chờ chấm" },
      ] }} primary={{ label: "Xem kết quả", href: "/contests/hai-phong/mock?attempt=mine" }} />);

    expect(html).toContain(">HSG</span>");
    expect(html).toContain("Không có Nghe");
    expect(html).not.toContain("<meter");
    expect(html).toContain("Chưa công bố tổng điểm");
    expect(html).toContain("Điểm sơ bộ");
    expect(html).toContain("8,5/10");
    expect(html).toContain("Chờ chấm");
  });
});
