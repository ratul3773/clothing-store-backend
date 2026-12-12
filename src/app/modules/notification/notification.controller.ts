import catchAsync from "../../../utils/catchAsync";
import { NotificationService } from "./notification.service";
import { NotificationCatalog } from "./notification.catalog";
import pick from "../../../utils/pick";
import { getPagination } from "../../../utils/pagination";

const list = catchAsync(async (req, res) => {
  const q = pick(req.query, ["page", "limit", "unreadOnly", "status", "kind", "q"]);
  const result = await NotificationService.listForUser(req.user.id, q);
  res.status(200).json({ success: true, data: result.data, meta: result.meta });
});

const unreadCount = catchAsync(async (req, res) => {
  const result = await NotificationService.unreadCount(req.user!.id);
  res.status(200).json({ success: true, data: result });
});

const markRead = catchAsync(async (req, res) => {
  const id = String(req.params.id);
  const result = await NotificationService.markRead(req.user!.id, id);
  res.status(200).json({ success: true, data: result });
});

const markAllRead = catchAsync(async (req, res) => {
  const result = await NotificationService.markAllRead(req.user!.id);
  res.status(200).json({ success: true, data: result });
});

const sendSystem = catchAsync(async (req, res) => {
  await NotificationCatalog.buildSystem({
    title: req.body.title,
    body: req.body.body,
    linkUrl: req.body.linkUrl || undefined,
  });
  res.status(201).json({ success: true, data: null });
});

const sendPromotional = catchAsync(async (req, res) => {
  await NotificationCatalog.buildPromotional({
    title: req.body.title,
    body: req.body.body,
    linkUrl: req.body.linkUrl || undefined,
  });
  res.status(201).json({ success: true, data: null });
});

export const NotificationController = {
  list,
  unreadCount,
  markRead,
  markAllRead,
  sendSystem,
  sendPromotional,
};
