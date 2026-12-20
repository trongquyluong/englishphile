import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { normalizeAuthorizationEmail } from "@/lib/auth/content-admin-policy";
import { classifySafeError } from "@/lib/operations/safe-error";

const prisma = new PrismaClient();

async function main() {
  const email = normalizeAuthorizationEmail(process.env.ADMIN_BOOTSTRAP_EMAIL);
  const id = process.env.ADMIN_BOOTSTRAP_USER_ID?.trim();
  if (!id || !email || process.env.CONFIRM_ADMIN_BOOTSTRAP !== "verified-account-reviewed") {
    console.error("Set ADMIN_BOOTSTRAP_USER_ID and ADMIN_BOOTSTRAP_EMAIL after the trusted account review.");
    process.exitCode = 1;
    return;
  }

  const changed = await prisma.user.updateMany({
    where: { id, email, role: "STUDENT", emailVerifiedAt: { not: null } },
    data: { role: "ADMIN", sessionVersion: { increment: 1 } },
  });
  if (changed.count === 1) {
    console.log("Đã cấp quyền quản trị. Tài khoản cần đăng nhập lại.");
    return;
  }

  console.error("Không cấp quyền quản trị. Hãy kiểm tra tài khoản và kết quả kiểm tra triển khai.");
  process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error(`Admin promotion failed (${classifySafeError(error)}).`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
