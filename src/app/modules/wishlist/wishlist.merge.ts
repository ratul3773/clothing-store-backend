import { prisma } from "../../../lib/prisma";
import { WISHLIST_MAX_ITEMS } from "./wishlist.constants";
import { hashWishlistToken, isWishlistToken } from "./wishlist.cookie";
import { mergeWishlistItems } from "./wishlist.merge.rules";
import { guestCutoff } from "./wishlist.repository";

export const mergeGuestWishlist = async (userId: string, token: unknown) => {
  if (!isWishlistToken(token)) return;
  const tokenHash = hashWishlistToken(token);

  await prisma.$transaction(async (tx) => {
    const guest = await tx.wishlist.findUnique({
      where: { guestTokenHash: tokenHash },
      select: {
        id: true,
        items: {
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          select: { type: true, productId: true, comboId: true },
        },
      },
    });
    if (!guest) return;
    if (!guest.items.length) {
      await tx.wishlist.deleteMany({ where: { id: guest.id } });
      return;
    }

    const customer = await tx.customer.upsert({
      where: { userId },
      create: { userId },
      update: {},
      select: { id: true },
    });
    const target = await tx.wishlist.upsert({
      where: { customerId: customer.id },
      create: { customerId: customer.id },
      update: {},
      select: { id: true },
    });
    const saved = await tx.wishlistItem.findMany({
      where: { wishlistId: target.id },
      select: { type: true, productId: true, comboId: true },
    });
    const additions = mergeWishlistItems(
      saved,
      guest.items,
      WISHLIST_MAX_ITEMS,
    );

    if (additions.length) {
      await tx.wishlistItem.createMany({
        data: additions.map((item) => ({
          wishlistId: target.id,
          type: item.type,
          productId: item.productId,
          comboId: item.comboId,
        })),
        skipDuplicates: true,
      });
      await tx.wishlist.update({
        where: { id: target.id },
        data: { updatedAt: new Date() },
      });
    }
    await tx.wishlist.deleteMany({ where: { id: guest.id } });
  });
};

export const cleanupGuestWishlists = (now = new Date()) =>
  prisma.wishlist.deleteMany({
    where: {
      customerId: null,
      guestTokenHash: { not: null },
      updatedAt: { lte: guestCutoff(now) },
    },
  });
