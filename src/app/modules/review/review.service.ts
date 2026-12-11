import { Prisma } from "../../../generated/prisma/client";
import config from "../../../config/env";
import ApiError from "../../../errors/ApiError";
import { prisma } from "../../../lib/prisma";
import {
  buildPaginationMeta,
  getPagination,
  type PaginationQuery,
} from "../../../utils/pagination";
import { normalizeBdPhone } from "../../../utils/phone";
import { buildStorageKey } from "../upload/local.storage";
import { activeImageStorage } from "../upload/storage";
import {
  addressSnapshotSchema,
  componentSnapshotSchema,
  readOrderSnapshot,
} from "../order/order.snapshot";
import {
  mapReviewReply,
  reviewAdminSelect,
  reviewMineSelect,
  reviewPublicSelect,
} from "./review.select";
import { NotificationCatalog } from "../notification/notification.catalog";

type CreateInput = {
  orderLineId: string;
  rating: number;
  title?: string;
  body?: string;
  purchasedSize?: string;
  imageKeys?: string[];
};
type GuestCreateInput = CreateInput & {
  orderNumber: string;
  recipientPhone: string;
};

const hiddenReviewRetentionMs =
  config.reviews.hiddenRetentionDays * 24 * 60 * 60_000;
const PURGE_BATCH_SIZE = 200;

const lineSelect = {
  id: true,
  orderId: true,
  type: true,
  catalogId: true,
  order: {
    select: {
      id: true,
      number: true,
      status: true,
      customerId: true,
      addressSnapshot: true,
    },
  },
  components: {
    select: {
      returnedSellable: true,
      returnedDamaged: true,
      quantity: true,
      productSnapshot: true,
      variant: { select: { productId: true } },
    },
    orderBy: { id: "asc" as const },
  },
} satisfies Prisma.OrderLineSelect;

type Line = Prisma.OrderLineGetPayload<{ select: typeof lineSelect }>;

const notEligible = () =>
  new ApiError(404, "Order item is not eligible for review");

const assertEligibleLine = (line: Line | null, orderNumber?: string) => {
  if (!line) throw notEligible();
  if (orderNumber && line.order.number !== orderNumber) throw notEligible();
  if (line.order.status !== "DELIVERED")
    throw new ApiError(422, "Only delivered orders can be reviewed");
  if (line.components.some((c) => c.returnedSellable + c.returnedDamaged > 0))
    throw new ApiError(422, "Returned items cannot be reviewed");
  return line;
};

const targetFor = (line: Line) => {
  if (line.type === "COMBO")
    return { productId: null, comboId: line.catalogId };
  const productId = line.components[0]?.variant.productId;
  if (!productId)
    throw new ApiError(500, "Order item product could not be resolved");
  return { productId, comboId: null };
};

const purchasedSizeFor = (line: Line, requested?: string) => {
  if (requested) return requested;
  const sizes = line.components.map(
    (c) => readOrderSnapshot(componentSnapshotSchema, c.productSnapshot).size,
  );
  const unique = [...new Set(sizes)];
  return unique.length ? unique.join(" / ") : null;
};

const createReview = async (
  line: Line,
  input: CreateInput,
  reviewer: { customerId: string | null; reviewerName: string },
) => {
  const target = targetFor(line);
  try {
    const review = await prisma.review.create({
      data: {
        orderLineId: line.id,
        orderId: line.orderId,
        ...target,
        customerId: reviewer.customerId,
        reviewerName: reviewer.reviewerName,
        rating: input.rating,
        status: "PUBLISHED",
        hiddenAt: null,
        title: input.title ?? null,
        body: input.body ?? null,
        purchasedSize: purchasedSizeFor(line, input.purchasedSize),
        ...(input.imageKeys?.length ? { imageKeys: input.imageKeys } : {}),
      },
      select: reviewMineSelect,
    });
    return mapReviewReply(review);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    )
      throw new ApiError(409, "This item has already been reviewed");
    throw error;
  }
};

const create = async (userId: string, input: CreateInput) => {
  const line = await prisma.orderLine.findFirst({
    where: {
      id: input.orderLineId,
      order: {
        customer: {
          userId,
          deletedAt: null,
          anonymizedAt: null,
          user: {
            isDeleted: false,
            deletedAt: null,
            role: "customer",
            emailVerified: true,
          },
        },
      },
    },
    select: lineSelect,
  });
  const eligible = assertEligibleLine(line);
  if (!eligible.order.customerId) throw notEligible();
  const { recipientName } = readOrderSnapshot(
    addressSnapshotSchema,
    eligible.order.addressSnapshot,
  );
  const result = await createReview(eligible, input, {
    customerId: eligible.order.customerId,
    reviewerName: recipientName,
  });
  const target = targetFor(eligible);
  await NotificationCatalog.buildProductReviewCreated({
    reviewId: result.id,
    productId: target.productId,
    comboId: target.comboId,
    orderId: eligible.order.id,
    rating: input.rating,
    reviewerName: recipientName,
  });
  return result;
};

const createGuest = async (input: GuestCreateInput) => {
  const line = await prisma.orderLine.findFirst({
    where: { id: input.orderLineId, order: { number: input.orderNumber } },
    select: lineSelect,
  });
  if (!line) throw notEligible();
  const address = readOrderSnapshot(
    addressSnapshotSchema,
    line.order.addressSnapshot,
  );
  const storedPhone = normalizeBdPhone(address.recipientPhone);
  const inputPhone = normalizeBdPhone(input.recipientPhone);
  if (!storedPhone || !inputPhone || storedPhone !== inputPhone)
    throw notEligible();
  const eligible = assertEligibleLine(line, input.orderNumber);
  const result = await createReview(eligible, input, {
    customerId: null,
    reviewerName: address.recipientName,
  });
  const target = targetFor(eligible);
  await NotificationCatalog.buildProductReviewCreated({
    reviewId: result.id,
    productId: target.productId,
    comboId: target.comboId,
    orderId: eligible.order.id,
    rating: input.rating,
    reviewerName: address.recipientName,
  });

  return result;
};

const listPublic = async (
  where: Prisma.ReviewWhereInput,
  query: PaginationQuery & { sort?: "newest" | "rating_desc" | "rating_asc" },
) => {
  const { page, limit, skip, take } = getPagination(query);
  const orderBy: Prisma.ReviewOrderByWithRelationInput[] =
    query.sort === "rating_desc"
      ? [{ rating: "desc" }, { createdAt: "desc" }, { id: "desc" }]
      : query.sort === "rating_asc"
        ? [{ rating: "asc" }, { createdAt: "desc" }, { id: "desc" }]
        : [{ createdAt: "desc" }, { id: "desc" }];
  const publishedWhere = { ...where, status: "PUBLISHED" as const };
  const [data, total, grouped] = await prisma.$transaction([
    prisma.review.findMany({
      where: publishedWhere,
      select: reviewPublicSelect,
      orderBy,
      skip,
      take,
    }),
    prisma.review.count({ where: publishedWhere }),
    prisma.review.groupBy({
      by: ["rating"],
      where: publishedWhere,
      _count: { _all: true },
    }),
  ]);
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } as Record<number, number>;
  for (const row of grouped) counts[row.rating] = row._count._all;
  const totalRated = Object.values(counts).reduce((a, b) => a + b, 0);
  const averageRating = totalRated
    ? Number(
        (
          Object.entries(counts).reduce((s, [r, c]) => s + Number(r) * c, 0) /
          totalRated
        ).toFixed(2),
      )
    : 0;
  return {
    data: data.map(mapReviewReply),
    meta: buildPaginationMeta(total, page, limit),
    summary: { averageRating, total: totalRated, counts },
  };
};

const listProductReviews = (
  productId: string,
  query: PaginationQuery & { sort?: "newest" | "rating_desc" | "rating_asc" },
) => listPublic({ productId }, query);
const listComboReviews = (
  comboId: string,
  query: PaginationQuery & { sort?: "newest" | "rating_desc" | "rating_asc" },
) => listPublic({ comboId }, query);

const listFeatured = async (query: { limit?: number }) => {
  const limit = Math.min(Math.max(query.limit ?? 12, 1), 24);
  const rows = await prisma.review.findMany({
    where: { status: "PUBLISHED", rating: { gte: 4 } },
    select: {
      ...reviewPublicSelect,
      product: { select: { name: true, slug: true } },
      combo: { select: { name: true, slug: true } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit,
  });
  return rows.map((row) => {
    const { product, combo, ...review } = row;
    return {
      ...mapReviewReply(review),
      product: product ? { name: product.name, slug: product.slug } : null,
      combo: combo ? { name: combo.name, slug: combo.slug } : null,
    };
  });
};

const listMine = async (userId: string, query: PaginationQuery) => {
  const { page, limit, skip, take } = getPagination(query);
  const where: Prisma.ReviewWhereInput = {
    customer: {
      userId,
      deletedAt: null,
      anonymizedAt: null,
      user: {
        isDeleted: false,
        deletedAt: null,
        role: "customer",
        emailVerified: true,
      },
    },
  };
  const [data, total] = await prisma.$transaction([
    prisma.review.findMany({
      where,
      select: reviewMineSelect,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip,
      take,
    }),
    prisma.review.count({ where }),
  ]);
  return {
    data: data.map(mapReviewReply),
    meta: buildPaginationMeta(total, page, limit),
  };
};

const adminList = async (
  query: PaginationQuery & {
    status?: "PUBLISHED" | "HIDDEN";
    productId?: string;
    comboId?: string;
    rating?: number;
    q?: string;
  },
) => {
  const { page, limit, skip, take } = getPagination(query);
  const where: Prisma.ReviewWhereInput = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.productId ? { productId: query.productId } : {}),
    ...(query.comboId ? { comboId: query.comboId } : {}),
    ...(query.rating ? { rating: query.rating } : {}),
    ...(query.q
      ? {
          OR: [
            { reviewerName: { contains: query.q, mode: "insensitive" } },
            { title: { contains: query.q, mode: "insensitive" } },
            { body: { contains: query.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const [data, total] = await prisma.$transaction([
    prisma.review.findMany({
      where,
      select: reviewAdminSelect,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip,
      take,
    }),
    prisma.review.count({ where }),
  ]);
  return {
    data: data.map(mapReviewReply),
    meta: buildPaginationMeta(total, page, limit),
  };
};

const adminDetail = async (id: string) => {
  const review = await prisma.review.findUnique({
    where: { id },
    select: reviewAdminSelect,
  });
  if (!review) throw new ApiError(404, "Review not found");
  return mapReviewReply(review);
};

const updateStatus = async (id: string, status: "PUBLISHED" | "HIDDEN") => {
  const existing = await prisma.review.findUnique({
    where: { id },
    select: { id: true, status: true },
  });
  if (!existing) throw new ApiError(404, "Review not found");
  if (existing.status === status)
    return mapReviewReply(
      await prisma.review.findUniqueOrThrow({
        where: { id },
        select: reviewAdminSelect,
      }),
    );
  return mapReviewReply(
    await prisma.review.update({
      where: { id },
      data: {
        status,
        hiddenAt: status === "HIDDEN" ? new Date() : null,
      },
      select: reviewAdminSelect,
    }),
  );
};

const reply = async (id: string, adminId: string, body: string) => {
  const result = await prisma.review.updateMany({
    where: { id, repliedAt: null },
    data: { replyBody: body, repliedById: adminId, repliedAt: new Date() },
  });
  if (result.count === 0) {
    const exists = await prisma.review.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!exists) throw new ApiError(404, "Review not found");
    throw new ApiError(409, "Review already has a reply");
  }
  return mapReviewReply(
    await prisma.review.findUniqueOrThrow({
      where: { id },
      select: reviewAdminSelect,
    }),
  );
};

const updateReply = async (id: string, adminId: string, body: string) => {
  const existing = await prisma.review.findUnique({
    where: { id },
    select: { id: true, repliedAt: true },
  });
  if (!existing) throw new ApiError(404, "Review not found");
  if (!existing.repliedAt)
    throw new ApiError(409, "Review does not have a reply to update");
  return mapReviewReply(
    await prisma.review.update({
      where: { id },
      data: { replyBody: body, repliedById: adminId },
      select: reviewAdminSelect,
    }),
  );
};

const deleteReply = async (id: string) => {
  const existing = await prisma.review.findUnique({
    where: { id },
    select: { id: true, repliedAt: true },
  });
  if (!existing) throw new ApiError(404, "Review not found");
  if (!existing.repliedAt)
    throw new ApiError(409, "Review does not have a reply to delete");
  return mapReviewReply(
    await prisma.review.update({
      where: { id },
      data: { replyBody: null, repliedById: null, repliedAt: null },
      select: reviewAdminSelect,
    }),
  );
}

const uploadImage = async (file: {
  buffer: Buffer;
  contentType: string;
  extension: string;
  sizeBytes: number;
}) => {
  const key = buildStorageKey("reviews", file.extension);
  const uploaded = await activeImageStorage.upload({
    key,
    buffer: file.buffer,
    contentType: file.contentType,
  });
  return {
    key: uploaded.key,
    width: null as number | null,
    height: null as number | null,
  };
};

const purgeHiddenReviews = async (now = new Date()) => {
  const hiddenBefore = new Date(now.getTime() - hiddenReviewRetentionMs);
  const expiredWhere: Prisma.ReviewWhereInput = {
    status: "HIDDEN",
    OR: [
      { hiddenAt: { lte: hiddenBefore } },
      { hiddenAt: null, updatedAt: { lte: hiddenBefore } },
    ],
  };

  let deletedCount = 0;
  for (;;) {
    const expiredReviews = await prisma.review.findMany({
      where: expiredWhere,
      select: { id: true, imageKeys: true },
      orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
      take: PURGE_BATCH_SIZE,
    });
    if (expiredReviews.length === 0) break;

    for (const review of expiredReviews) {
      const deleted = await prisma.review.deleteMany({
        where: { id: review.id, ...expiredWhere },
      });
      if (!deleted.count) continue;
      deletedCount += deleted.count;

      await Promise.allSettled(
        review.imageKeys.map(async (key) => {
          try {
            await activeImageStorage.delete(key);
          } catch (error) {
            console.error("[STORAGE] Failed to delete review image:", error);
          }
        }),
      );
    }

    if (expiredReviews.length < PURGE_BATCH_SIZE) break;
  }

  return deletedCount;
};

export const ReviewService = {
  create,
  createGuest,
  listProductReviews,
  listComboReviews,
  listFeatured,
  listMine,
  adminList,
  adminDetail,
  updateStatus,
  reply,
  updateReply,
  deleteReply,
  uploadImage,
  purgeHiddenReviews,
};
