import catchAsync from "../../../utils/catchAsync";
import pick from "../../../utils/pick";
import sendResponse from "../../../utils/sendResponse";
import type { PaginationQuery } from "../../../utils/pagination";
import { getValidatedImage } from "../upload/upload.middleware";
import { ReviewService } from "./review.service";

const create = catchAsync(async (req, res) => {
  const data = await ReviewService.create(req.user.id, req.body);
  res.setHeader("Cache-Control", "no-store");
  sendResponse(res, { statusCode: 201, success: true, message: "Review submitted", data });
});

const createGuest = catchAsync(async (req, res) => {
  const data = await ReviewService.createGuest(req.body);
  res.setHeader("Cache-Control", "no-store");
  sendResponse(res, { statusCode: 201, success: true, message: "Review submitted", data });
});

const listProductReviews = catchAsync(async (req, res) => {
  const query = pick(req.validatedQuery as PaginationQuery & { sort?: "newest" | "rating_desc" | "rating_asc" }, ["page", "limit", "sort"]);
  const result = await ReviewService.listProductReviews(req.params.productId as string, query);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Reviews retrieved",
    data: { reviews: result.data, summary: result.summary },
    meta: result.meta,
  });
});

const listComboReviews = catchAsync(async (req, res) => {
  const query = pick(req.validatedQuery as PaginationQuery & { sort?: "newest" | "rating_desc" | "rating_asc" }, ["page", "limit", "sort"]);
  const result = await ReviewService.listComboReviews(req.params.comboId as string, query);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Reviews retrieved",
    data: { reviews: result.data, summary: result.summary },
    meta: result.meta,
  });
});

const featured = catchAsync(async (req, res) => {
  const query = pick(req.validatedQuery as { limit?: number }, ["limit"]);
  const data = await ReviewService.listFeatured(query);
  sendResponse(res, { statusCode: 200, success: true, message: "Reviews retrieved", data });
});

const listMine = catchAsync(async (req, res) => {
  const query = pick(req.validatedQuery as PaginationQuery, ["page", "limit"]);
  const result = await ReviewService.listMine(req.user.id, query);
  res.setHeader("Cache-Control", "no-store");
  sendResponse(res, { statusCode: 200, success: true, message: "Reviews retrieved", data: result.data, meta: result.meta });
});

const adminList = catchAsync(async (req, res) => {
  const query = pick(
    req.validatedQuery as PaginationQuery & {
      status?: "PUBLISHED" | "HIDDEN";
      productId?: string;
      comboId?: string;
      rating?: number;
      q?: string;
    },
    ["page", "limit", "status", "productId", "comboId", "rating", "q"],
  );
  const result = await ReviewService.adminList(query);
  res.setHeader("Cache-Control", "no-store");
  sendResponse(res, { statusCode: 200, success: true, message: "Reviews retrieved", data: result.data, meta: result.meta });
});

const adminDetail = catchAsync(async (req, res) => {
  const data = await ReviewService.adminDetail(req.params.id as string);
  res.setHeader("Cache-Control", "no-store");
  sendResponse(res, { statusCode: 200, success: true, message: "Review retrieved", data });
});

const updateStatus = catchAsync(async (req, res) => {
  const data = await ReviewService.updateStatus(req.params.id as string, req.body.status);
  res.setHeader("Cache-Control", "no-store");
  sendResponse(res, { statusCode: 200, success: true, message: "Review updated", data });
});

const reply = catchAsync(async (req, res) => {
  const data = await ReviewService.reply(req.params.id as string, req.user.id, req.body.body);
  res.setHeader("Cache-Control", "no-store");
  sendResponse(res, { statusCode: 201, success: true, message: "Reply created", data });
});

const updateReply = catchAsync(async (req, res) => {
  const data = await ReviewService.updateReply(req.params.id as string, req.user.id, req.body.body);
  res.setHeader("Cache-Control", "no-store");
  sendResponse(res, { statusCode: 200, success: true, message: "Reply updated", data });
});

const deleteReply = catchAsync(async (req, res) => {
  const data = await ReviewService.deleteReply(req.params.id as string);
  res.setHeader("Cache-Control", "no-store");
  sendResponse(res, { statusCode: 200, success: true, message: "Reply deleted", data });
});

const uploadImage = catchAsync(async (req, res) => {
  const file = getValidatedImage(req);
  const data = await ReviewService.uploadImage(file);
  sendResponse(res, { statusCode: 201, success: true, message: "Image uploaded", data });
});

export const ReviewController = {
  create,
  createGuest,
  listProductReviews,
  listComboReviews,
  featured,
  listMine,
  adminList,
  adminDetail,
  updateStatus,
  reply,
  updateReply,
  deleteReply,
  uploadImage,
};
