import { notFound } from "next/navigation";
import { MockRoom } from "@/components/contests/MockRoom";
import { returnPath } from "@/lib/auth/return-destination";
import { requireUser } from "@/lib/auth/session";
import { changeMock, getMockLanding, latestMock, MockConflict } from "@/lib/timed-mock/service";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ attempt?: string }>;
};

export default async function MockPage({ params, searchParams }: Props) {
  const { id: slug } = await params;
  const landing = await getMockLanding(slug);
  if (!landing) notFound();
  const query = await searchParams;
  const attempt = typeof query.attempt === "string" && query.attempt.length <= 80 ? query.attempt : undefined;
  const user = await requireUser(returnPath(`/contests/${encodeURIComponent(slug)}/mock`, { attempt }));
  const loaded = attempt ? changeMock(slug, attempt, user.id, { operation: "read" }) : latestMock(slug, user.id);
  const state = await loaded.catch(error => {
    if (error instanceof MockConflict && error.status === 404) notFound();
    throw error;
  });
  return <MockRoom slug={slug} landing={landing} initial={state} />;
}
