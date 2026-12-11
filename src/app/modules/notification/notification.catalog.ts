import { NotificationType, Role } from "../../../generated/prisma/enums";
import { NotificationService } from "./notification.service";

export type NotificationPayload = {
  title: string;
  body: string;
  linkUrl?: string;
  data?: Record<string, unknown>;
};
export class NotificationCatalog {
  static async buildOrderCreated(input: {
    userId?: string;
    orderId: string;
    orderNumber: string;
    audience: "USER" | "ADMIN";
  }): Promise<void> {
    const linkUrl =
      input.audience === "ADMIN"
        ? `/admin/orders/?id=${input.orderId}`
        : `/orders/?id=${input.orderId}`;
    const payload: NotificationPayload = {
      title: "Order placed",
      body: `Order ${input.orderNumber} has been placed successfully.`,
      linkUrl,
      data: {
        orderId: input.orderId,
        orderNumber: input.orderNumber,
        audience: input.audience,
      },
    };
    try {
    if (input.audience === "ADMIN") {
      await NotificationService.createForAdmins(
        NotificationType.ORDER_CREATED,
        payload,
      );
    } else if (input.audience === "USER" && input.userId) {
    await NotificationService.createForUser(
        input.userId,
        NotificationType.ORDER_CREATED,
        payload,
      );
    }
    } catch (e) {
      console.error("Failed to send order created notification", e);
    }
  }

  static async buildOrderStatusUpdated(input: {
    userId: string;
    orderId: string;
    orderNumber: string;
    fromStatus: string;
    toStatus: string;
  }): Promise<void> {
    const payload: NotificationPayload = {
      title: "Order status updated",
      body: `Order ${input.orderNumber} status changed from ${input.fromStatus} to ${input.toStatus}.`,
      linkUrl: `/order/?id=${input.orderId}`,
      data: {
        orderId: input.orderId,
        orderNumber: input.orderNumber,
        fromStatus: input.fromStatus,
        toStatus: input.toStatus,
      },
    };
    try {
    await NotificationService.createForUser(
      input.userId,
      NotificationType.ORDER_STATUS_UPDATED,
      payload,
    );
    } catch (e) {
      console.error("Failed to send order status update notification", e);
    }
  }

  static async buildProductReviewCreated(input: {
    reviewId: string;
    productId?: string | null;
    comboId?: string | null;
    orderId: string;
    rating: number;
    reviewerName: string;
  }): Promise<void> {
    const payload: NotificationPayload = {
      title: "New product review",
      body: `A new review has been submitted by ${input.reviewerName} with a rating of ${input.rating}.`,
      linkUrl: `/admin/reviews/${input.reviewId}`,
      data: {
        reviewId: input.reviewId,
        productId: input.productId ?? null,
        comboId: input.comboId ?? null,
        orderId: input.orderId,
        rating: input.rating,
        reviewerName: input.reviewerName,
      },
    };
    try {
    await NotificationService.createForAdmins(
      NotificationType.PRODUCT_REVIEW_CREATED,
      payload,
    );
    } catch (e) {
      console.error("Failed to send product review notification", e);
    }
  }
  static async buildCouponCreated(input: {
    userIds: string[];
    couponCode: string;
    discountAmount: number;
    discountType: "PERCENTAGE" | "FIXED";
    expiresAt?: Date;
  }): Promise<void> {
    const discountText =
      input.discountType === "PERCENTAGE"
        ? `${input.discountAmount}%`
        : `$${input.discountAmount.toFixed(2)}`;
    const expiresText = input.expiresAt
      ? ` Expires on ${input.expiresAt.toDateString()}.`
      : "";
    const payload: NotificationPayload = {
      title: "New coupon available",
      body: `A new coupon is available: ${input.couponCode} for ${discountText}.${expiresText}`,
      linkUrl: `/account?tab=coupons`,
      data: {
        couponCode: input.couponCode,
        discountAmount: input.discountAmount,
        discountType: input.discountType,
        expiresAt: input.expiresAt?.toISOString() ?? null,
      },
    };
    try {
    await NotificationService.createForUsers(
      input.userIds ?? [],
      NotificationType.COUPON_CREATED,
      payload,
    );
    } catch (e) {
      console.error("Failed to send coupon created notification", e);
    }
  }

  static async buildLowStock(input: {
    productId: string;
    variantId: string;
    productName?: string;
    sku?: string | null;
    currentStock: number;
    threshold: number;
  }): Promise<void> {
    const name = input.productName || input.sku;
    const payload: NotificationPayload = {
      title: "Low stock alert",
      body: `The stock for ${name} is low. Current stock: ${input.currentStock}, Threshold: ${input.threshold}.`,
      linkUrl: `/admin/products/?id=${input.productId}`,
      data: {
        variantId: input.variantId,
        productName: input.productName ?? null,
        sku: input.sku ?? null,
        currentStock: input.currentStock,
        threshold: input.threshold,
      },
    };
    try {
    await NotificationService.createForAdmins(
      NotificationType.LOW_STOCK,
      payload,
    );
    } catch (e) {
      console.error("Failed to send low stock notification", e);
    }
  }

  static async buildSystem(input: { title: string; body: string; linkUrl?: string }): Promise<void> {
    const out: NotificationPayload = { title: input.title, body: input.body };
    if (input.linkUrl) out.linkUrl = input.linkUrl;
    await NotificationService.createBroadcastToAllCustomers(
      NotificationType.SYSTEM,
      out,
    );
  }

  static async buildPromotional(input: {
    title: string;
    body: string;
    linkUrl?: string;
  }): Promise<void> {
    const out: NotificationPayload = { title: input.title, body: input.body };
    if (input.linkUrl) out.linkUrl = input.linkUrl;
    await NotificationService.createBroadcastToAllCustomers(
      NotificationType.PROMOTIONAL,
      out,
    );
  }
}
