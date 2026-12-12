import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/LegalPage";
import { termsDocument } from "@/lib/legal/terms";

export const metadata: Metadata = {
  title: termsDocument.title,
  description: "Điều khoản sử dụng Englishphile, gồm tài khoản, bài có giới hạn thời gian, điểm số và nội dung.",
};

export default function Page() {
  return <LegalPage document={termsDocument} />;
}
