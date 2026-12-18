import { UserRound } from "lucide-react";
import { updateProfileAction } from "@/app/profile/actions";
import { ExistingEmailVerifyCard } from "@/components/auth/ExistingEmailVerifyCard";
import { StreakCard } from "@/components/streak/StreakCard";
import { FormSubmitButton } from "@/components/ui/FormSubmitButton";
import { isAuthEmailFlowsEnabled, maskEmail } from "@/lib/auth/policy";
import { requireUser } from "@/lib/auth/session";
import { leaderboardNamePattern } from "@/lib/leaderboard-name";
import { prisma } from "@/lib/prisma";
import { getUserStreakSummary } from "@/lib/streak/service";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function fieldClass() {
  return "field min-h-11 w-full min-w-0";
}

export default async function ProfilePage({ searchParams }: PageProps) {
  const user = await requireUser();
  const params = await searchParams;
  const message = typeof params.message === "string" ? params.message : undefined;
  const error = typeof params.error === "string" ? params.error : undefined;
  const [profile, streak] = await Promise.all([
    prisma.userProfile.findUnique({ where: { userId: user.id } }),
    getUserStreakSummary(user.id, 52 * 7),
  ]);

  return (
    <div className="mx-auto grid max-w-3xl gap-6">
      <header className="page-intro">
        <div className="flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-xl bg-foreground text-background">
            <UserRound className="size-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-accent">Tài khoản</p>
            <h1 className="page-title">Hồ sơ học viên</h1>
          </div>
        </div>
        <p className="mt-3 text-sm leading-6 text-ink-soft">
          Hồ sơ lưu thông tin tài khoản và mục tiêu luyện tập của bạn.
        </p>
      </header>

      {message ? <p role="status" className="rounded-lg bg-accent-soft px-3 py-2 text-sm font-semibold text-accent-strong">{message}</p> : null}
      {error ? <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm font-semibold text-danger">{error}</p> : null}

      <ExistingEmailVerifyCard
        emailVerifiedAtIso={user.emailVerifiedAt ? user.emailVerifiedAt.toISOString() : null}
        maskedEmail={maskEmail(user.email)}
        emailFlowsEnabled={isAuthEmailFlowsEnabled()}
      />

      <StreakCard summary={streak} weeks={52} />

      <form action={updateProfileAction} className="form-sheet grid gap-5 p-4 sm:p-6">
        <h2 className="section-title">Thông tin hồ sơ</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-semibold">
            Tên người dùng
            <input name="username" required defaultValue={user.username ?? ""} className={fieldClass()} />
          </label>
          <label className="grid gap-1.5 text-sm font-semibold">
            Email
            <input value={user.email} disabled className={`${fieldClass()} text-ink-soft`} />
          </label>
        </div>

        <div className="grid gap-1.5">
          <label htmlFor="leaderboard-name" className="text-sm font-semibold">Biệt danh trên bảng xếp hạng (không bắt buộc)</label>
          <p id="leaderboard-name-hint" className="text-sm leading-6 text-ink-soft">
            Biệt danh xuất hiện công khai bên cạnh kết quả thi, kể cả các lượt đã nộp.
            Chọn 3–32 chữ cái thường a–z, chữ số hoặc dấu gạch dưới. Tránh dùng tên thật hoặc thông tin nhận diện.
            Xóa biệt danh và lưu để hiện “Học viên ẩn danh”.
          </p>
          <input id="leaderboard-name" name="leaderboardName" pattern={leaderboardNamePattern}
            maxLength={32} defaultValue={profile?.leaderboardName ?? ""} aria-describedby="leaderboard-name-hint"
            autoComplete="off" spellCheck={false} className={fieldClass()} />
        </div>

        <label className="grid gap-1.5 text-sm font-semibold">
          Họ và tên
          <input name="fullName" required defaultValue={user.fullName ?? user.displayName} className={fieldClass()} />
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-semibold">
            Trường
            <input name="school" defaultValue={profile?.school ?? ""} className={fieldClass()} />
          </label>
          <label className="grid gap-1.5 text-sm font-semibold">
            Tỉnh / thành phố
            <input name="province" defaultValue={profile?.province ?? ""} className={fieldClass()} />
          </label>
        </div>

        <label className="grid gap-1.5 text-sm font-semibold">
          Mục tiêu thi
          <input name="targetExam" defaultValue={profile?.targetExam ?? ""} className={fieldClass()} placeholder="VD: Chuyên Anh, HSG tỉnh, IELTS nền tảng..." />
        </label>

        <label className="grid gap-1.5 text-sm font-semibold">
          Giới thiệu
          <textarea name="bio" defaultValue={profile?.bio ?? ""} className="min-h-28 rounded-lg bg-panel p-3 text-sm leading-6 shadow-[inset_0_0_0_1px_var(--line-strong)] focus-visible:outline-2" />
        </label>

        <FormSubmitButton pendingLabel="Đang lưu hồ sơ...">Lưu hồ sơ</FormSubmitButton>
      </form>
    </div>
  );
}
