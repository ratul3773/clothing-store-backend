import { NotificationType, ProductStatus } from "../generated/prisma/enums";
import { prisma } from "../lib/prisma";
import config from "../config/env";
import { NotificationCatalog } from "../app/modules/notification/notification.catalog";

const INTERVAL_MS = 30 * 60 * 1000; // 30 minutes
const DEDUPE_HOURS = 24;

export function startLowStockJob() {
  const run = async () => {
    try {
      const threshold = config.inventory.lowStockThreshold;
      const since = new Date(Date.now() - DEDUPE_HOURS * 60 * 60 * 1000);
      // find recent notified variant ids
      const recent = await prisma.notification.findMany({
        where: { type: NotificationType.LOW_STOCK, createdAt: { gte: since } },
        select: { data: true },
        take: 2000,
      });
      const notified = new Set<string>();
      for (const n of recent) {
        const d = n.data as { variantId?: string } | null;
        if (d?.variantId) notified.add(String(d.variantId));
      }
      const lowVariants = await prisma.variant.findMany({
        where: { onHand: { lte: threshold }, isActive: true },
        select: {
          id: true,
          sku: true,
          onHand: true,
          product: { select: { id: true, name: true, status: true } },
        },
        take: 200,
      });
      for (const v of lowVariants) {
        if (notified.has(v.id)) continue;
        if (v.product?.status !== ProductStatus.ACTIVE) continue; // only notify for active products
        await NotificationCatalog.buildLowStock({
          productId: v.product?.id,
          variantId: v.id,
          productName: v.product?.name,
          sku: v.sku,
          currentStock: v.onHand,
          threshold,
        });
      }
    } catch (e) {
      console.error("low stock job failed", e);
    }
  };
  void run();
  const timer = setInterval(run, INTERVAL_MS);
  return () => clearInterval(timer);
}
