import { Request, Response } from "express";
import catchAsync from "../../../utils/catchAsync";
import sendResponse from "../../../utils/sendResponse";
import ApiError from "../../../errors/ApiError";
import pick from "../../../utils/pick";
import type { TPaginationOptions } from "../../../helpers/paginationHelper";
import { WISHLIST_COOKIE_NAME } from "./wishlist.constants";
import {
  createWishlistToken,
  hashWishlistToken,
  isWishlistToken,
  setWishlistCookie,
} from "./wishlist.cookie";
import type {
  AddWishlistItemInput,
  WishlistItemType,
} from "./wishlist.interface";
import { WishlistService } from "./wishlist.service";

const ownerFor = (req: Request) => {
  if (!req.wishlistOwner)
    throw new ApiError(500, "Wishlist owner was not resolved");
  return req.wishlistOwner;
};

const renewGuestCookie = (req: Request, res: Response) => {
  const token = req.cookies?.[WISHLIST_COOKIE_NAME];
  if (req.wishlistOwner?.kind === "guest" && isWishlistToken(token))
    setWishlistCookie(res, token);
};

const getWishlist = catchAsync(async (req: Request, res: Response) => {
  const pagination = pick(req.validatedQuery as TPaginationOptions, [
    "page",
    "limit",
  ]);
  const result = await WishlistService.getWishlist(ownerFor(req), pagination);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Wishlist retrieved successfully",
    data: result.data,
    meta: result.meta,
  });
});

const addItem = catchAsync(async (req: Request, res: Response) => {
  const owner = ownerFor(req);
  const token = owner.kind === "none" ? createWishlistToken() : null;
  const data = await WishlistService.addItem(
    token ? { kind: "newGuest", tokenHash: hashWishlistToken(token) } : owner,
    req.body as AddWishlistItemInput,
  );
  if (token) setWishlistCookie(res, token);
  else renewGuestCookie(req, res);
  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: "Item added to wishlist",
    data,
  });
});

const removeItem = catchAsync(async (req: Request, res: Response) => {
  const data = await WishlistService.removeItem(
    ownerFor(req),
    req.params.type as WishlistItemType,
    req.params.itemId as string,
  );
  renewGuestCookie(req, res);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Wishlist item removed",
    data,
  });
});

export const WishlistController = { getWishlist, addItem, removeItem };
