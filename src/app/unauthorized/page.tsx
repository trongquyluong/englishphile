import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { UtilityPage } from "@/components/ui/UtilityPage";

export default function UnauthorizedPage() {
  return <UtilityPage icon={<ShieldAlert />} title="Bạn không có quyền truy cập" actions={
    <>
      <Link href="/gym" className="btn btn-primary">Vào Gym</Link>
      <Link href="/dashboard" className="btn btn-secondary">Về trang cá nhân</Link>
    </>
  }>
    <p>Khu vực quản trị dành cho người điều hành Englishphile.</p>
  </UtilityPage>;
}
