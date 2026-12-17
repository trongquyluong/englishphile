import { supportEmail } from "@/lib/public-contact";
import { publicMetadata } from "@/lib/site-indexing";
import { FounderPortrait } from "@/components/about/FounderPortrait";

export const metadata = publicMetadata(
  "/about",
  "Về Englishphile",
    "Câu chuyện Englishphile: bắt đầu từ một blog ôn chuyên Anh năm 2022, nay mở rộng thành website ôn thi chuyên Anh với bài luyện và cách chữa lỗi có hệ thống.",
);

const milestones = [
  {
    period: "2022",
    detail: "Englishphile bắt đầu như một blog chia sẻ kiến thức chuyên Anh.",
  },
  {
    period: "2023–2025",
    detail:
      "Cộng đồng lớn dần quanh các bài viết, ba mùa thi thử và hai sự kiện ôn thi vào trường chuyên.",
  },
  {
    period: "2026",
    detail:
      "Englishphile chuyển lên website để các bạn có thể làm bài, xem lỗi và tìm phần cần luyện tiếp rõ ràng hơn.",
  },
];

const awardsTimeline = [
  { year: "2024", detail: "Học bổng toàn phần ASEAN Scholar" },
  { year: "2023", detail: "Á khoa chuyên Anh Quốc Học Huế" },
  { year: "2023–2024", detail: "Giải nhì HSG cấp tỉnh THPT môn tiếng Anh" },
  { year: "Lớp 9", detail: "Giải nhất HSG cấp Tỉnh lớp 9 môn tiếng Anh" },
  { year: "Lớp 8", detail: "Giải nhì HSG cấp Tỉnh lớp 9 môn tiếng Anh" },
];

const founderHighlights = [
  {
    title: "Học thuật",
    items: [
      "Cựu học sinh chuyên Anh Quốc Học Huế",
      "Du học sinh tại National Junior College, Singapore",
      "Học sinh trao đổi với Đại học Jeju, Hàn Quốc",
      "Học sinh trao đổi với Học viện Raffles, Singapore",
    ],
  },
  {
    title: "Kinh nghiệm cố vấn",
    items: [
      "Diễn giả cho các sự kiện và dự án liên quan tới ôn thi chuyên Anh",
      "4 năm cố vấn và gia sư tiếng Anh cho các bạn ôn thi vào trường chuyên",
      "Thiết kế bài giảng, đề thi và bài tập phù hợp với năng lực của từng bạn",
    ],
  },
];

const otherExperience = {
  awards: [
    "Huy chương Vàng Singapore International Mathematical and Computational Challenge",
    "Huy chương Vàng International Junior Informatics Olympiad 2025 & 2026",
    "Huy chương Bạc Design Thinking with Robotics and Computational Thinking International Competition",
    "Huy chương Đồng Southeast Asian Mathematical Olympiad",
    "Giải Khuyến khích Vietnam Science and Engineering Fair",
  ],
  activities: [
    "Chủ tịch cộng đồng Đường lên đỉnh Olympia năm thứ 24",
    "Đảm nhiệm vai trò chuyên môn, cố vấn cho các dự án liên quan tới cuộc thi Đường lên đỉnh Olympia",
    "Tổng thư kí Ancient Capital of Hue Model United Nations",
    "Co-founder sự kiện The Junior High Compass",
  ],
};

export default function AboutPage() {
  return (
    <article data-seasonal-page className="mx-auto w-full max-w-5xl pb-10">
      <header className="grid items-start gap-8 border-b border-line pb-10 pt-4 sm:pb-14 sm:pt-8 md:grid-cols-[minmax(0,1fr)_minmax(13rem,0.43fr)] md:gap-14">
        <div className="max-w-[62ch]">
          <p className="text-sm font-medium text-accent-strong">Người sáng lập Englishphile</p>
          <h1 className="mt-2 text-balance font-serif text-[clamp(2.5rem,6vw,4.4rem)] leading-[1.08] tracking-tight">Lương Trọng Quý</h1>
          <p className="mt-6 text-pretty leading-8 text-ink-soft">
            Tớ bắt đầu Englishphile năm 2022, khi viết blog để chia sẻ kiến thức và kinh nghiệm ôn chuyên Anh. Qua những mùa thi thử và các buổi ôn thi, tớ muốn dành một nơi để các bạn có thể làm bài, nhìn lại lỗi sai và biết mình cần luyện gì tiếp theo.
          </p>
          <p className="mt-4 text-pretty leading-8 text-ink-soft">
            Englishphile chuyển lên website vào năm 2026. Kho bài luyện, đề có bấm giờ và Wiki tiếp nối công việc tớ đã làm cùng cộng đồng từ những ngày đầu.
          </p>
        </div>
        <figure className="w-full max-w-[16rem] md:justify-self-end">
          <FounderPortrait />
        </figure>
      </header>

      <section id="cau-chuyen" className="scroll-mt-24 border-b border-line py-8 sm:py-12">
        <h2 className="font-serif text-3xl tracking-tight">Câu chuyện Englishphile</h2>
        <ol className="mt-5 max-w-[65ch] divide-y divide-line border-y border-line">
          {milestones.map(({ period, detail }) => (
            <li key={period} className="grid gap-x-5 gap-y-1 py-4 sm:grid-cols-[7rem_minmax(0,1fr)]">
              <p className="font-semibold tabular-nums text-accent-strong">{period}</p>
              <p className="text-pretty text-sm leading-7 text-ink-soft">{detail}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="nguoi-sang-lap" className="scroll-mt-24 border-b border-line py-8 sm:py-12">
        <h2 className="font-serif text-3xl tracking-tight">Người sáng lập</h2>
        <div className="mt-6 grid gap-7 sm:grid-cols-2 sm:gap-8">
          <div>
            <h3 className="font-semibold">Thành tích nổi bật</h3>
            <ol className="mt-3 divide-y divide-line">
              {awardsTimeline.map(({ year, detail }) => (
                <li key={year + detail} className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-2 py-2 text-sm leading-6">
                  <span className="font-medium text-accent-strong">{year}</span>
                  <span className="text-ink-soft">{detail}</span>
                </li>
              ))}
            </ol>
          </div>
          {founderHighlights.map(({ title, items }) => (
            <div key={title}>
              <h3 className="font-semibold">{title}</h3>
              <ul className="mt-3 grid list-disc gap-2 pl-5 text-sm leading-6 text-ink-soft marker:text-accent">
                {items.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="border-b border-line py-8 sm:py-12">
        <h2 className="font-serif text-3xl tracking-tight">Hoạt động khác</h2>
        <div className="mt-5 grid gap-6 sm:grid-cols-2">
          {(["awards", "activities"] as const).map((group) => (
            <div key={group}>
              <h3 className="text-sm font-semibold text-accent-strong">{group === "awards" ? "Giải thưởng" : "Hoạt động"}</h3>
              <ul className="mt-3 grid list-disc gap-2 pl-5 text-sm leading-6 text-ink-soft">
                {otherExperience[group].map((item) => <li key={item}>{item}</li>)}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section id="lien-he" className="scroll-mt-24 pt-8 sm:pt-12">
        <h2 className="font-serif text-3xl tracking-tight">Liên hệ</h2>
        <p className="mt-3 max-w-[58ch] leading-7 text-ink-soft">Gửi email nếu bạn gặp lỗi, muốn góp ý nội dung hoặc cần hỏi về dữ liệu tài khoản.</p>
        <a href={"mailto:" + supportEmail} className="mt-3 block break-all font-medium text-accent-strong">{supportEmail}</a>
      </section>
    </article>
  );
}
