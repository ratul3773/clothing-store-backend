import { RequestHandler } from "express";
import { fromNodeHeaders } from "better-auth/node";
import httpStatus from "http-status";
import { auth } from "../../../lib/auth";
import { prisma } from "../../../lib/prisma";
import ApiError from "../../../errors/ApiError";
import { WISHLIST_COOKIE_NAME } from "./wishlist.constants";
import {
  clearWishlistCookie,
  hashWishlistToken,
  isWishlistToken,
} from "./wishlist.cookie";
import { mergeGuestWishlist } from "./wishlist.merge";
import { guestCutoff } from "./wishlist.repository";

export const resolveWishlist: RequestHandler = async (req, res, next) => {
  try {
    // Validate the session against storage, not a potentially revoked cookie cache.
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
      query: { disableCookieCache: true },
    });
    const token: unknown = req.cookies?.[WISHLIST_COOKIE_NAME];

    if (session) {
      const user = await prisma.user.findUnique({
        where: { id: session.user.id },
        select: {
          id: true,
          role: true,
          emailVerified: true,
          isDeleted: true,
          deletedAt: true,
        },
      });
      if (!user || user.isDeleted || user.deletedAt || !user.emailVerified)
        throw new ApiError(
          httpStatus.UNAUTHORIZED,
          "Your account is no longer active or verified",
        );
      if (user.role !== "customer")
        throw new ApiError(
          httpStatus.FORBIDDEN,
          "Only customer accounts can use wishlists",
        );
      const customer = await prisma.customer.findUnique({
        where: { userId: user.id },
        select: { deletedAt: true, anonymizedAt: true },
      });
      if (customer?.deletedAt || customer?.anonymizedAt)
        throw new ApiError(
          httpStatus.FORBIDDEN,
          "Your customer profile is no longer active",
        );

      req.wishlistOwner = { kind: "user", userId: user.id };
      if (isWishlistToken(token)) {
        await mergeGuestWishlist(user.id, token);
        clearWishlistCookie(res);
      } else if (token !== undefined) clearWishlistCookie(res);
      return next();
    }

    req.wishlistOwner = { kind: "none" };
    if (isWishlistToken(token)) {
      const tokenHash = hashWishlistToken(token);
      const wishlist = await prisma.wishlist.findUnique({
        where: { guestTokenHash: tokenHash },
        select: { id: true, customerId: true, updatedAt: true },
      });
      if (
        wishlist &&
        wishlist.customerId === null &&
        wishlist.updatedAt > guestCutoff()
      )
        req.wishlistOwner = {
          kind: "guest",
          wishlistId: wishlist.id,
          tokenHash,
        };
      else clearWishlistCookie(res);
    } else if (token !== undefined) clearWishlistCookie(res);
    next();
  } catch (error) {
    next(error);
  }
};
