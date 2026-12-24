import type { Metadata } from "next";
import { MistakeDrill } from "@/components/mistakes/MistakeDrill";
import { MistakeSignIn } from "@/components/mistakes/MistakeSignIn";
import { getCurrentUser } from "@/lib/auth/session";
import { drillFilters } from "@/lib/mistakes/contracts";

export const metadata: Metadata = { title: "Ôn lại câu sai", robots: { index: false, follow: false } };

export default async function MistakeDrillPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [user, search] = await Promise.all([getCurrentUser(), searchParams]);
  const parsed = drillFilters.safeParse({ category: search.category, level: search.level });
  const filters = parsed.success ? parsed.data : {};
  if (!user) return <MistakeSignIn next="/mistakes/drill" />;
  return <MistakeDrill key={JSON.stringify(filters)} category={filters.category} level={filters.level} />;
}
