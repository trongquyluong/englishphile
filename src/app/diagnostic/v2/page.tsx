import Link from "next/link";
import { notFound } from "next/navigation";
import { ResultCards } from "@/components/diagnostic-v2/ResultCards";
import { requireUser } from "@/lib/auth/session";
import { diagnosticV2Enabled, pilotLearnerAllowed } from "@/lib/diagnostic-v2/feature";
import { getLatestLearnerDiagnosticResult } from "@/lib/diagnostic";

export const metadata = { title: "Xếp lớp tiếng Anh · Pilot V2" };
export const dynamic = "force-dynamic";

export default async function Page() {
  if (!diagnosticV2Enabled()) notFound();
  const user = await requireUser("/diagnostic/v2");
  if (!pilotLearnerAllowed(user.id)) notFound();
  const legacy = await getLatestLearnerDiagnosticResult(user.id);
  return <div className="grid gap-6">
    <header className="surface-mint rounded-3xl p-6 sm:p-10">
      <p className="text-sm font-semibold text-accent">Thử nghiệm có giới hạn</p>
      <h1 className="mt-2 font-serif text-4xl font-semibold">Xếp lớp tiếng Anh</h1>
      <p className="mt-3 max-w-2xl leading-7 text-ink-soft">Làm từng kỹ năng để tìm bài luyện phù hợp. Kết quả là ước lượng trong phạm vi đã kiểm tra của từng kỹ năng. Bạn có thể lưu rồi quay lại khi thuận tiện.</p>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-soft">Use of English bổ trợ việc chọn bài luyện từ vựng và ngữ pháp trong Gym. Bốn kỹ năng được xếp riêng.</p>
    </header>
    <ResultCards userId={user.id} />
    <div className="flex flex-wrap gap-3">
      <Link href="/gym" className="btn btn-primary">Vào Gym</Link>
      <Link className="btn btn-secondary" href="/diagnostic?version=1">Mở bài đầu vào · Phiên bản cũ</Link>
      {legacy ? <Link className="btn btn-secondary" href={`/diagnostic/result?attempt=${legacy.id}`}>Xem kết quả · Phiên bản cũ</Link> : null}
    </div>
  </div>;
}
