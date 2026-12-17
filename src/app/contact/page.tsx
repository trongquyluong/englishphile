import { supportEmail } from "@/lib/public-contact";
import { publicMetadata } from "@/lib/site-indexing";
import Link from "next/link";
import { Mail, MessageCircle, ShieldCheck } from "lucide-react";

export const metadata = publicMetadata("/contact", "Liên hệ", "Thông tin liên hệ và hỗ trợ cho Englishphile.");

export default function ContactPage() {

  return (
    <article className="mx-auto w-full max-w-3xl space-y-6">
      <header className="page-intro">
        <h1 className="page-title">Liên hệ Englishphile</h1>
        <p className="page-description">
          Nếu bạn gặp lỗi, cần hỗ trợ tài khoản, hoặc muốn báo nội dung chưa chính xác, hãy liên hệ người điều hành.
        </p>
      </header>

      <section className="ruled-list bg-panel" aria-label="Hỗ trợ Englishphile">
        <div className="grid gap-x-4 px-4 py-5 sm:grid-cols-[1.5rem_minmax(0,1fr)]">
          <Mail className="size-5 text-accent" aria-hidden="true" />
          <h2 className="font-serif text-xl font-semibold">Kênh liên hệ</h2>
          <div className="mt-2 space-y-2 text-sm sm:col-start-2">
            <div>
              <p className="text-ink-soft">Email hỗ trợ</p>
              <a href={"mailto:" + supportEmail} className="break-words font-semibold text-accent-strong underline-offset-4 hover:underline">
                {supportEmail}
              </a>
            </div>
            <a href="https://www.facebook.com/engcrease/" className="inline-block font-semibold text-accent-strong underline-offset-4 hover:underline">
              Facebook Engcrease
            </a>
          </div>
        </div>
        <div className="grid gap-x-4 px-4 py-5 sm:grid-cols-[1.5rem_minmax(0,1fr)]">
          <MessageCircle className="size-5 text-accent" aria-hidden="true" />
          <h2 className="font-serif text-xl font-semibold">Báo lỗi</h2>
          <p className="mt-2 text-sm leading-6 text-ink-soft sm:col-start-2">Mô tả lỗi, trang bạn đang dùng, và thao tác trước khi lỗi xảy ra để admin kiểm tra nhanh hơn.</p>
        </div>
        <div id="du-lieu-ca-nhan" className="grid scroll-mt-4 gap-x-4 px-4 py-5 sm:grid-cols-[1.5rem_minmax(0,1fr)]">
          <ShieldCheck className="size-5 text-accent" aria-hidden="true" />
          <h2 className="font-serif text-xl font-semibold">Dữ liệu cá nhân</h2>
          <p className="mt-2 text-sm leading-6 text-ink-soft sm:col-start-2">
            Gửi email để yêu cầu xem, sửa hoặc xóa dữ liệu của bạn hoặc của người bạn đại diện. Xem{" "}
            <Link href="/privacy#quyen-du-lieu" className="font-semibold text-accent-strong">cách gửi yêu cầu</Link>.
          </p>
        </div>
      </section>

      <section className="bg-paper p-5">
        <h2 className="section-title">Trước khi gửi yêu cầu</h2>
        <ul className="mt-3 grid gap-2 text-sm leading-6 text-ink-soft">
          <li>Kiểm tra trang <Link href="/status" className="font-semibold text-accent-strong">Trạng thái hệ thống</Link> nếu trang không phản hồi.</li>
          <li>Không gửi mật khẩu hoặc dữ liệu nhạy cảm trong nội dung hỗ trợ.</li>
          <li>Nếu báo lỗi câu hỏi, hãy gửi tên bài, câu hỏi và lý do bạn nghĩ nội dung cần được xem lại.</li>
        </ul>
      </section>
    </article>
  );
}
