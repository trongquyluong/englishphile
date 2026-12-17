import Link from "next/link";
import { SearchX } from "lucide-react";
import { UtilityPage } from "@/components/ui/UtilityPage";

export default function NotFound() {
  return <UtilityPage icon={<SearchX />} title="Không tìm thấy trang" actions={
    <>
      <Link href="/gym" className="btn btn-primary">Vào Gym</Link>
      <Link href="/contests" className="btn btn-secondary">Xem Contests</Link>
    </>
  }>
    <p>Đường dẫn có thể đã thay đổi hoặc nội dung chưa khả dụng.</p>
  </UtilityPage>;
}
