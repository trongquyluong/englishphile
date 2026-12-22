import type { Metadata } from "next";
import { AuthFlowsPausedNotice } from "@/components/auth/AuthFlowsPausedNotice";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import { isAuthEmailFlowsEnabled } from "@/lib/auth/policy";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Quên mật khẩu",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function ForgotPasswordPage() {
  if (!isAuthEmailFlowsEnabled()) {
    return (
      <div className="flex min-h-[calc(100vh-8rem)] items-center py-8">
        <AuthFlowsPausedNotice title="Quên mật khẩu tạm ngưng" />
      </div>
    );
  }

  return (
    <div className="flex min-h-[calc(100vh-8rem)] items-center py-8">
      <ForgotPasswordForm />
    </div>
  );
}
