import { Router } from "express";
import { requireAdmin, requireAuth } from "../../middlewares/auth";
import validateRequest from "../../middlewares/validateRequest";
import { NotificationController } from "./notification.controller";
import { NotificationValidation } from "./notification.validation";

export const NotificationRoutes = Router();
NotificationRoutes.use(requireAuth);
NotificationRoutes.get("/", validateRequest(NotificationValidation.listQuery), NotificationController.list);
NotificationRoutes.get("/unread-count", NotificationController.unreadCount);
NotificationRoutes.patch("/read-all", NotificationController.markAllRead);
NotificationRoutes.patch("/:id/read", validateRequest(NotificationValidation.idParam), NotificationController.markRead);

export const AdminNotificationRoutes = Router();
AdminNotificationRoutes.use(...requireAdmin);
AdminNotificationRoutes.post("/system", validateRequest(NotificationValidation.broadcast), NotificationController.sendSystem);
AdminNotificationRoutes.post("/promotional", validateRequest(NotificationValidation.broadcast), NotificationController.sendPromotional);
