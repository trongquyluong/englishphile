import { notFound } from "next/navigation";
import { MockRoom } from "@/components/contests/MockRoom";
import { returnPath } from "@/lib/auth/return-destination";
import { requireUser } from "@/lib/auth/session";
import { changeMock, getMockLanding, latestMock, MockConflict } from "@/lib/timed-mock/service";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ attempt?: string; mode?: string }>;
};

export default async function MockPage({ params, searchParams }: Props) {
  const { id: slug } = await params;
  const landing = await getMockLanding(slug);
  if (!landing) notFound();
  const query = await searchParams;
  const attempt = typeof query.attempt === "string" && query.attempt.length <= 80 ? query.attempt : undefined;
  const retry = !attempt && query.mode === "retry";
  const user = await requireUser(returnPath(`/contests/${encodeURIComponent(slug)}/mock`, { attempt, mode: retry ? "retry" : undefined }));
  const loaded = attempt ? changeMock(slug, attempt, user.id, { operation: "read" }) : latestMock(slug, user.id);
  const state = await loaded.catch(error => {
    if (error instanceof MockConflict && error.status === 404) notFound();
    throw error;
  });
  const initial = retry && state?.submittedAt ? null : state;
  return <MockRoom key={initial?.id ?? (retry ? "retry" : "landing")} slug={slug} landing={landing} initial={initial} retry={retry} />;
}
