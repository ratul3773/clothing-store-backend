import { Router } from "express";
import rateLimit from "express-rate-limit";
import { requireAdmin, requireAuth, requireRole } from "../../middlewares/auth";
import validateRequest from "../../middlewares/validateRequest";
import { adminLimiter } from "../../middlewares/security";
import { CouponController as controller } from "./coupon.controller";
import { CouponValidation as validation } from "./coupon.validation";

export const CouponRoutes = Router();
CouponRoutes.use(
  requireAuth,
  requireRole("customer"),
  rateLimit({
    windowMs: 15 * 60_000,
    limit: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: "Too many coupon requests. Please try again later." },
  }),
);
CouponRoutes.get("/", validateRequest(validation.list), controller.list);

export const AdminCouponRoutes = Router();
AdminCouponRoutes.use(...requireAdmin, adminLimiter);
AdminCouponRoutes.get(
  "/",
  validateRequest(validation.list),
  controller.adminList,
);
AdminCouponRoutes.post(
  "/",
  validateRequest(validation.create),
  controller.create,
);
AdminCouponRoutes.get(
  "/:id",
  validateRequest(validation.detail),
  controller.detail,
);
AdminCouponRoutes.patch(
  "/:id",
  validateRequest(validation.update),
  controller.update,
);
