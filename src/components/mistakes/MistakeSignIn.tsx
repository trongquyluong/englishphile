import Link from "next/link";

export function MistakeSignIn({ next }: { next: string }) {
  return <section className="mx-auto grid w-full max-w-2xl gap-4 px-2 py-8 sm:py-14">
    <h1 className="page-title">Sổ lỗi sai</h1>
    <p className="max-w-prose text-ink-soft">Đăng nhập để xem các câu đã lưu và ôn lại những câu đến hạn.</p>
    <Link className="btn btn-primary justify-self-start" href={"/auth/sign-in?next=" + encodeURIComponent(next)}>Đăng nhập</Link>
  </section>;
}
