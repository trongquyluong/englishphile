import Link from "next/link";
import { GymCatalog } from "@/components/gym/GymCatalog";
import { getCurrentUser } from "@/lib/auth/session";
import { hasCompletedDiagnostic } from "@/lib/diagnostic";
import { catalogSelection, type CatalogParams } from "@/lib/gym/catalog";
import { getProblemCatalog } from "@/lib/gym/catalog.server";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";

import { gymCatalogMetadata } from "@/lib/gym/catalog-metadata";

export async function generateMetadata({ searchParams }: { searchParams: Promise<CatalogParams> }) {
  return gymCatalogMetadata("/gym/reading", "Luyện đọc hiểu", "Luyện đọc hiểu tiếng Anh theo cấp học và dạng đề, từ xác định ý chính đến suy luận.", await searchParams);
}

export default async function GymReadingPage({ searchParams }: { searchParams?: Promise<CatalogParams> } = {}) {
  const listeningEnabled = isListeningLearnerEnabled();
  const [params, user] = await Promise.all([searchParams, getCurrentUser()]);
  const filters = catalogSelection(params ?? {});
  const [catalog, diagnosticCompleted] = await Promise.all([
    getProblemCatalog(["READING"], listeningEnabled, filters, user?.id),
    user ? hasCompletedDiagnostic(user.id) : false,
  ]);
  return <GymCatalog title="Luyện đọc hiểu" base="/gym/reading" catalog={catalog} shortcut={!diagnosticCompleted ? (
    <Link href="/diagnostic" prefetch={false} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-strong hover:underline">
      Kiểm tra trình độ
    </Link>
  ) : null} />;
}
