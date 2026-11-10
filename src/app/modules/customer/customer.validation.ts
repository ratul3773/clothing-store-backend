import { z } from "zod";

const integer = (max: number, min = 0) =>
  z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(z.number().int().min(min).max(max));
const money = z
  .string()
  .regex(/^\d{1,19}$/)
  .transform(BigInt)
  .pipe(z.bigint().max(9_223_372_036_854_775_807n))
  .transform(String);
const date = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value));
export const customerQuery = z
  .object({
    q: z.string().trim().max(100).optional(),
    from: date.optional(),
    to: date.optional(),
    minSpend: money.optional(),
    maxSpend: money.optional(),
    minOrders: integer(2_147_483_647).optional(),
    maxOrders: integer(2_147_483_647).optional(),
    sort: z.enum(["spend", "orders", "recent"]).default("spend"),
    page: integer(2_147_483_647, 1).optional(),
    limit: integer(100, 1).optional(),
  })
  .strict()
  .refine((q) => !q.from || !q.to || q.from < q.to, "Invalid date range")
  .refine(
    (q) =>
      q.minSpend === undefined ||
      q.maxSpend === undefined ||
      BigInt(q.minSpend) <= BigInt(q.maxSpend),
    "Invalid spend range",
  )
  .refine(
    (q) =>
      q.minOrders === undefined ||
      q.maxOrders === undefined ||
      q.minOrders <= q.maxOrders,
    "Invalid order count range",
  );
export type CustomerQuery = z.infer<typeof customerQuery>;
