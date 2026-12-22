import "server-only";

import { normalizeAuthorizationEmail } from "@/lib/auth/content-admin-policy";
import { requireContentAdmin } from "@/lib/auth/session";
import { diagnosticV2Enabled } from "@/lib/diagnostic-v2/feature";
import { prisma } from "@/lib/prisma";
import { learningQuery, pilotQuery, type LearningReport } from "./learning-query";
import type { DiagnosticV2Status } from "@prisma/client";
import type { AnalyticsPeriod } from "./period";
import { getVercelTraffic } from "./vercel";

type Pilot = { status: DiagnosticV2Status; attempts: number }[];

async function getPilotSnapshot(owner: string, qaIds: string[]): Promise<Pilot | null | undefined> {
  if (!diagnosticV2Enabled()) return undefined;
  try {
    return await prisma.$queryRaw<Pilot>(pilotQuery(owner, qaIds));
  } catch {
    return null;
  }
}

async function getNeonReport(period: AnalyticsPeriod, owner: string, qaIds: string[]) {
  try {
    const [row] = await prisma.$queryRaw<{ report: LearningReport }[]>(learningQuery(period, owner, qaIds));
    return { report: row.report, fetchedAt: new Date() };
  } catch {
    return null;
  }
}

export async function loadAdminAnalytics(period: AnalyticsPeriod) {
  // Check the current DB identity before querying, including on traffic cache hits.
  await requireContentAdmin();
  const owner = normalizeAuthorizationEmail(process.env.OWNER_EMAIL);
  const qaIds = [...new Set((process.env.ANALYTICS_QA_USER_IDS ?? "").split(",").map(id => id.trim()).filter(Boolean))];
  const [neon, traffic, pilot] = await Promise.all([
    getNeonReport(period, owner, qaIds),
    getVercelTraffic(period),
    getPilotSnapshot(owner, qaIds),
  ]);
  return { period, neon, traffic, pilot, hasQaList: qaIds.length > 0 };
}
