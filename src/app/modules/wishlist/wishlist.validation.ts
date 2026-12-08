import { z } from "zod";

const positiveQueryInteger = (max: number) =>
  z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(max));
const type = z.enum(["PRODUCT", "COMBO"]);

export const WishlistValidation = {
  getWishlist: z.object({
    query: z
      .object({
        page: positiveQueryInteger(2_147_483_647).optional(),
        limit: positiveQueryInteger(100).optional(),
      })
      .strict()
      .default({}),
  }),
  addItem: z.object({
    body: z.object({ type, itemId: z.string().uuid() }).strict(),
    query: z.object({}).strict().default({}),
  }),
  removeItem: z.object({
    params: z.object({ type, itemId: z.string().uuid() }).strict(),
    query: z.object({}).strict().default({}),
    body: z.object({}).strict().optional(),
  }),
};
