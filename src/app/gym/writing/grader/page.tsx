import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft, AlertTriangle } from "lucide-react";
import { WritingGraderForm } from "@/components/writing/WritingGraderForm";
import { isWritingGraderEnabled, writingGraderV2Enabled } from "@/lib/ai/writing-grader";
import { getCurrentUser } from "@/lib/auth/session";
import { getWritingPromptBySlug, toPublicWritingPrompt } from "@/lib/writing-prompts";
import { getWritingQuotaStatus } from "@/lib/security/writing-quota";
import { deriveWritingDraftKey } from "@/lib/security/writing-draft-key";
import { getLatestWritingReview } from "@/lib/writing-review";

export const metadata: Metadata = {
  title: "Làm đề Writing",
  description: "Viết bài theo đề đã chọn, sau đó nhận nhận xét theo tiêu chí chuyên Anh.",
};

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const rubricItems = [
  { label: "Nội dung", maxScore: 9, description: "Bám sát đề, trả lời đủ các vế, ý rõ và có dẫn chứng." },
  { label: "Bố cục", maxScore: 9, description: "Mạch ý rõ ràng, tổ chức phù hợp với dạng bài, liên kết tự nhiên." },
  { label: "Ngôn ngữ", maxScore: 9, description: "Từ vựng và ngữ pháp chính xác, diễn đạt phù hợp với đề." },
  { label: "Chính tả & trình bày", maxScore: 3, description: "Chính tả, dấu câu, viết hoa và kỷ luật số từ." },
];

export default async function WritingGraderPage({ searchParams }: PageProps) {
  const [user, params] = await Promise.all([getCurrentUser(), searchParams]);
  const taskBasedGrading = writingGraderV2Enabled();
  const submissionId = typeof params.writingSubmission === "string" ? params.writingSubmission : undefined;
  const promptSlug = typeof params.prompt === "string" ? params.prompt : "";

  const promptData = promptSlug ? getWritingPromptBySlug(promptSlug) : null;

  const rubric = promptData && "rubric" in promptData && typeof promptData.rubric === "string" ? promptData.rubric : undefined;
  const enabled = isWritingGraderEnabled() && (!rubric || taskBasedGrading);
  const [usage, initialReview] =
    user && promptData
      ? await Promise.all([
          enabled || !rubric ? getWritingQuotaStatus(user.id) : null,
          submissionId ? getLatestWritingReview(user.id, promptData.slug, rubric, submissionId) :
            rubric ? getLatestWritingReview(user.id, promptData.slug, rubric) : getLatestWritingReview(user.id, promptData.slug),
        ])
      : [null, null];
  if (submissionId && !initialReview) notFound();

  return (
    <div className="mx-auto grid w-full max-w-3xl gap-6">
      <Link
        href="/gym/writing"
        className="inline-flex min-h-11 items-center gap-1.5 justify-self-start text-sm font-semibold text-ink-soft transition-colors duration-150 hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Quay lại Gym Writing
      </Link>

      <header className="grid gap-2">
        <p className="text-sm font-semibold text-accent">Gym / Writing</p>
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-balance md:text-4xl">{promptData?.title ?? "Làm đề Writing"}</h1>
        {promptData?.level ? <p className="text-sm text-ink-soft">{promptData.level} · {promptData.formatLabel}</p> : null}
      </header>

      {!promptData ? (
        <section className="surface rounded-3xl p-6">
          <div className="flex items-start gap-4">
            <AlertTriangle className="size-5 shrink-0 text-warning" aria-hidden="true" />
            <div>
              <h2 className="font-semibold">Không tìm thấy đề bài</h2>
              <p className="mt-1 text-sm text-ink-soft">
                Vui lòng chọn một đề viết từ <Link href="/gym/writing" className="text-accent-strong hover:underline">Gym Writing</Link>.
              </p>
            </div>
          </div>
        </section>
      ) : (
        <>
          {!rubric ? <section className="surface rounded-3xl p-6">
            <h2 className="text-lg font-semibold">Thang điểm 30 theo tiêu chí chuyên Anh</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {rubricItems.map((item) => (
                <div key={item.label} className="rounded-2xl bg-panel-muted p-4">
                  <p className="text-sm font-semibold">
                    {item.label} <span className="tabular-nums font-medium text-ink-soft">/{item.maxScore}</span>
                  </p>
                  <p className="mt-1.5 text-sm leading-6 text-ink-soft">{item.description}</p>
                </div>
              ))}
            </div>
          </section> : null}

          <WritingGraderForm
            key={submissionId ? promptData.slug + ":" + submissionId : promptData.slug}
            enabled={enabled}
            canSaveWithoutGrading={Boolean(rubric)}
            taskBasedGrading={Boolean(rubric) || taskBasedGrading}
            isAuthenticated={Boolean(user)}
            prompt={rubric ? toPublicWritingPrompt(promptData) : promptData}
            quota={usage}
            initialReview={initialReview}
            draftKey={
              user ? deriveWritingDraftKey(user.id, promptData.slug) : null
            }
          />
        </>
      )}
    </div>
  );
}
