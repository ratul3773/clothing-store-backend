import { Prisma } from "../../../generated/prisma/client";

const replySelect = {
  replyBody: true,
  repliedAt: true,
  repliedBy: { select: { name: true } },
} satisfies Prisma.ReviewSelect;

export const reviewPublicSelect = {
  id: true,
  rating: true,
  title: true,
  body: true,
  purchasedSize: true,
  reviewerName: true,
  imageKeys: true,
  createdAt: true,
  ...replySelect,
} satisfies Prisma.ReviewSelect;

export const reviewAdminSelect = {
  id: true,
  orderLineId: true,
  orderId: true,
  productId: true,
  comboId: true,
  customerId: true,
  reviewerName: true,
  rating: true,
  title: true,
  body: true,
  purchasedSize: true,
  imageKeys: true,
  status: true,
  isVerifiedPurchase: true,
  createdAt: true,
  updatedAt: true,
  replyBody: true,
  repliedById: true,
  repliedAt: true,
  repliedBy: { select: { id: true, name: true } },
  product: { select: { name: true, slug: true, code: true } },
  combo: { select: { name: true, slug: true } },
} satisfies Prisma.ReviewSelect;

export const reviewMineSelect = {
  ...reviewPublicSelect,
  status: true,
  orderLineId: true,
  productId: true,
  comboId: true,
} satisfies Prisma.ReviewSelect;

type RawReply = {
  replyBody: string | null;
  repliedAt: Date | null;
  repliedBy: { name: string } | { id: string; name: string } | null;
  repliedById?: string | null;
};
export const mapReviewReply = <T extends RawReply>({
  replyBody,
  repliedAt,
  repliedBy,
  repliedById,
  ...rest
}: T) => ({
  ...rest,
  reply:
    replyBody && repliedAt && repliedBy
      ? {
          body: replyBody,
          repliedAt,
          admin: repliedBy,
          ...(repliedById !== undefined ? { repliedById } : {}),
        }
      : null,
});

export type ReviewPublic = ReturnType<
  typeof mapReviewReply<
    Prisma.ReviewGetPayload<{ select: typeof reviewPublicSelect }>
  >
>;
export type ReviewAdmin = ReturnType<
  typeof mapReviewReply<
    Prisma.ReviewGetPayload<{ select: typeof reviewAdminSelect }>
  >
>;
