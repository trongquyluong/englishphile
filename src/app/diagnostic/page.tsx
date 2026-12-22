import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { ArrowRight, Sparkles, Target, Timer } from "lucide-react";

import { startDiagnosticAction } from "@/app/diagnostic/actions";
import { LearnerCard } from "@/components/ui/LearnerCard";
import { FormSubmitButton } from "@/components/ui/FormSubmitButton";
import { requireUser } from "@/lib/auth/session";
import { pilotLearnerAllowed } from "@/lib/diagnostic-v2/feature";
import { getLatestDiagnosticAttempt, hasCompletedDiagnostic, isDiagnosticSelectionReady, selectDiagnosticQuestions } from "@/lib/diagnostic";

export const metadata: Metadata = {
  title: "Bài kiểm tra đầu vào",
  description: "Làm bài kiểm tra đầu vào để ước lượng trình độ và nhận gợi ý bài luyện phù hợp trong Gym.",
};

const introCards = [
  {
    title: "Ước lượng trình độ",
    description: "Biết bạn đang ở đâu qua những câu hỏi hiện có.",
    icon: Target,
  },
  {
    title: "Làm một lần khi bắt đầu",
    description: "Không cần chuẩn bị trước; thời gian làm tùy số câu hỏi hiện có.",
    icon: Timer,
  },
  {
    title: "Gợi ý bài luyện",
    description: "Kết quả được dùng để đề xuất bài phù hợp trong Gym.",
    icon: Sparkles,
  },
];

const testSections = [
  {
    title: "Use of English",
    description: "Câu hỏi ngữ pháp, từ vựng và các dạng bài khác tùy nội dung hiện có.",
  },
  {
    title: "Reading",
    description: "Câu hỏi đọc hiểu có thể xuất hiện khi có nội dung phù hợp.",
  },
];

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function DiagnosticPage({ searchParams }: PageProps) {
  const user = await requireUser("/diagnostic");
  const params = await searchParams;
  if (pilotLearnerAllowed(user.id) && params.version !== "1") redirect("/diagnostic/v2");

  const error = typeof params.error === "string" ? params.error : "";

  const [latest, completed] = await Promise.all([
    getLatestDiagnosticAttempt(user.id),
    hasCompletedDiagnostic(user.id),
  ]);

  const isInProgress = latest?.status === "IN_PROGRESS";

  // Diagnostic is onboarding-only: once finished, learners practice in Gym.
  if (completed && !isInProgress) redirect(params.version === "1" ? "/diagnostic/result" : "/gym");

  let canStart = true;
  let searchIncomplete = false;
  if (!isInProgress) {
    const selection = await selectDiagnosticQuestions();
    canStart = isDiagnosticSelectionReady(selection);
    searchIncomplete = selection.searchIncomplete;
  }

  return (
    <div className="grid gap-6">
      {error ? (
        <div role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-sm font-semibold text-danger">
          {error}
        </div>
      ) : null}

      {/* Hero — light mint panel with primary CTA */}
      <section className="page-intro bg-paper px-4 sm:px-6">

        <h1 className="page-title">
          Bài kiểm tra đầu vào
        </h1>

        <p className="page-description">
          Bài kiểm tra đầu vào sử dụng các câu hỏi phù hợp hiện có. Kết quả giúp ước lượng trình độ ban đầu và gợi ý bài
          luyện phù hợp trong Gym.
        </p>

        <p className="mt-2 max-w-2xl text-sm leading-7 text-ink-soft">
          Nội dung và số câu hỏi có thể thay đổi theo ngân hàng đề.
        </p>

        {searchIncomplete ? (
          <p role="status" className="mt-3 max-w-2xl text-sm leading-7 text-ink-soft">
            Hệ thống chưa kiểm tra hết ngân hàng câu hỏi; kết quả tìm kiếm có thể chưa đầy đủ.
          </p>
        ) : null}

        {isInProgress ? (
          <Link href="/diagnostic/start" className="btn btn-primary mt-7">
            Làm tiếp bài đang làm
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        ) : canStart ? (
          <form action={startDiagnosticAction} className="mt-7">
            <FormSubmitButton pendingLabel="Đang tạo bài...">
              Làm bài kiểm tra đầu vào
              <ArrowRight className="size-4" aria-hidden="true" />
            </FormSubmitButton>
          </form>
        ) : (
          <div className="mt-7 grid max-w-xl gap-3">
            <p className="rounded-2xl bg-panel px-4 py-3 text-sm font-semibold text-ink-soft shadow-[inset_0_0_0_1px_var(--line)]">
              Bài kiểm tra đang được chuẩn bị. Trong lúc chờ, bạn có thể vào Gym luyện trước.
            </p>
            <Link href="/gym" className="btn btn-secondary justify-self-start">
              Vào Gym
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        )}
      </section>

      {/* Why take the test */}
      <div className="ruled-list bg-panel">
        {introCards.map(({ title, description, icon: Icon }) => (
          <article key={title} className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 px-4 py-4">
            <Icon className="size-5 text-accent" aria-hidden="true" />
            <h2 className="font-serif text-xl font-semibold">{title}</h2>
            <p className="col-start-2 text-sm leading-6 text-ink-soft">{description}</p>
          </article>
        ))}
      </div>

      {/* What the test covers */}
      <LearnerCard>
        <h2 className="section-title">Nội dung bài kiểm tra</h2>
        <div className="ruled-list mt-4">
          {testSections.map((section) => (
            <div key={section.title} className="py-3">
              <h3 className="font-semibold">{section.title}</h3>
              <p className="mt-1 text-sm leading-6 text-ink-soft">{section.description}</p>
            </div>
          ))}
        </div>
      </LearnerCard>
    </div>
  );
}
