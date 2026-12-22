import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import {
  evaluateContentAdminDeploymentPreflight,
  normalizeAuthorizationEmail,
} from "@/lib/auth/content-admin-policy";

const prisma = new PrismaClient();

async function main() {
  const configuredOwnerEmail = process.env.OWNER_EMAIL;
  const email = normalizeAuthorizationEmail(configuredOwnerEmail);
  const [admin, mapping] = await prisma.$transaction([
    prisma.user.findFirst({ where: { role: "ADMIN" }, select: { id: true } }),
    prisma.user.findUnique({ where: { email }, select: { role: true, emailVerifiedAt: true } }),
  ]);
  const result = evaluateContentAdminDeploymentPreflight({
    hasStoredAdmin: Boolean(admin), configuredOwnerEmail, mapping,
  });
  console.log(result);
  if (result !== "ready") process.exitCode = 1;
}

main()
  .catch(() => {
    console.error("admin-preflight-unavailable");
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
