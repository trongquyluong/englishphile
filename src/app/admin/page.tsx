import Link from "next/link";
import type { ContentStatus } from "@prisma/client";
import {
  Bell,
  ChartNoAxesCombined,
  BookOpenCheck,
  FileArchive,
  FileJson,
  FileSpreadsheet,
  FileText,
  Headphones,
  ListChecks,
  Medal,
  Rocket,
  ShieldCheck,
  Tags,
  TestTube2,
} from "lucide-react";
import { ContentStatusBadge, DifficultyBadge, SkillBadge } from "@/components/ui/Badges";
import { requireAdmin } from "@/lib/auth/session";
import { decideListeningReviewFeature } from "@/lib/listening-review/feature";
import { prisma } from "@/lib/prisma";

type LifecycleCard = [string, number, ContentStatus];

const adminActions = [
  { label: "Nhập JSON", icon: FileJson, href: "/admin/import" },
  { label: "Nhập CSV", icon: FileSpreadsheet, href: "/admin/import" },
  { label: "Gói nội dung", icon: FileArchive, href: "/admin/content-packs" },
  { label: "Kiểm tra chất lượng", icon: ShieldCheck, href: "/admin/content-qa" },
  { label: "Duyệt nội dung", icon: ListChecks, href: "/admin/review" },
  { label: "Tạo contest", icon: TestTube2, href: "/admin/contests-builder/new" },
  { label: "Kiểm tra trước beta", icon: Rocket, href: "/admin/beta-checklist" },
];

const adminCards = [
  { label: "Thống kê", description: "Theo dõi đăng ký, lượt học đã lưu và lưu lượng truy cập.", href: "/admin/analytics", icon: ChartNoAxesCombined },
  { label: "Nhập dữ liệu", description: "Kiểm tra trước khi nhập và xem lại các lượt nhập JSON hoặc CSV.", href: "/admin/import", icon: FileArchive },
  { label: "Gói dữ liệu", description: "Quản lý các gói nội dung và xem nguồn của từng lượt nhập.", href: "/admin/content-packs", icon: FileArchive },
  { label: "Kiểm tra chất lượng", description: "Kiểm tra lỗi trước khi xuất bản bài hợp lệ.", href: "/admin/content-qa", icon: ShieldCheck },
  { label: "Duyệt nội dung", description: "Duyệt bản nháp và nội dung chờ kiểm tra.", href: "/admin/review", icon: ListChecks },
  { label: "Quản lý kho bài", description: "Chỉnh sửa, xuất bản và lưu trữ bài luyện.", href: "/admin/problems", icon: BookOpenCheck },
  { label: "Nguồn tài liệu", description: "Xem bộ tài liệu gốc và các bài liên quan.", href: "/admin/sources", icon: FileText },
  { label: "Chủ đề", description: "Quản lý chủ đề, nhóm chủ đề và các bài liên quan.", href: "/admin/topics", icon: Tags },
  { label: "Soạn đề Contests", description: "Tạo contest với phần thi tùy chỉnh, hỗ trợ Listening.", href: "/admin/contests-builder", icon: Medal },
  { label: "Thông báo", description: "Soạn bản nháp, hẹn giờ đăng và ẩn thông báo cập nhật.", href: "/admin/notifications", icon: Bell },
  { label: "Kho câu hỏi đầu vào", description: "Theo dõi các câu dùng để đánh giá đầu vào.", href: "/admin/diagnostic", icon: TestTube2 },
  { label: "Kiểm tra trước beta", description: "Kiểm tra cấu hình, bản sao lưu, nội dung và trang pháp lý.", href: "/admin/beta-checklist", icon: Rocket },
];

export default async function AdminPage() {
  await requireAdmin();
  const listeningReviewEnabled = decideListeningReviewFeature(process.env).enabled;

  const [
    users,
    problems,
    questions,
    submissions,
    sourceCollections,
    imports,
    contentPacks,
    lifecycleCounts,
    recentImports,
    bank,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.problem.count(),
    prisma.question.count(),
    prisma.submission.count(),
    prisma.sourceCollection.count(),
    prisma.importBatch.count(),
    prisma.contentPack.count(),
    Promise.all([
      prisma.problem.count({ where: { contentStatus: "NEEDS_REVIEW" } }),
      prisma.problem.count({ where: { contentStatus: "DRAFT" } }),
      prisma.problem.count({ where: { contentStatus: "PUBLISHED" } }),
      prisma.problem.count({ where: { contentStatus: "ARCHIVED" } }),
    ]),
    prisma.importBatch.findMany({
      include: { sourceCollection: true },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.problem.findMany({
      include: { sourceCollection: true, _count: { select: { questions: true } } },
      orderBy: { orderIndex: "asc" },
      take: 50,
    }),
  ]);

  return (
    <div className="grid gap-5">
      <header className="page-intro">
        <h1 className="page-title">Quản lý nội dung</h1>
        <p className="mt-2 text-sm text-ink-soft">Theo dõi kho bài, nội dung chờ duyệt và các lượt nhập gần đây.</p>
      </header>

      <section aria-label="Số liệu quản trị" className="grid grid-cols-2 gap-x-3 border-y border-line bg-paper sm:grid-cols-4 xl:grid-cols-7">
        {[
          ["Tài khoản", users],
          ["Bài luyện", problems],
          ["Câu hỏi", questions],
          ["Lượt nộp", submissions],
          ["Nguồn tài liệu", sourceCollections],
          ["Lượt nhập", imports],
          ["Gói nội dung", contentPacks],
        ].map(([label, value]) => (
          <div key={label} className="min-w-0 border-b border-line px-3 py-3">
            <p className="mt-1 text-sm font-medium text-ink-soft">{label}</p>
            <p className="tabular-nums mt-1 font-serif text-3xl font-semibold">{value}</p>
          </div>
        ))}
      </section>

      <section className="grid grid-cols-2 gap-x-4 border-y border-line sm:grid-cols-4">
        {([
          ["Bài cần duyệt", lifecycleCounts[0], "NEEDS_REVIEW" as const],
          ["Bài nháp", lifecycleCounts[1], "DRAFT" as const],
          ["Bài đã đăng", lifecycleCounts[2], "PUBLISHED" as const],
          ["Bài lưu trữ", lifecycleCounts[3], "ARCHIVED" as const],
        ] satisfies LifecycleCard[]).map(([label, value, status]) => (
          <div key={label} className="min-w-0 border-b border-line px-3 py-3">
            <ContentStatusBadge status={status} />
            <p className="mt-1 text-sm font-medium text-ink-soft">{label}</p>
            <p className="tabular-nums mt-1 font-serif text-3xl font-semibold">{value}</p>
          </div>
        ))}
      </section>

      <section className="min-w-0 border-t border-line pt-4">
        <h2 className="text-lg font-semibold">Khu vực quản trị</h2>
        <div className="ruled-list mt-3 grid">
          {(listeningReviewEnabled ? [
            ...adminCards,
            {
              label: "Bàn duyệt Listening",
              description: "Duyệt tám câu hỏi và kiểm chứng ma trận phân phối bằng bằng chứng riêng tư.",
              href: "/admin/listening-review",
              icon: Headphones,
            },
          ] : adminCards).map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.href + card.label}
                href={card.href}
                className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 px-2 py-3 hover:bg-panel-muted"
              >
                <Icon className="size-5 text-accent" aria-hidden="true" />
                <h3 className="text-sm font-semibold">{card.label}</h3>
                <p className="col-start-2 text-sm leading-6 text-ink-soft">{card.description}</p>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="min-w-0 border-t border-line pt-4">
        <h2 className="section-title">Thao tác nội dung</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {adminActions.map((action) => {
            const Icon = action.icon;
            const className =
              "inline-flex min-h-10 items-center gap-2 rounded-md bg-panel-muted px-3 text-sm font-semibold text-ink-soft";
            return action.href ? (
              <Link key={action.label} href={action.href} className={className}>
                <Icon className="size-4" aria-hidden="true" />
                {action.label}
              </Link>
            ) : (
              <button key={action.label} type="button" className={className} disabled>
                <Icon className="size-4" aria-hidden="true" />
                {action.label}
              </button>
            );
          })}
        </div>
      </section>

      <section className="min-w-0 border-t border-line pt-4">
        <h2 className="section-title">Lượt nhập gần đây</h2>
        <div className="mt-4 grid gap-2">
          {recentImports.length ? (
            recentImports.map((batch) => (
              <Link key={batch.id} href="/admin/import" className="rounded-md bg-panel px-3 py-2 text-sm shadow-[inset_0_0_0_1px_var(--line)]">
                <span className="font-semibold">{batch.importType}</span>
                <span className="text-ink-soft"> Â· {batch.sourceCollection?.name ?? "Nhiá»u nguá»“n"} Â· {batch.createdAt.toLocaleString("vi-VN")}</span>
              </Link>
            ))
          ) : (
            <p className="rounded-md bg-panel-muted p-3 text-sm text-ink-soft">Chưa có lượt nhập dữ liệu.</p>
          )}
        </div>
      </section>

      <section className="ruled-list min-w-0 bg-panel">
        <div className="border-b border-line px-5 py-4">
          <h2 className="section-title">Bài trong kho</h2>
        </div>
        <div className="divide-y divide-line">
          {bank.map((problem) => (
            <div
              key={problem.id}
              className="grid gap-3 px-5 py-4 lg:grid-cols-[1fr_130px_150px_110px_120px_1fr] lg:items-center"
            >
              <div>
                <Link href={`/admin/problems/${problem.id}`} className="font-semibold hover:text-accent-strong">
                  {problem.title}
                </Link>
                <p className="mt-1 text-xs text-ink-soft">{problem._count.questions} câu</p>
              </div>
              <ContentStatusBadge status={problem.contentStatus} />
              <SkillBadge skill={problem.skillType} />
              <DifficultyBadge difficulty={problem.difficulty} />
              <span className="text-sm text-ink-soft">{problem.questionType}</span>
              <span className="text-sm text-ink-soft">{problem.sourceCollection?.name ?? "Nhập thủ công"}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
