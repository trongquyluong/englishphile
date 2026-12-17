import { publicMetadata } from "@/lib/site-indexing";
import { LegalPage } from "@/components/legal/LegalPage";
import { privacyDocument } from "@/lib/legal/privacy";

export const metadata = publicMetadata("/privacy", privacyDocument.title, "Cách Englishphile xử lý dữ liệu tài khoản, bài làm và yêu cầu về dữ liệu cá nhân.");

export default function Page() {
  return <LegalPage document={privacyDocument} />;
}
