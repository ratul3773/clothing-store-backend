import { Router } from "express";
import { z } from "zod";
import { requireAdmin } from "../../middlewares/auth";
import { adminLimiter } from "../../middlewares/security";
import validateRequest from "../../middlewares/validateRequest";
import { customerQuery } from "./customer.validation";
import { list } from "./customer.controller";

export const AdminCustomerRoutes = Router();
AdminCustomerRoutes.use(...requireAdmin, adminLimiter);
AdminCustomerRoutes.get(
  "/",
  validateRequest(z.object({ query: customerQuery })),
  list,
);
