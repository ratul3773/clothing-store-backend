import { Prisma } from "../../../generated/prisma/client";
import ApiError from "../../../errors/ApiError";
import { prisma } from "../../../lib/prisma";
import {
  paginationHelpers,
  type TPaginationOptions,
} from "../../../helpers/paginationHelper";
import { buildPaginationMeta } from "../../../utils/pagination";
import { isProductPublic } from "../product/catalog.rules";
import { getPublicCategoryIdsCached } from "../product/public-category.cache";
import { isComboPublic } from "../combo/combo.rules";
import { comboAvailabilitySelect } from "../combo/combo.select";
import { WISHLIST_MAX_ITEMS } from "./wishlist.constants";
import { normalizeOwner, ownerWhere } from "./wishlist.repository";
import type {
  AddWishlistItemInput,
  WishlistItemDto,
  WishlistItemType,
  WishlistOwner,
} from "./wishlist.interface";

const itemSelect = {
  id: true,
  type: true,
  productId: true,
  comboId: true,
  createdAt: true,
} satisfies Prisma.WishlistItemSelect;

const toDto = (
  item: Prisma.WishlistItemGetPayload<{ select: typeof itemSelect }>,
): WishlistItemDto => ({
  id: item.id,
  type: item.type,
  itemId: item.productId ?? item.comboId ?? item.id,
  createdAt: item.createdAt,
});

const ensureWishlistId = async (owner: WishlistOwner) => {
  if (owner.kind === "guest") return owner.wishlistId;
  if (owner.kind === "newGuest")
    return (
      await prisma.wishlist.create({
        data: { guestTokenHash: owner.tokenHash },
        select: { id: true },
      })
    ).id;
  if (owner.kind === "user") {
    // Repeat savers resolve their wishlist in one read; only first use writes.
    const customer = await prisma.customer.findUnique({
      where: { userId: owner.userId },
      select: { id: true, wishlist: { select: { id: true } } },
    });
    if (customer?.wishlist) return customer.wishlist.id;
    const customerId =
      customer?.id ??
      (
        await prisma.customer.upsert({
          where: { userId: owner.userId },
          create: { userId: owner.userId },
          update: {},
          select: { id: true },
        })
      ).id;
    return (
      await prisma.wishlist.upsert({
        where: { customerId },
        create: { customerId },
        update: {},
        select: { id: true },
      })
    ).id;
  }
  throw new ApiError(409, "Reload your wishlist before adding items");
};

const getWishlist = async (
  inputOwner: WishlistOwner | string,
  pagination: TPaginationOptions = {},
) => {
  const owner = normalizeOwner(inputOwner);
  const options = paginationHelpers.calculatePagination(pagination);
  const empty = {
    data: [] as WishlistItemDto[],
    meta: buildPaginationMeta(0, options.page, options.limit),
  };
  if (owner.kind === "none" || owner.kind === "newGuest") return empty;

  const wishlist = await prisma.wishlist.findFirst({
    where: ownerWhere(owner),
    select: { id: true, _count: { select: { items: true } } },
  });
  if (!wishlist) return empty;

  const total = wishlist._count.items;
  const page = Math.min(
    options.page,
    Math.max(1, Math.ceil(total / options.limit)),
  );
  const items = total
    ? await prisma.wishlistItem.findMany({
        where: { wishlistId: wishlist.id },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * options.limit,
        take: options.limit,
        select: itemSelect,
      })
    : [];

  return {
    data: items.map(toDto),
    meta: buildPaginationMeta(total, page, options.limit),
  };
};

const addItem = async (
  inputOwner: WishlistOwner | string,
  input: AddWishlistItemInput,
) => {
  const owner = normalizeOwner(inputOwner);
  if (owner.kind === "none")
    throw new ApiError(409, "Reload your wishlist before adding items");

  const publicIds = await getPublicCategoryIdsCached();
  const now = new Date();
  if (input.type === "PRODUCT") {
    const product = await prisma.product.findUnique({
      where: { id: input.itemId },
      select: { status: true, publishedAt: true, categoryId: true },
    });
    if (!product || !isProductPublic(product, publicIds, now))
      throw new ApiError(404, "Product not found");
  } else {
    const combo = await prisma.combo.findUnique({
      where: { id: input.itemId },
      select: comboAvailabilitySelect,
    });
    if (!combo || !isComboPublic(combo, publicIds, now))
      throw new ApiError(404, "Combo not found");
  }

  const wishlistId = await ensureWishlistId(owner);
  const unique: Prisma.WishlistItemWhereUniqueInput =
    input.type === "PRODUCT"
      ? {
          wishlistId_productId: { wishlistId, productId: input.itemId },
        }
      : { wishlistId_comboId: { wishlistId, comboId: input.itemId } };

  // Re-saving an existing row stays idempotent even at the cap.
  if (
    (await prisma.wishlistItem.count({ where: { wishlistId } })) >=
    WISHLIST_MAX_ITEMS
  ) {
    const saved = await prisma.wishlistItem.findUnique({
      where: unique,
      select: { id: true },
    });
    if (!saved) throw new ApiError(409, "Your wishlist is full");
  }

  const item = await prisma.wishlistItem.upsert({
    where: unique,
    create: {
      wishlistId,
      type: input.type,
      productId: input.type === "PRODUCT" ? input.itemId : null,
      comboId: input.type === "COMBO" ? input.itemId : null,
    },
    update: {},
    select: itemSelect,
  });
  // Guest lists expire unless the customer keeps using them.
  if (owner.kind !== "user")
    await prisma.wishlist.update({
      where: { id: wishlistId },
      data: { updatedAt: now },
    });
  return toDto(item);
};

const removeItem = async (
  inputOwner: WishlistOwner | string,
  type: WishlistItemType,
  itemId: string,
) => {
  const owner = normalizeOwner(inputOwner);
  if (owner.kind === "none" || owner.kind === "newGuest")
    return { removed: false };
  const result = await prisma.wishlistItem.deleteMany({
    where: {
      type,
      ...(type === "PRODUCT" ? { productId: itemId } : { comboId: itemId }),
      wishlist: ownerWhere(owner),
    },
  });
  return { removed: result.count > 0 };
};

export const WishlistService = { getWishlist, addItem, removeItem };
