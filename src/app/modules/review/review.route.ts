import { Router } from "express";
import rateLimit from "express-rate-limit";
import { requireAdmin, requireAuth, requireRole } from "../../middlewares/auth";
import { adminLimiter } from "../../middlewares/security";
import validateRequest from "../../middlewares/validateRequest";
import { singleImageUpload } from "../upload/upload.middleware";
import { ReviewController } from "./review.controller";
import { ReviewValidation } from "./review.validation";

const guestReviewLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many review requests. Please try again later." },
});
const uploadLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many upload requests. Please try again later." },
});

const customer = [requireAuth, requireRole("customer")];

export const ReviewRoutes = Router();
ReviewRoutes.post("/uploads", uploadLimiter, singleImageUpload, ReviewController.uploadImage);
ReviewRoutes.get("/featured", validateRequest(ReviewValidation.featuredQuery), ReviewController.featured);
ReviewRoutes.get("/product/:productId", validateRequest(ReviewValidation.productList), ReviewController.listProductReviews);
ReviewRoutes.get("/combo/:comboId", validateRequest(ReviewValidation.comboList), ReviewController.listComboReviews);
ReviewRoutes.post("/guest", guestReviewLimiter, validateRequest(ReviewValidation.guestCreate), ReviewController.createGuest);
ReviewRoutes.post("/", ...customer, validateRequest(ReviewValidation.create), ReviewController.create);
ReviewRoutes.get("/me", ...customer, validateRequest(ReviewValidation.listQuery), ReviewController.listMine);

export const AdminReviewRoutes = Router();
AdminReviewRoutes.use(...requireAdmin, adminLimiter);
AdminReviewRoutes.get("/", validateRequest(ReviewValidation.adminListQuery), ReviewController.adminList);
AdminReviewRoutes.get("/:id", validateRequest(ReviewValidation.params), ReviewController.adminDetail);
AdminReviewRoutes.patch("/:id/status", validateRequest(ReviewValidation.updateStatus), ReviewController.updateStatus);
AdminReviewRoutes.post("/:id/reply", validateRequest(ReviewValidation.reply), ReviewController.reply);
AdminReviewRoutes.patch("/:id/update-reply", validateRequest(ReviewValidation.reply), ReviewController.updateReply);
AdminReviewRoutes.delete("/:id/delete-reply", validateRequest(ReviewValidation.params), ReviewController.deleteReply);
