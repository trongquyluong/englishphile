import { openingContestSlug } from "@/lib/timed-mock/feature";
import "server-only";

import { Prisma, QuestionType } from "@prisma/client";
import { diagnosticV2Cohort, diagnosticV2Enabled, pilotLearnerAllowed } from "@/lib/diagnostic-v2/feature";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";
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
} = {}): Promise<NotificationFeedResponse> {
  const now = options.now ?? new Date();
  const [contests, announcements] = await Promise.all([
    prisma.contest.findMany({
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
    prisma.adminAnnouncement.findMany({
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
    const reads = await prisma.userNotificationRead.findMany({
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

export async function markNotificationReadForUser(userId: string, notificationKey: string) {
  if (!isValidNotificationKey(notificationKey)) {
    return { ok: false as const, message: "Mã thông báo không hợp lệ." };
  }
  if (notificationKey === `announcement:${diagnosticRolloutAnnouncementId}`) {
    const visible = await prisma.adminAnnouncement.findFirst({
      where: { AND: [{ id: diagnosticRolloutAnnouncementId }, visibleAnnouncementsWhere(new Date(), userId)] },
      select: { id: true },
    });
    if (!visible) return { ok: false as const, message: "Thông báo chưa khả dụng." };
  }
  await prisma.userNotificationRead.upsert({
    where: {
      userId_notificationKey: {
        userId,
        notificationKey,
      },
    },
    update: {},
    create: {
      userId,
      notificationKey,
    },
  });
  return { ok: true as const };
}

export async function markAllNotificationsReadForUser(userId: string, now = new Date()) {
  const feed = await getPublicNotificationFeed({ userId, now });
  const unreadKeys = feed.items.filter((item) => !item.isRead).map((item) => item.key);
  if (unreadKeys.length > 0) {
    await prisma.userNotificationRead.createMany({
      data: unreadKeys.map((notificationKey) => ({
        userId,
        notificationKey,
      })),
      skipDuplicates: true,
    });
  }
  return { ok: true as const, markedCount: unreadKeys.length };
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
