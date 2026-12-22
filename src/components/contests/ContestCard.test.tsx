import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ContestCard } from "./ContestCard";

describe("ContestCard", () => {
  it("keeps the title, access state and links while limiting metadata to duration and question count", () => {
    const html = renderToStaticMarkup(<ContestCard title="[CHUYÊN] Hà Nội 2026 - 2027" displayTitle="Hà Nội 2026 - 2027"
      examKind="CHUYEN" durationMinutes={150} privateContest status="Đang diễn ra"
      structure={{ questionCount: 81, hasWriting: false, autoScored: true, hasListening: true }}
      detailsHref="/contests/ha-noi" primary={{ label: "Vào làm", href: "/contests/ha-noi/mock" }}
      secondary={{ label: "Xem lại", href: "/contests/ha-noi/mock/review/result" }} />);

    expect(html).toMatch(/aria-hidden="true"[^>]*>Chuyên<\/span>/);
    expect(html).toContain('aria-label="[CHUYÊN] Hà Nội 2026 - 2027"');
    expect(html).toContain(">Hà Nội 2026 - 2027</a>");
    expect(html).toContain('<span>150 phút</span><span aria-hidden="true"> · </span><span>81 câu</span>');
    expect(html).not.toMatch(/2026–2027|100% tự động|Có Nghe/);
    expect(html).toContain("Riêng tư");
    expect(html).toContain("Đang diễn ra");
    expect(html).toContain('class="sr-only">Chưa có điểm</span>');
    expect(html).toContain('href="/contests/ha-noi/mock"');
    expect(html).toContain('href="/contests/ha-noi/mock/review/result"');
  });

  it.each([undefined, 0])("displays duration alone when the question count is %s", questionCount => {
    const html = renderToStaticMarkup(<ContestCard title="Hà Nội" durationMinutes={150}
      structure={questionCount === undefined ? undefined : { questionCount, hasWriting: false, autoScored: false }}
      primary={{ label: "Vào làm", href: "/contests/ha-noi" }} />);

    expect(html).toContain("<span>150 phút</span></p>");
    expect(html).not.toMatch(/ · |0 câu/);
  });

  it("puts the four skill chips below the metadata and keeps only the total beside the actions", () => {
    const html = renderToStaticMarkup(<ContestCard title="Nghệ An (Bảng A) 2026 - 2027" examKind="HSG" durationMinutes={150}
      structure={{ questionCount: 107, hasWriting: true, autoScored: false }}
      score={{ total: 199, max: 200, scale: 1, sections: [
        { label: "Nghe", points: 50, max: 50 }, { label: "Từ vựng và ngữ pháp", points: 20, max: 20 },
        { label: "Đọc", points: 70, max: 70 }, { label: "Viết", points: 59, max: 60 },
      ] }} primary={{ label: "Làm lại", href: "/contests/nghe-an/mock?mode=retry" }}
      secondary={{ label: "Xem lại", href: "/contests/nghe-an/mock/review/result" }} />);

    expect(html).toMatch(/107 câu<\/span><\/p><dl class="[^"]*flex-wrap/);
    expect(html).toContain('title="Từ vựng và ngữ pháp"');
    expect(html).toContain('<span aria-hidden="true">Từ vựng–NP</span><span class="sr-only">Từ vựng và ngữ pháp</span>');
    expect(html).toMatch(/50\/50.*20\/20.*70\/70.*59\/60.*<\/dl><\/div>/);
    expect(html).toMatch(/<\/dl><\/div><p class="[^"]*tabular-nums[^"]*">.*>199<\/strong><span> \/ 200<\/span><\/p>/);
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
    expect(html).not.toMatch(/Có Writing|Lược Nghe/);
    expect(html).toContain("Chưa công bố tổng điểm");
    expect(html).toContain("Điểm sơ bộ");
    expect(html).toContain("8,5/10");
    expect(html).toContain("Chờ chấm");
  });
});
