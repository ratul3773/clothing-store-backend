import { z } from "zod";
import { validCouponTerms } from "./coupon.rules";

const integer = z.number().int().min(0).max(2_147_483_647);
const timestamp = z.iso.datetime({ offset: true }).transform((value) => new Date(value));
export const couponCode = z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,50}$/);
const customerIds = z.array(z.string().uuid()).max(1000)
  .refine((ids) => new Set(ids).size === ids.length, "Duplicate customer IDs");
const fields = z.object({
  discountType: z.enum(["FIXED", "PERCENTAGE"]),
  value: integer.positive(),
  minimumSpend: integer.default(0),
  maxDiscount: integer.positive().nullable().default(null),
  audience: z.enum(["ALL_CUSTOMERS", "SPECIFIC_CUSTOMERS"]).default("ALL_CUSTOMERS"),
  customerIds: customerIds.default([]),
  isActive: z.boolean().default(true),
  startsAt: timestamp.nullable().default(null),
  expiresAt: timestamp,
  note: z.string().trim().max(500).nullable().default(null),
});
const create = fields.extend({ code: couponCode }).strict()
  .refine(validCouponTerms, "Invalid discount terms or date range")
  .refine((data) => data.expiresAt > new Date(), "Expiry must be in the future")
  .refine((data) => data.audience === "SPECIFIC_CUSTOMERS" ? data.customerIds.length > 0 : data.customerIds.length === 0,
    "Select customers only for a customer-specific coupon");
const update = fields.extend({
  minimumSpend: integer,
  maxDiscount: integer.positive().nullable(),
  audience: z.enum(["ALL_CUSTOMERS", "SPECIFIC_CUSTOMERS"]),
  customerIds,
  isActive: z.boolean(),
  startsAt: timestamp.nullable(),
  note: z.string().trim().max(500).nullable(),
}).partial().extend({ version: integer }).strict()
  .refine((data) => Object.keys(data).length > 1, "Provide at least one change");
const queryInt = (max: number) => z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int().max(max));
const query = z.object({ page: queryInt(2_147_483_647).optional(), limit: queryInt(100).optional() }).strict();
export const CouponValidation = {
  create: z.object({ body: create }),
  update: z.object({ params: z.object({ id: z.string().uuid() }), body: update }),
  detail: z.object({ params: z.object({ id: z.string().uuid() }) }),
  list: z.object({ query }),
};
export type CreateCouponInput = z.infer<typeof create>;
export type UpdateCouponInput = z.infer<typeof update>;
