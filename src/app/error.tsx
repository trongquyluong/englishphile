"use client";

import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { UtilityPage } from "@/components/ui/UtilityPage";

type ErrorPageProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function ErrorPage({ error, reset }: ErrorPageProps) {
  return <UtilityPage icon={<TriangleAlert />} title="Chưa tải được trang" actions={
    <>
      <button type="button" onClick={reset} className="btn btn-primary">Thử tải lại</button>
      <Link href="/contact" className="btn btn-secondary">Liên hệ hỗ trợ</Link>
      <Link href="/" className="btn btn-ghost">Về trang chủ</Link>
    </>
  }>
    <p>Nếu lỗi lặp lại, hãy ghi lại thời điểm để gửi cho người điều hành.</p>
    {error.digest ? <p className="mt-2 font-mono text-sm">Mã lỗi: {error.digest}</p> : null}
  </UtilityPage>;
}
