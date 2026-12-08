import { Prisma } from "../../../generated/prisma/client";
import { GUEST_WISHLIST_TTL_MS } from "./wishlist.constants";
import type { WishlistOwner } from "./wishlist.interface";

export const guestCutoff = (now = new Date()) =>
  new Date(now.getTime() - GUEST_WISHLIST_TTL_MS);

export const normalizeOwner = (
  owner: WishlistOwner | string,
): WishlistOwner =>
  typeof owner === "string" ? { kind: "user", userId: owner } : owner;

// Session ownership is verified by the route middleware, so a shallow filter
// keeps every wishlist query off the customer/user joins.
export const ownerWhere = (
  owner: WishlistOwner,
  now = new Date(),
): Prisma.WishlistWhereInput => {
  if (owner.kind === "user") return { customer: { userId: owner.userId } };
  if (owner.kind === "guest")
    return {
      id: owner.wishlistId,
      guestTokenHash: owner.tokenHash,
      customerId: null,
      updatedAt: { gt: guestCutoff(now) },
    };
  return { id: { in: [] } };
};
