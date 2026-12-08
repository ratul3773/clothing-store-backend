import { z } from "zod";
import { WishlistValidation } from "./wishlist.validation";

export type WishlistOwner =
  | { kind: "user"; userId: string }
  | { kind: "guest"; wishlistId: string; tokenHash: string }
  | { kind: "newGuest"; tokenHash: string }
  | { kind: "none" };

export type WishlistItemType = "PRODUCT" | "COMBO";

export type WishlistItemDto = {
  id: string;
  type: WishlistItemType;
  itemId: string;
  createdAt: Date;
};

export type AddWishlistItemInput = z.infer<
  typeof WishlistValidation.addItem
>["body"];
