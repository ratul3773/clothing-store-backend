import { z } from "zod";
import { normalizeBdPhone } from "../../../utils/phone";

const id = z.string().uuid();
const queryInt = (max: number) =>
  z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(z.number().int().max(max));

const rating = z.coerce.number().int().min(1).max(5);
const title = z.string().trim().min(1).max(120);
const body = z.string().trim().min(1).max(2000);
const purchasedSize = z.string().trim().min(1).max(50);
const imageKeys = z.array(z.string().trim().min(1).max(500)).max(5).optional();

const create = z.object({
  body: z
    .object({
      orderLineId: id,
      rating,
      title: title.optional(),
      body: body.optional(),
      purchasedSize: purchasedSize.optional(),
      imageKeys,
    })
    .strict(),
});

const guestCreate = z.object({
  body: z
    .object({
      orderNumber: z.string().trim().min(1).max(40),
      orderLineId: id,
      recipientPhone: z.string().transform(normalizeBdPhone).pipe(z.string()),
      rating,
      title: title.optional(),
      body: body.optional(),
      purchasedSize: purchasedSize.optional(),
      imageKeys,
    })
    .strict(),
});

const params = z.object({ params: z.object({ id }).strict() });

const listQuery = z.object({
  query: z
    .object({
      page: queryInt(2_147_483_647).optional(),
      limit: queryInt(50).optional(),
      sort: z.enum(["newest", "rating_desc", "rating_asc"]).optional(),
    })
    .strict(),
});

const productList = z.object({
  params: z.object({ productId: id }).strict(),
  query: z
    .object({
      page: queryInt(2_147_483_647).optional(),
      limit: queryInt(50).optional(),
      sort: z.enum(["newest", "rating_desc", "rating_asc"]).optional(),
    })
    .strict(),
});

const comboList = z.object({
  params: z.object({ comboId: id }).strict(),
  query: z
    .object({
      page: queryInt(2_147_483_647).optional(),
      limit: queryInt(50).optional(),
      sort: z.enum(["newest", "rating_desc", "rating_asc"]).optional(),
    })
    .strict(),
});

const adminListQuery = z.object({
  query: z
    .object({
      page: queryInt(2_147_483_647).optional(),
      limit: queryInt(100).optional(),
      status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
      productId: id.optional(),
      comboId: id.optional(),
      rating: queryInt(5).optional(),
      q: z.string().trim().min(1).max(100).optional(),
    })
    .strict(),
});

const updateStatus = z.object({
  params: z.object({ id }).strict(),
  body: z.object({ status: z.enum(["APPROVED", "REJECTED"]) }).strict(),
});

const reply = z.object({
  params: z.object({ id }).strict(),
  body: z.object({ body: z.string().trim().min(1).max(2000) }).strict(),
});

const featuredQuery = z.object({
  query: z
    .object({
      limit: queryInt(24).optional(),
    })
    .strict(),
});

export const ReviewValidation = {
  create,
  guestCreate,
  params,
  listQuery,
  productList,
  comboList,
  adminListQuery,
  updateStatus,
  reply,
  featuredQuery,
};
