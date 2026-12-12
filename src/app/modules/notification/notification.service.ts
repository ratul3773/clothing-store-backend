import { Prisma } from "../../../generated/prisma/client";
import { NotificationType, Role } from "../../../generated/prisma/enums";
import ApiError from "../../../errors/ApiError";
import { prisma } from "../../../lib/prisma";
import { buildPaginationMeta, getPagination } from "../../../utils/pagination";
import type { NotificationPayload } from "./notification.catalog";

const createForUser = async (
  userId: string,
  type: NotificationType,
  payload: NotificationPayload,
) => {
  return prisma.notification.create({
    data: {
      recipientUserId: userId,
      type,
      title: payload.title,
      body: payload.body,
      linkUrl: payload.linkUrl ?? null,
      data: (payload.data as Prisma.InputJsonValue) ?? undefined,
    },
  });
};

const createForUsers = async (
  userIds: string[],
  type: NotificationType,
  payload: NotificationPayload,
) => {
  if (!userIds.length) return { count: 0 };
  const result = await prisma.notification.createMany({
    data: userIds.map((uid) => ({
      recipientUserId: uid,
      type,
      title: payload.title,
      body: payload.body,
      linkUrl: payload.linkUrl ?? null,
      data: (payload.data as Prisma.InputJsonValue) ?? undefined,
    })),
  });
  return result;
};

const createForAdmins = async (
  type: NotificationType,
  payload: NotificationPayload,
) => {
  const admins = await prisma.user.findMany({
    where: {
      role: Role.admin,
      isDeleted: false,
      deletedAt: null,
      emailVerified: true,
    },
    select: { id: true },
  });
  if (!admins.length) return { count: 0 };
  return createForUsers(
    admins.map((a) => a.id),
    type,
    payload,
  );
};

const createBroadcastToAllCustomers = async (
  type: NotificationType,
  payload: NotificationPayload,
) => {
  const users = await prisma.user.findMany({
    where: { role: Role.customer, isDeleted: false, deletedAt: null },
    select: { id: true },
  });
  if (!users.length) return { count: 0 };
  return createForUsers(
    users.map((u) => u.id),
    type,
    payload,
  );
};

const listForUser = async (
  userId: string,
  query: {
    page?: number;
    limit?: number;
    unreadOnly?: boolean;
    status?: "all" | "unread" | "read";
    kind?: string;
    q?: string;
  },
) => {
  const { page, limit, skip, take } = getPagination({
    page: query.page,
    limit: query.limit,
  });
  const kindTypes: Record<string, NotificationType[]> = {
    order: [NotificationType.ORDER_CREATED, NotificationType.ORDER_STATUS_UPDATED],
    delivery: [NotificationType.ORDER_STATUS_UPDATED],
    review: [NotificationType.PRODUCT_REVIEW_CREATED],
    stock: [NotificationType.LOW_STOCK],
    promo: [NotificationType.COUPON_CREATED, NotificationType.PROMOTIONAL],
    system: [NotificationType.SYSTEM],
  };
  const where: Prisma.NotificationWhereInput = {
    recipientUserId: userId,
    ...(query.status === "unread" || query.unreadOnly ? { readAt: null } : {}),
    ...(query.status === "read" ? { readAt: { not: null } } : {}),
    ...(query.kind ? { type: { in: kindTypes[query.kind] ?? [] } } : {}),
    ...(query.q
      ? {
          OR: [
            { title: { contains: query.q, mode: "insensitive" } },
            { body: { contains: query.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const [data, total, unreadCount, allCount, typeCounts] = await prisma.$transaction([
    prisma.notification.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip,
      take,
    }),
    prisma.notification.count({ where }),
    prisma.notification.count({
      where: { recipientUserId: userId, readAt: null },
    }),
    prisma.notification.count({ where: { recipientUserId: userId } }),
    prisma.notification.groupBy({
      by: ["type"],
      where: { recipientUserId: userId },
      _count: { _all: true },
    }),
  ]);
  const countsByKind = {
    all: allCount,
    order: 0,
    delivery: 0,
    message: 0,
    review: 0,
    stock: 0,
    promo: 0,
    system: 0,
  };
  for (const row of typeCounts) {
    const count = row._count._all;
    if (row.type === NotificationType.ORDER_CREATED) countsByKind.order += count;
    if (row.type === NotificationType.ORDER_STATUS_UPDATED) {
      countsByKind.order += count;
      countsByKind.delivery += count;
    }
    if (row.type === NotificationType.PRODUCT_REVIEW_CREATED) countsByKind.review += count;
    if (row.type === NotificationType.LOW_STOCK) countsByKind.stock += count;
    if (row.type === NotificationType.COUPON_CREATED || row.type === NotificationType.PROMOTIONAL) countsByKind.promo += count;
    if (row.type === NotificationType.SYSTEM) countsByKind.system += count;
  }
  return {
    data,
    meta: { ...buildPaginationMeta(total, page, limit), unreadCount, countsByKind },
  };
};

const unreadCount = async (userId: string) => {
  const count = await prisma.notification.count({
    where: { recipientUserId: userId, readAt: null },
  });
  return { count };
};

const markRead = async (userId: string, id: string) => {
  const existing = await prisma.notification.findFirst({
    where: { id, recipientUserId: userId },
    select: { id: true, readAt: true },
  });
  if (!existing) throw new ApiError(404, "Notification not found");
  if (existing.readAt) return { ok: true };
  await prisma.notification.update({
    where: { id },
    data: { readAt: new Date() },
  });
  return { ok: true };
};

const markAllRead = async (userId: string) => {
  await prisma.notification.updateMany({
    where: { recipientUserId: userId, readAt: null },
    data: { readAt: new Date() },
  });
  return { ok: true };
};

export const NotificationService = {
  createForUser,
  createForUsers,
  createForAdmins,
  createBroadcastToAllCustomers,
  listForUser,
  unreadCount,
  markRead,
  markAllRead,
};
