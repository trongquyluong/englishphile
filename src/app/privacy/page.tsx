import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/LegalPage";
import { privacyDocument } from "@/lib/legal/privacy";

export const metadata: Metadata = {
  title: privacyDocument.title,
  description: "Cách Englishphile xử lý dữ liệu tài khoản, bài làm và yêu cầu về dữ liệu cá nhân.",
};

export default function Page() {
  return <LegalPage document={privacyDocument} version="1.0" effectiveDate={process.env.PRIVACY_EFFECTIVE_DATE} />;
}
