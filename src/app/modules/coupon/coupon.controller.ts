import catchAsync from "../../../utils/catchAsync";
import pick from "../../../utils/pick";
import sendResponse from "../../../utils/sendResponse";
import type { PaginationQuery } from "../../../utils/pagination";
import { CouponService } from "./coupon.service";

const list = (admin: boolean) => catchAsync(async (req, res) => {
  const result = await CouponService.list(pick(req.validatedQuery as PaginationQuery, ["page", "limit"]), admin ? undefined : req.user.id);
  res.setHeader("Cache-Control", "no-store");
  sendResponse(res, { statusCode: 200, success: true, message: "Coupons retrieved", data: result.data, meta: result.meta });
});
export const CouponController = {
  list: list(false),
  adminList: list(true),
  detail: catchAsync(async (req, res) => {
    const data = await CouponService.detail(req.params.id as string);
    res.setHeader("Cache-Control", "no-store");
    sendResponse(res, { statusCode: 200, success: true, message: "Coupon retrieved", data });
  }),
  create: catchAsync(async (req, res) => {
    const data = await CouponService.create(req.body);
    res.setHeader("Cache-Control", "no-store");
    sendResponse(res, { statusCode: 201, success: true, message: "Coupon created", data });
  }),
  update: catchAsync(async (req, res) => {
    const data = await CouponService.update(req.params.id as string, req.body);
    res.setHeader("Cache-Control", "no-store");
    sendResponse(res, { statusCode: 200, success: true, message: "Coupon updated", data });
  }),
};
