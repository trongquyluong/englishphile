import { notFound } from "next/navigation";
import { MockRoom } from "@/components/contests/MockRoom";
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
  const user = await requireUser(`/contests/${slug}/mock`);
  const { attempt } = await searchParams;
  const loaded = attempt ? changeMock(slug, attempt, user.id, { operation: "read" }) : latestMock(slug, user.id);
  const state = await loaded.catch(error => {
    if (error instanceof MockConflict && error.status === 404) notFound();
    throw error;
  });
  return <MockRoom slug={slug} landing={landing} initial={state} />;
}
