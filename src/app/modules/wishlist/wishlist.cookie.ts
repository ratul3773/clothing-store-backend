import { createHash, randomBytes } from "node:crypto";
import { Response } from "express";
import config from "../../../config/env";
import {
  GUEST_WISHLIST_TTL_MS,
  WISHLIST_COOKIE_NAME,
} from "./wishlist.constants";

const wishlistCookieAttributes = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: config.env === "production",
  path: "/",
};

export const isWishlistToken = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);

export const hashWishlistToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");
export const createWishlistToken = () => randomBytes(32).toString("base64url");
export const setWishlistCookie = (res: Response, token: string) =>
  res.cookie(WISHLIST_COOKIE_NAME, token, {
    ...wishlistCookieAttributes,
    maxAge: GUEST_WISHLIST_TTL_MS,
  });
export const clearWishlistCookie = (res: Response) =>
  res.clearCookie(WISHLIST_COOKIE_NAME, wishlistCookieAttributes);
