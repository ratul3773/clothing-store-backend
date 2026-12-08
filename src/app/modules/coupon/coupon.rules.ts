import { z } from "zod";
import type { Coupon } from "../../../generated/prisma/client";
import ApiError from "../../../errors/ApiError";
import { orderMoney } from "../order/order.rules";

type Terms = Pick<
  Coupon,
  | "discountType"
  | "value"
  | "minimumSpend"
  | "maxDiscount"
  | "startsAt"
  | "expiresAt"
>;

export const validCouponTerms = (terms: Terms) =>
  (terms.discountType !== "PERCENTAGE" || terms.value <= 100) &&
  (terms.discountType !== "FIXED" || terms.maxDiscount === null) &&
  (!terms.startsAt || terms.expiresAt > terms.startsAt);

export const assertCouponAvailable = (
  coupon: Pick<Coupon, "isActive" | "startsAt" | "expiresAt">,
  now: Date,
) => {
  if (
    !coupon.isActive ||
    (coupon.startsAt && now < coupon.startsAt) ||
    now >= coupon.expiresAt
  )
    throw new ApiError(422, "Coupon is not currently available");
};

export const calculateCouponDiscount = (coupon: Terms, subtotal: number) => {
  orderMoney(subtotal);
  if (
    !validCouponTerms(coupon) ||
    !Number.isInteger(coupon.value) ||
    coupon.value <= 0
  )
    throw new ApiError(422, "Invalid coupon terms");
  if (subtotal < coupon.minimumSpend)
    throw new ApiError(422, "Coupon minimum spend has not been reached");
  const amount =
    coupon.discountType === "FIXED"
      ? coupon.value
      : Math.floor((subtotal * coupon.value) / 100);
  const discount = orderMoney(
    Math.min(subtotal, amount, coupon.maxDiscount ?? subtotal),
  );
  if (!discount)
    throw new ApiError(
      422,
      "Coupon does not provide a discount for these items",
    );
  return discount;
};

export const couponSnapshotSchema = z
  .object({
    id: z.string().uuid(),
    code: z.string().regex(/^[A-Z0-9_-]{3,50}$/),
    discountType: z.enum(["FIXED", "PERCENTAGE"]),
    value: z.number().int().positive().max(2_147_483_647),
    minimumSpend: z.number().int().min(0).max(2_147_483_647),
    maxDiscount: z.number().int().positive().max(2_147_483_647).nullable(),
    startsAt: z.iso.datetime().nullable(),
    expiresAt: z.iso.datetime(),
    appliedAmount: z.number().int().positive().max(2_147_483_647),
  })
  .strict();

export type CouponSnapshot = z.infer<typeof couponSnapshotSchema>;
