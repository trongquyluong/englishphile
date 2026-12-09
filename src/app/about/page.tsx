import type { Metadata } from "next";
import { ArrowUpRight, ExternalLink, Snowflake } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { christmasActive } from "@/lib/christmas";
import { FounderPortrait } from "@/components/about/FounderPortrait";

export const metadata: Metadata = {
  title: "Về Englishphile",
  description:
    "Câu chuyện Englishphile: bắt đầu từ một blog ôn chuyên Anh năm 2022, nay mở rộng thành website ôn thi chuyên Anh với bài luyện và cách chữa lỗi có hệ thống.",
};

const CONTACT_EMAIL = "trongquy.forwork@gmail.com";
const FACEBOOK_URL = "https://www.facebook.com/makoto.is.me";
const INSTAGRAM_URL = "https://www.instagram.com/h.makoto_/";
const LINKEDIN_URL = "https://www.linkedin.com/in/quy-luong-trong/";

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

export default async function AboutPage() {
  await connection();
  return (
    <div className="mx-auto w-full max-w-5xl pb-10">
      <section className="christmas-surface about-hero relative grid items-center gap-8 rounded-2xl border border-line bg-paper px-5 py-8 sm:px-9 sm:py-10 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:px-12 lg:py-12" data-christmas={christmasActive() || undefined} aria-labelledby="about-title">
        <Snowflake className="christmas-mark absolute right-5 top-5 size-6" aria-hidden="true" />
        <div>
          <h1 id="about-title" className="max-w-[16ch] text-balance font-serif text-[clamp(2.4rem,5.5vw,4.1rem)] leading-[1.08] tracking-tight">
            Từ blog ôn chuyên Anh đến Englishphile
          </h1>
          <p className="mt-5 max-w-[45ch] text-pretty leading-8 text-ink-soft">
            Tớ bắt đầu Englishphile năm 2022 để chia sẻ cách ôn chuyên Anh. Hôm nay, các bạn có thể làm bài, xem mình sai ở đâu và chọn phần cần luyện tiếp.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link href="/gym" className="btn btn-primary">Bắt đầu luyện <ArrowUpRight className="size-4" aria-hidden="true" /></Link>
            <Link href="/wiki" className="inline-flex min-h-11 items-center font-semibold text-accent-strong underline underline-offset-4">Đọc Wiki</Link>
          </div>
        </div>
        <figure className="w-full max-w-[17rem] md:justify-self-center">
          <FounderPortrait />
          <figcaption className="mt-3 text-sm leading-6 text-ink-soft">Lương Trọng Quý · Người sáng lập Englishphile</figcaption>
        </figure>
      </section>

      <nav className="mt-4 flex flex-wrap gap-x-5 gap-y-1 border-b border-line pb-4 text-sm font-semibold text-accent-strong" aria-label="Nội dung giới thiệu">
        <a className="py-2 hover:underline" href="#cau-chuyen">Câu chuyện</a>
        <a className="py-2 hover:underline" href="#nguoi-sang-lap">Người sáng lập</a>
        <a className="py-2 hover:underline" href="#lien-he">Liên hệ</a>
      </nav>

      <section id="cau-chuyen" className="scroll-mt-24 border-b border-line py-8 sm:py-12">
        <h2 className="font-serif text-3xl tracking-tight">Câu chuyện Englishphile</h2>
        <ol className="mt-5 grid gap-5 sm:grid-cols-3 sm:gap-6">
          {milestones.map(({ period, detail }) => (
            <li key={period} className="border-l-2 border-accent-soft pl-4">
              <p className="font-semibold tabular-nums text-accent-strong">{period}</p>
              <p className="mt-2 text-pretty text-sm leading-7 text-ink-soft">{detail}</p>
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
        <details className="mt-6 rounded-lg border border-line px-4 py-3">
          <summary className="cursor-pointer text-sm font-semibold">Hoạt động khác</summary>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {[["Giải thưởng", otherExperience.awards], ["Hoạt động", otherExperience.activities]].map(([label, items]) => (
              <div key={String(label)}>
                <h3 className="text-sm font-semibold text-accent-strong">{label}</h3>
                <ul className="mt-2 grid list-disc gap-2 pl-5 text-sm leading-6 text-ink-soft">
                  {(items as string[]).map((item) => <li key={item}>{item}</li>)}
                </ul>
              </div>
            ))}
          </div>
        </details>
      </section>

      <section id="lien-he" className="scroll-mt-24 pt-8 sm:pt-12">
        <h2 className="font-serif text-3xl tracking-tight">Liên hệ</h2>
        <p className="mt-3 max-w-[58ch] leading-7 text-ink-soft">Gửi email nếu bạn gặp lỗi, muốn góp ý nội dung hoặc cần hỏi về dữ liệu tài khoản.</p>
        <a href={"mailto:" + CONTACT_EMAIL} className="mt-4 inline-block break-all font-medium text-accent-strong underline underline-offset-4">{CONTACT_EMAIL}</a>
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
          {[["Facebook", FACEBOOK_URL], ["Instagram", INSTAGRAM_URL], ["LinkedIn", LINKEDIN_URL], ["Hướng dẫn liên hệ", "/contact"]].map(([name, href]) => (
            <li key={href}><a href={href} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-ink-soft hover:underline">
              {name}{href.startsWith("https:") ? <ExternalLink className="size-3" aria-hidden="true" /> : null}
            </a></li>
          ))}
        </ul>
      </section>
    </div>
  );
}
