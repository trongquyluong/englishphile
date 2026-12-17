import { supportEmail } from "@/lib/public-contact";
import { publicMetadata } from "@/lib/site-indexing";
import Link from "next/link";
import { Mail, MessageCircle, ShieldCheck } from "lucide-react";

export const metadata = publicMetadata("/contact", "Liên hệ", "Thông tin liên hệ và hỗ trợ cho Englishphile.");

export default function ContactPage() {

  return (
    <article className="mx-auto max-w-3xl space-y-5">
      <header className="surface rounded-2xl p-6">
        <p className="text-sm font-semibold text-accent">Hỗ trợ</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-balance">Liên hệ Englishphile</h1>
        <p className="mt-3 text-sm leading-6 text-ink-soft text-pretty">
          Nếu bạn gặp lỗi, cần hỗ trợ tài khoản, hoặc muốn báo nội dung chưa chính xác, hãy liên hệ người điều hành.
        </p>
      </header>

      <section className="grid gap-3 md:grid-cols-3">
        <div className="surface rounded-2xl p-5">
          <Mail className="size-5 text-accent" aria-hidden="true" />
          <h2 className="mt-3 font-semibold">Kênh liên hệ</h2>
          <div className="mt-2 space-y-2 text-sm">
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
        <div className="surface rounded-2xl p-5">
          <MessageCircle className="size-5 text-accent" aria-hidden="true" />
          <h2 className="mt-3 font-semibold">Báo lỗi</h2>
          <p className="mt-2 text-sm leading-6 text-ink-soft">Mô tả lỗi, trang bạn đang dùng, và thao tác trước khi lỗi xảy ra để admin kiểm tra nhanh hơn.</p>
        </div>
        <div id="du-lieu-ca-nhan" className="surface scroll-mt-28 rounded-2xl p-5">
          <ShieldCheck className="size-5 text-accent" aria-hidden="true" />
          <h2 className="mt-3 font-semibold">Dữ liệu cá nhân</h2>
          <p className="mt-2 text-sm leading-6 text-ink-soft">
            Gửi email để yêu cầu xem, sửa hoặc xóa dữ liệu của bạn hoặc của người bạn đại diện. Xem{" "}
            <Link href="/privacy#quyen-du-lieu" className="font-semibold text-accent-strong">cách gửi yêu cầu</Link>.
          </p>
        </div>
      </section>

      <section className="surface rounded-2xl p-5">
        <h2 className="text-lg font-semibold">Trước khi gửi yêu cầu</h2>
        <ul className="mt-3 grid gap-2 text-sm leading-6 text-ink-soft">
          <li>Kiểm tra trang <Link href="/status" className="font-semibold text-accent-strong">Trạng thái hệ thống</Link> nếu trang không phản hồi.</li>
          <li>Không gửi mật khẩu hoặc dữ liệu nhạy cảm trong nội dung hỗ trợ.</li>
          <li>Nếu báo lỗi câu hỏi, hãy gửi tên bài, câu hỏi và lý do bạn nghĩ nội dung cần được xem lại.</li>
        </ul>
      </section>
    </article>
  );
}
