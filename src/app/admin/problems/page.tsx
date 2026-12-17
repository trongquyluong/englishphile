import Link from "next/link";
import type { ContentStatus, Difficulty, Prisma, SkillType } from "@prisma/client";
import { bulkProblemStatusAction } from "@/app/admin/actions";
import { ContentStatusBadge, DifficultyBadge, SkillBadge } from "@/components/ui/Badges";
import { requireAdmin } from "@/lib/auth/session";
import { contentStatusLabels, contentStatusOrder, difficultyLabels, difficultyOrder, skillLabels, skillOrder } from "@/lib/labels";
import { prisma } from "@/lib/prisma";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function getParam(params: Record<string, string | string[] | undefined>, key: string) {
  const value = params[key];
  return typeof value === "string" ? value : undefined;
}

export default async function AdminProblemsPage({ searchParams }: PageProps) {
  await requireAdmin();
  const params = await searchParams;
  const q = getParam(params, "q");
  const skill = getParam(params, "skill") as SkillType | undefined;
  const difficulty = getParam(params, "difficulty") as Difficulty | undefined;
  const source = getParam(params, "source");
  const status = getParam(params, "contentStatus") as ContentStatus | undefined;
  const message = getParam(params, "message");
  const error = getParam(params, "error");
  const where: Prisma.ProblemWhereInput = {};

  if (skill && skillOrder.includes(skill)) where.skillType = skill;
  if (difficulty && difficultyOrder.includes(difficulty)) where.difficulty = difficulty;
  if (source) where.sourceCollectionId = source;
  if (status && contentStatusOrder.includes(status)) where.contentStatus = status;
  if (q) where.OR = [{ title: { contains: q } }, { slug: { contains: q } }, { statement: { contains: q } }];

  const [problems, sources] = await Promise.all([
    prisma.problem.findMany({
      where,
      include: {
        sourceCollection: true,
        importedBatch: { select: { importType: true, createdAt: true } },
        _count: { select: { questions: true } },
      },
      orderBy: [{ updatedAt: "desc" }],
      take: 150,
    }),
    prisma.sourceCollection.findMany({ orderBy: { name: "asc" } }),
  ]);

  return (
    <div className="grid gap-5">
      <header className="page-intro">
        <h1 className="page-title">Quản lý kho bài</h1>
        <p className="page-description">Tìm, chỉnh sửa và cập nhật trạng thái của bài luyện.</p>
      </header>

      {message ? <p className="rounded-md bg-accent-soft px-3 py-2 text-sm font-medium text-accent-strong">{message}</p> : null}
      {error ? <p className="rounded-md bg-danger-soft px-3 py-2 text-sm font-medium text-danger">{error}</p> : null}

      <form className="form-sheet grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
        <input
          name="q"
          defaultValue={q}
          aria-label="Tên hoặc đường dẫn bài luyện"
          placeholder="Tên hoặc đường dẫn bài luyện"
          className="field min-h-11 w-full min-w-0"
        />
        <select aria-label="Trạng thái nội dung" name="contentStatus" defaultValue={status ?? ""} className="field min-h-11 min-w-0 max-w-full">
          <option value="">Tất cả trạng thái nội dung</option>
          {contentStatusOrder.map((item) => (
            <option key={item} value={item}>
              {contentStatusLabels[item]}
            </option>
          ))}
        </select>
        <select aria-label="Kỹ năng" name="skill" defaultValue={skill ?? ""} className="field min-h-11 min-w-0 max-w-full">
          <option value="">Tất cả kỹ năng</option>
          {skillOrder.map((item) => (
            <option key={item} value={item}>
              {skillLabels[item]}
            </option>
          ))}
        </select>
        <select aria-label="Độ khó" name="difficulty" defaultValue={difficulty ?? ""} className="field min-h-11 min-w-0 max-w-full">
          <option value="">Tất cả độ khó</option>
          {difficultyOrder.map((item) => (
            <option key={item} value={item}>
              {difficultyLabels[item]}
            </option>
          ))}
        </select>
        <select aria-label="Nguồn tài liệu" name="source" defaultValue={source ?? ""} className="field min-h-11 min-w-0 max-w-full">
          <option value="">Tất cả nguồn</option>
          {sources.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        <button type="submit" className="btn btn-primary">
          Lọc
        </button>
      </form>

      <form action={bulkProblemStatusAction} className="ruled-list min-w-0 bg-panel">
        <div className="flex flex-col gap-3 border-b border-line px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-semibold">Danh sách bài luyện</h2>
            <p className="mt-1 text-sm text-ink-soft">Chọn nhiều bài để cập nhật hàng loạt.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <select aria-label="Trạng thái áp dụng cho các bài đã chọn" name="bulkStatus" defaultValue="PUBLISHED" className="field min-h-11 min-w-0 max-w-full">
              <option value="PUBLISHED">Xuất bản bài đã chọn</option>
              <option value="ARCHIVED">Lưu trữ bài đã chọn</option>
              <option value="NEEDS_REVIEW">Chuyển sang cần duyệt</option>
              <option value="DRAFT">Chuyển về bản nháp</option>
            </select>
            <button type="submit" className="min-h-10 rounded-md bg-foreground px-4 text-sm font-semibold text-background">
              Cập nhật hàng loạt
            </button>
          </div>
        </div>
        <div className="divide-y divide-line">
          {problems.map((problem) => (
            <div key={problem.id} className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-2 px-4 py-4 sm:px-5 xl:grid-cols-[auto_minmax(0,1fr)_minmax(12rem,0.55fr)_minmax(8rem,auto)] xl:items-center">
              <label className="relative flex size-11 items-center justify-center">
                <input type="checkbox" name="problemId" value={problem.id} className="size-4 accent-[var(--accent)]" />
                <span className="sr-only">Chọn {problem.title}</span>
              </label>
              <div className="min-w-0 self-center wrap-anywhere">
                <Link href={`/admin/problems/${problem.id}`} className="font-semibold hover:text-accent-strong hover:underline">
                  {problem.title}
                </Link>
                <p className="mt-1 text-xs text-ink-soft">{problem.slug}</p>
                {problem.importedBatch ? (
                  <p className="mt-1 text-xs text-ink-soft">Import {problem.importedBatch.importType} Â· {problem.importedBatch.createdAt.toLocaleDateString("vi-VN")}</p>
                ) : null}
              </div>
              <div className="col-start-2 flex min-w-0 flex-wrap items-center gap-1.5 xl:col-start-auto">
                <ContentStatusBadge status={problem.contentStatus} />
                <SkillBadge skill={problem.skillType} />
                <DifficultyBadge difficulty={problem.difficulty} />
                <span className="tabular-nums text-sm text-ink-soft">{problem._count.questions} câu</span>
              </div>
              <div className="col-start-2 flex min-w-0 flex-wrap gap-x-3 gap-y-2 xl:col-start-auto">
                <Link href={`/admin/problems/${problem.id}/edit`} className="text-sm font-semibold text-accent-strong">
                  Chỉnh sửa
                </Link>
                <Link href={`/admin/problems/${problem.id}/preview`} className="text-sm font-semibold text-accent-strong">
                  Xem trước
                </Link>
              </div>
            </div>
          ))}
          {!problems.length ? <p className="p-5 text-sm text-ink-soft">Không tìm thấy bài luyện phù hợp.</p> : null}
        </div>
      </form>
    </div>
  );
}
