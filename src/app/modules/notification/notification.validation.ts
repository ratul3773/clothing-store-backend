import { z } from "zod";

const listQuery = z.object({
  query: z.object({
    page: z.string().optional(),
    limit: z.string().optional(),
    status: z.enum(["all", "unread", "read"]).optional(),
    kind: z.enum(["order", "delivery", "review", "stock", "promo", "system"]).optional(),
    q: z.string().trim().max(200).optional(),
    unreadOnly: z
      .enum(["true", "false"])
      .optional()
      .transform((v) => v === "true"),
  }),
});

const idParam = z.object({
  params: z.object({
    id: z.string().min(1),
  }),
});

const broadcast = z.object({
  body: z.object({
    title: z.string().min(1).max(200),
    body: z.string().min(1).max(2000),
    linkUrl: z.string().max(500).optional(),
  }),
});

export const NotificationValidation = { listQuery, idParam, broadcast };
