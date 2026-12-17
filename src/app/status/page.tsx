import type { Metadata } from "next";
import { Activity, Database } from "lucide-react";
import { PageIntro } from "@/components/ui/PageIntro";
import { checkHealth } from "@/lib/health";

export const metadata: Metadata = {
  title: "Trạng thái hệ thống",
  description: "Theo dõi trạng thái hoạt động của Englishphile.",
};

export default async function StatusPage() {
  const health = await checkHealth();
  return (
    <div className="mx-auto grid w-full max-w-3xl gap-6">
      <PageIntro title="Trạng thái Englishphile" description="Xem kết quả kiểm tra gần nhất của ứng dụng và cơ sở dữ liệu." />
      <dl className="ruled-list bg-panel">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5">
          <dt className="flex items-center gap-2 font-semibold"><Activity className="size-5 text-accent" aria-hidden="true" />Ứng dụng</dt>
          <dd className={health.ok ? "text-success" : "text-warning"}>{health.ok ? "Đang hoạt động" : "Cần kiểm tra"}</dd>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5">
          <dt className="flex items-center gap-2 font-semibold"><Database className="size-5 text-accent" aria-hidden="true" />Cơ sở dữ liệu</dt>
          <dd className={health.database === "connected" ? "text-success" : "text-warning"}>{health.database === "connected" ? "Đã kết nối" : "Mất kết nối"}</dd>
        </div>
      </dl>
      <p className="text-sm leading-6 text-ink-soft">
        Kiểm tra lần cuối <time className="font-semibold tabular-nums" dateTime={health.timestamp}>
          {new Date(health.timestamp).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}
        </time> (giờ Việt Nam).
        {health.version ? <span className="block">Phiên bản: {health.version}</span> : null}
      </p>
    </div>
  );
}
