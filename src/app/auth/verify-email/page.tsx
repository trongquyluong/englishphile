import type { Metadata } from "next";
import { VerifyEmailClient } from "@/components/auth/VerifyEmailClient";
import { isAuthEmailFlowsEnabled } from "@/lib/auth/policy";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Xác minh email",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function VerifyEmailPage() {
  return (
    <div className="flex min-h-[calc(100vh-8rem)] items-center py-8">
      <VerifyEmailClient enabled={isAuthEmailFlowsEnabled()} />
    </div>
  );
}
