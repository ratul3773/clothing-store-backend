import app from "./app";
import { startGuestCartCleanup } from "./app/modules/cart/cart.cleanup";
import { startGuestWishlistCleanup } from "./app/modules/wishlist/wishlist.cleanup";
import { startOrderCleanup } from "./app/modules/order/order.cleanup";
import { startReviewCleanup } from "./app/modules/review/review.cleanup";
import { startLowStockJob } from "./jobs/lowStock.job";
const stopGuestCartCleanup = startGuestCartCleanup();
const stopGuestWishlistCleanup = startGuestWishlistCleanup();
const stopOrderCleanup = startOrderCleanup();
const stopReviewCleanup = startReviewCleanup();
const stopLowStockJob = startLowStockJob();

const port = Number(process.env.PORT ?? 5000);

const server = app.listen(port, () => {
  console.log(`Server listening at http://localhost:${port}`);
});

function shutdown(signal: string) {
  stopGuestCartCleanup();
  stopGuestWishlistCleanup();
  stopOrderCleanup();
  stopReviewCleanup();
  stopLowStockJob();
  console.log(`${signal} received. Shutting down server...`);

  server.close((error) => {
    if (error) {
      console.error("Error while shutting down:", error);
      process.exitCode = 1;
      return;
    }

    process.exitCode = 0;
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
