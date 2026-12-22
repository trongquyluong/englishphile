import { openingContestSlug } from "@/lib/timed-mock/feature";
import "server-only";

import { Prisma, QuestionType } from "@prisma/client";
import { diagnosticV2Cohort, diagnosticV2Enabled, pilotLearnerAllowed } from "@/lib/diagnostic-v2/feature";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";
import { contestPublishedLinksWhere } from "@/lib/contests";
import { prisma } from "@/lib/prisma";
import {
  buildNotificationFeed,
  isValidNotificationKey,
  UPCOMING_CONTEST_WINDOW_MS,
  type AdminAnnouncementInput,
  type NotificationFeedResponse,
  type NotificationFilter,
} from "@/lib/notifications/core";

function upcomingPublicContestWhere(now: Date): Prisma.ContestWhereInput {
  const windowEnd = new Date(now.getTime() + UPCOMING_CONTEST_WINDOW_MS);
  const baseWhere: Prisma.ContestWhereInput = {
    ...contestPublishedLinksWhere,
    visibility: "PUBLIC",
    slug: { not: openingContestSlug },
    status: "SCHEDULED",
    startsAt: {
      gt: now,
      lte: windowEnd,
    },
  };

  if (isListeningLearnerEnabled()) {
    return baseWhere;
  }

  const listeningTypes = Object.values(QuestionType).filter((type) => type.startsWith("LISTENING_"));
  return {
    AND: [
      baseWhere,
      {
        problems: {
          none: {
            problem: {
              is: {
                OR: [
                  { skillType: "LISTENING" },
                  { questionType: { in: listeningTypes } },
                  {
                    questions: {
                      some: {
                        OR: [
                          { skillType: "LISTENING" },
                          { type: { in: listeningTypes } },
                          { metadata: { not: Prisma.AnyNull } },
                        ],
                      },
                    },
                  },
                ],
              },
            },
          },
        },
      },
      {
        sections: {
          none: {
            OR: [
              { skillType: "LISTENING" },
              { audioUrl: { not: null } },
              { transcript: { not: null } },
              { metadata: { not: Prisma.AnyNull } },
              {
                questions: {
                  some: {
                    OR: [
                      { type: { in: listeningTypes } },
                      { metadata: { not: Prisma.AnyNull } },
                    ],
                  },
                },
              },
            ],
          },
        },
      },
    ],
  };
}

const diagnosticRolloutAnnouncementId = "diagnostic-v2-cohort-rollout";

function visibleAnnouncementsWhere(now: Date, userId?: string | null): Prisma.AdminAnnouncementWhereInput {
  return {
    status: "PUBLISHED",
    OR: [{ publishedAt: null }, { publishedAt: { lte: now } }],
    ...(userId && pilotLearnerAllowed(userId) ? {} : { id: { not: diagnosticRolloutAnnouncementId } }),
  };
}

export async function getPublicNotificationFeed(options: {
  userId?: string | null;
  filter?: NotificationFilter;
  limit?: number;
  now?: Date;
} = {}, db: Prisma.TransactionClient = prisma): Promise<NotificationFeedResponse> {
  const now = options.now ?? new Date();
  const [contests, announcements] = await Promise.all([
    db.contest.findMany({
      where: upcomingPublicContestWhere(now),
      select: {
        id: true,
        slug: true,
        title: true,
        description: true,
        status: true,
        visibility: true,
        startsAt: true,
        endsAt: true,
        durationMinutes: true,
        createdAt: true,
      },
      orderBy: [{ startsAt: "asc" }, { id: "asc" }],
      take: 50,
    }),
    db.adminAnnouncement.findMany({
      where: visibleAnnouncementsWhere(now, options.userId),
      select: {
        id: true,
        title: true,
        body: true,
        href: true,
        status: true,
        publishedAt: true,
        createdAt: true,
      },
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      take: 50,
    }),
  ]);

  const candidateKeys = [
    ...contests.map((contest) => `contest:${contest.id}`),
    ...announcements.map((announcement) => `announcement:${announcement.id}`),
  ];

  const readKeys = new Set<string>();
  if (options.userId && candidateKeys.length > 0) {
    const reads = await db.userNotificationRead.findMany({
      where: {
        userId: options.userId,
        notificationKey: { in: candidateKeys },
      },
      select: { notificationKey: true },
    });
    for (const row of reads) readKeys.add(row.notificationKey);
  }

  const feed = buildNotificationFeed({
    contests,
    announcements,
    readKeys,
    now,
    filter: options.filter ?? "all",
    limit: options.limit,
  });

  return {
    ...feed,
    authenticated: Boolean(options.userId),
  };
}

const MAX_NOTIFICATION_RECEIPTS = 512;

async function recordNotificationReads(userId: string, key?: string, now = new Date()) {
  return prisma.$transaction(async (tx) => {
    // Serialize retention and inserts for this account while allowing other
    // accounts to mark the same public item independently.
    const lock = "notification-read:" + userId;
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lock}, 0))::text`;
    const feed = await getPublicNotificationFeed({ userId, now }, tx);
    const targets = key ? feed.items.filter((item) => item.key === key) : feed.items;
    if (key && !targets.length) return { ok: false as const, message: "Thông báo chưa khả dụng." };
    const unread = targets.filter(({ isRead }) => !isRead);
    if (unread.length === 0) return { ok: true as const, markedCount: 0 };

    const { count } = await tx.userNotificationRead.createMany({
      data: unread.map(({ key: notificationKey }) => ({ userId, notificationKey, readAt: now })),
      skipDuplicates: true,
    });
    const visibleKeys = feed.items.map(({ key: visibleKey }) => visibleKey);
    // Keep the current feed and the most recent prior receipts. A touched
    // account with a legacy backlog shrinks by at most one batch per write.
    const historyLimit = MAX_NOTIFICATION_RECEIPTS - visibleKeys.length;
    await tx.$executeRaw`
      DELETE FROM "UserNotificationRead"
      WHERE "id" IN (
        SELECT "id" FROM "UserNotificationRead"
        WHERE "userId" = ${userId} AND "notificationKey" NOT IN (${Prisma.join(visibleKeys)})
        ORDER BY "readAt" DESC, "id" DESC
        OFFSET ${historyLimit} LIMIT ${MAX_NOTIFICATION_RECEIPTS}
      )
    `;
    return { ok: true as const, markedCount: count };
  });
}

export async function markNotificationReadForUser(userId: string, notificationKey: string) {
  if (!isValidNotificationKey(notificationKey)) {
    return { ok: false as const, message: "Mã thông báo không hợp lệ." };
  }
  return recordNotificationReads(userId, notificationKey);
}

export async function markAllNotificationsReadForUser(userId: string, now = new Date()) {
  return recordNotificationReads(userId, undefined, now);
}

export async function listAdminAnnouncements() {
  return prisma.adminAnnouncement.findMany({
    orderBy: [{ createdAt: "desc" }],
    select: {
      id: true,
      title: true,
      body: true,
      href: true,
      status: true,
      publishedAt: true,
      createdAt: true,
      updatedAt: true,
      createdBy: { select: { displayName: true } },
    },
    take: 100,
  });
}

export async function createAdminAnnouncement(input: AdminAnnouncementInput, actorUserId: string) {
  return prisma.adminAnnouncement.create({
    data: {
      title: input.title,
      body: input.body,
      href: input.href,
      status: input.status,
      publishedAt: input.publishedAt,
      createdById: actorUserId,
      updatedById: actorUserId,
    },
    select: {
      id: true,
      title: true,
      body: true,
      href: true,
      status: true,
      publishedAt: true,
      createdAt: true,
      updatedAt: true,
      createdBy: { select: { displayName: true } },
    },
  });
}

export async function publishDiagnosticRolloutAnnouncement(actorUserId: string) {
  if (!diagnosticV2Enabled() || diagnosticV2Cohort().length === 0) return null;
  // The fixed primary key and single INSERT make both concurrent requests and retries idempotent.
  await prisma.adminAnnouncement.createMany({
    skipDuplicates: true,
    data: [{
      id: diagnosticRolloutAnnouncementId,
      title: "Bài đánh giá năng lực đã được cập nhật",
      body: "Bạn được mời làm bài đánh giá mới với kết quả riêng cho Nghe, Nói, Đọc và Viết. Bạn vẫn có thể xem kết quả phiên bản cũ trong lịch sử.",
      href: "/diagnostic",
      status: "PUBLISHED",
      publishedAt: new Date(),
      createdById: actorUserId,
      updatedById: actorUserId,
    }],
  });
  return prisma.adminAnnouncement.findUniqueOrThrow({
    where: { id: diagnosticRolloutAnnouncementId },
    select: { id: true, status: true, publishedAt: true },
  });
}

export async function updateAdminAnnouncement(
  id: string,
  input: AdminAnnouncementInput,
  actorUserId: string,
) {
  const existing = await prisma.adminAnnouncement.findUnique({ where: { id }, select: { id: true } });
  if (!existing) return null;

  return prisma.adminAnnouncement.update({
    where: { id },
    data: {
      title: input.title,
      body: input.body,
      href: input.href,
      status: input.status,
      publishedAt: input.publishedAt,
      updatedById: actorUserId,
    },
    select: {
      id: true,
      title: true,
      body: true,
      href: true,
      status: true,
      publishedAt: true,
      createdAt: true,
      updatedAt: true,
      createdBy: { select: { displayName: true } },
    },
  });
}
