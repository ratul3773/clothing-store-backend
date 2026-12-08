import { Router } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import validateRequest from "../../middlewares/validateRequest";
import { WishlistController } from "./wishlist.controller";
import { WishlistValidation } from "./wishlist.validation";
import { resolveWishlist } from "./wishlist.middleware";

const router = Router();
router.use((_req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  next();
});

// Bound anonymous session/hash lookups before reaching authentication/storage.
router.use(
  rateLimit({
    windowMs: 60_000,
    limit: 180,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      success: false,
      message: "Too many wishlist requests. Please try again shortly.",
    },
  }),
  resolveWishlist,
);

// Limit creation separately; rotating cookies must not bypass IP throttling.
router.use(
  rateLimit({
    windowMs: 60 * 60_000,
    limit: 20,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: (req) => req.method !== "POST" || req.wishlistOwner?.kind !== "none",
    message: {
      success: false,
      message: "Too many guest wishlists created. Please try again later.",
    },
  }),
);

const mutationLimiter = rateLimit({
  windowMs: 60_000,
  limit: 60,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) =>
    req.wishlistOwner?.kind === "user"
      ? `user:${req.wishlistOwner.userId}`
      : `guest:${ipKeyGenerator(req.ip ?? "unknown")}`,
  skip: (req) => ["GET", "HEAD", "OPTIONS"].includes(req.method),
  message: {
    success: false,
    message: "Too many wishlist changes. Please try again shortly.",
  },
});
router.use(mutationLimiter);

router.get(
  "/",
  validateRequest(WishlistValidation.getWishlist),
  WishlistController.getWishlist,
);
router.post(
  "/items",
  validateRequest(WishlistValidation.addItem),
  WishlistController.addItem,
);
router.delete(
  "/items/:type/:itemId",
  validateRequest(WishlistValidation.removeItem),
  WishlistController.removeItem,
);

export const WishlistRoutes = router;
