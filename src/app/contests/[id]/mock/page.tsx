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
  try {
    const state = attempt ? await changeMock(slug, attempt, user.id, { operation: "read" }) : await latestMock(slug, user.id);
    return <MockRoom slug={slug} landing={landing} initial={state} />;
  } catch (error) {
    if (error instanceof MockConflict && error.status === 404) notFound();
    throw error;
  }
}
