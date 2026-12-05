import type { Metadata } from "next";
import { AuthFlowsPausedNotice } from "@/components/auth/AuthFlowsPausedNotice";
import { SignUpEmailForm } from "@/components/auth/SignUpEmailForm";
import { isAuthEmailFlowsEnabled } from "@/lib/auth/policy";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Đăng ký",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function SignUpPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const error = typeof params.error === "string" ? params.error : undefined;

  if (!isAuthEmailFlowsEnabled()) {
    return (
      <div className="flex min-h-[calc(100vh-8rem)] items-center py-8">
        <AuthFlowsPausedNotice title="Đăng ký tạm ngưng" />
      </div>
    );
  }

  return (
    <div className="flex min-h-[calc(100vh-8rem)] items-center py-8">
      <SignUpEmailForm
        next={typeof params.next === "string" ? params.next : undefined}
        initialError={error}
      />
    </div>
  );
}
