import { Prisma } from "../../../generated/prisma/client";
import ApiError from "../../../errors/ApiError";
import { prisma } from "../../../lib/prisma";
import {
  buildPaginationMeta,
  getPagination,
  type PaginationQuery,
} from "../../../utils/pagination";
import { lockCustomer } from "../cart/cart.repository";
import { orderTransaction } from "../order/order.repository";
import {
  assertCouponAvailable,
  calculateCouponDiscount,
  couponSnapshotSchema,
  validCouponTerms,
} from "./coupon.rules";
import { NotificationCatalog } from "../notification/notification.catalog";
import type { CreateCouponInput, UpdateCouponInput } from "./coupon.validation";

const assignmentSelect = {
  assignments: {
    select: { customerId: true },
    orderBy: { customerId: "asc" as const },
  },
};
const activeCustomer = {
  deletedAt: null,
  anonymizedAt: null,
  user: {
    role: "customer" as const,
    emailVerified: true,
    isDeleted: false,
    deletedAt: null,
  },
};

const validateCustomers = async (
  tx: Prisma.TransactionClient,
  audience: string,
  ids: string[],
) => {
  if (audience === "ALL_CUSTOMERS" ? ids.length !== 0 : ids.length === 0)
    throw new ApiError(
      422,
      "Select customers only for a customer-specific coupon",
    );
  if (
    ids.length &&
    (await tx.customer.count({
      where: { id: { in: ids }, ...activeCustomer },
    })) !== ids.length
  )
    throw new ApiError(
      422,
      "One or more selected customers are not active and verified",
    );
};

const create = async (input: CreateCouponInput) => {
  try {
    const { customerIds, ...data } = input;
    const coupon = await orderTransaction(async (tx) => {
      if (!validCouponTerms(input) || input.expiresAt <= new Date())
        throw new ApiError(422, "Invalid coupon terms or expiry");
      await validateCustomers(tx, data.audience, customerIds);
      return tx.coupon.create({
        data: {
          ...data,
          assignments: {
            create: customerIds.map((customerId) => ({ customerId })),
          },
        },
        include: assignmentSelect,
      });
    });
    await NotificationCatalog.buildCouponCreated({
      userIds: customerIds,
      couponCode: coupon.code,
      discountAmount: coupon.value,
      discountType: coupon.discountType,
      expiresAt: coupon.expiresAt ?? undefined,
    });
    return coupon;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    )
      throw new ApiError(409, "Coupon code already exists");
    throw error;
  }
};

const update = async (id: string, input: UpdateCouponInput) =>
  orderTransaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM coupons WHERE id = ${id} FOR UPDATE`;
    const current = await tx.coupon.findUnique({
      where: { id },
      include: assignmentSelect,
    });
    if (!current) throw new ApiError(404, "Coupon not found");
    if (current.version !== input.version)
      throw new ApiError(409, "Coupon changed. Reload before updating.");
    const { customerIds } = input;
    const data = {
      discountType: input.discountType ?? current.discountType,
      value: input.value ?? current.value,
      minimumSpend: input.minimumSpend ?? current.minimumSpend,
      maxDiscount:
        input.maxDiscount === undefined
          ? current.maxDiscount
          : input.maxDiscount,
      audience: input.audience ?? current.audience,
      isActive: input.isActive ?? current.isActive,
      startsAt:
        input.startsAt === undefined ? current.startsAt : input.startsAt,
      expiresAt: input.expiresAt ?? current.expiresAt,
      note: input.note === undefined ? current.note : input.note,
    };
    if (
      !validCouponTerms(data) ||
      (input.expiresAt !== undefined && data.expiresAt <= new Date())
    )
      throw new ApiError(422, "Invalid coupon terms or expiry");
    const ids =
      customerIds ??
      (data.audience === "ALL_CUSTOMERS"
        ? []
        : current.assignments.map((entry) => entry.customerId));
    // Recheck assignments when changing the audience or its customer list.
    if (customerIds !== undefined || input.audience !== undefined)
      await validateCustomers(tx, data.audience, ids);
    const replace = customerIds !== undefined || input.audience !== undefined;
    if (replace)
      await tx.couponAssignment.deleteMany({ where: { couponId: id } });
    return tx.coupon.update({
      where: { id },
      data: {
        ...data,
        version: { increment: 1 },
        ...(replace
          ? {
              assignments: {
                create: ids.map((customerId) => ({ customerId })),
              },
            }
          : {}),
      },
      include: assignmentSelect,
    });
  });

const detail = async (id: string) => {
  const coupon = await prisma.coupon.findUnique({
    where: { id },
    include: {
      assignments: {
        select: {
          customerId: true,
          customer: {
            select: {
              user: { select: { name: true, email: true, phone: true } },
            },
          },
        },
        orderBy: { customerId: "asc" },
      },
    },
  });
  if (!coupon) throw new ApiError(404, "Coupon not found");
  return coupon;
};

const list = async (query: PaginationQuery, userId?: string) =>
  orderTransaction(async (tx) => {
    const { page, limit, skip, take } = getPagination(query);
    let where: Prisma.CouponWhereInput = {};
    if (userId !== undefined) {
      const customer = await lockCustomer(tx, userId);
      if (!customer)
        throw new ApiError(403, "Active customer profile required");
      const now = new Date();
      where = {
        isActive: true,
        expiresAt: { gt: now },
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          {
            OR: [
              { audience: "ALL_CUSTOMERS" },
              { assignments: { some: { customerId: customer.id } } },
            ],
          },
        ],
        redemptions: {
          none: {
            customerId: customer.id,
            status: { in: ["RESERVED", "CONSUMED"] },
          },
        },
      };
    }
    const [data, total] = await Promise.all([
      tx.coupon.findMany({
        where,
        skip,
        take,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      }),
      tx.coupon.count({ where }),
    ]);
    return { data, meta: buildPaginationMeta(total, page, limit) };
  });

export const resolveCheckoutCoupon = async (
  tx: Prisma.TransactionClient,
  code: string,
  customerId: string,
  subtotal: number,
) => {
  await tx.$queryRaw`SELECT id FROM coupons WHERE code = ${code} FOR UPDATE`;
  const coupon = await tx.coupon.findUnique({
    where: { code },
    include: {
      _count: {
        select: {
          assignments: { where: { customerId } },
          redemptions: {
            where: { customerId, status: { in: ["RESERVED", "CONSUMED"] } },
          },
        },
      },
    },
  });
  if (!coupon) throw new ApiError(422, "Coupon is not available");
  assertCouponAvailable(coupon, new Date());
  if (coupon.audience === "SPECIFIC_CUSTOMERS" && !coupon._count.assignments)
    throw new ApiError(422, "Coupon is not available");
  if (coupon._count.redemptions)
    throw new ApiError(
      409,
      "Coupon is already used or reserved on another order",
    );
  return couponSnapshotSchema.parse({
    id: coupon.id,
    code: coupon.code,
    discountType: coupon.discountType,
    value: coupon.value,
    minimumSpend: coupon.minimumSpend,
    maxDiscount: coupon.maxDiscount,
    startsAt: coupon.startsAt?.toISOString() ?? null,
    expiresAt: coupon.expiresAt.toISOString(),
    appliedAmount: calculateCouponDiscount(coupon, subtotal),
  });
};

export const transitionCouponRedemption = async (
  tx: Prisma.TransactionClient,
  orderId: string,
  status: "CONSUMED" | "RELEASED",
) =>
  tx.couponRedemption.updateMany({
    where: { orderId, status: "RESERVED" },
    data: { status },
  });

export const CouponService = { create, update, detail, list };
