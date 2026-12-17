import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireAdmin } from "@/lib/auth/session";
import { NewContestForm } from "@/app/admin/contests-builder/new/NewContestForm";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function NewContestBuilderPage({ searchParams }: PageProps) {
  await requireAdmin();
  const query = await searchParams;
  const error = typeof query.error === "string" ? query.error : "";

  return (
    <div className="grid min-w-0 grid-cols-1 gap-5">
      <div className="flex items-center gap-3">
        <Link href="/admin/contests-builder" className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-panel-muted px-3 text-sm font-semibold">
          <ChevronLeft className="size-4" aria-hidden="true" />
          Quay lại
        </Link>
      </div>

      <div>
        <h1 className="page-title">Tạo đề mới</h1>
        <p className="mt-2 text-sm text-ink-soft">Điền thông tin cơ bản, sau đó thêm phần thi và nhập câu hỏi ở bước tiếp theo.</p>
      </div>

      {error ? (
        <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-semibold text-danger">{error}</p>
      ) : null}

      <section className="form-sheet p-4 sm:p-6">
        <NewContestForm />
      </section>
    </div>
  );
}
