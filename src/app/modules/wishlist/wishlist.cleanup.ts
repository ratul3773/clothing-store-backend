import { cleanupGuestWishlists } from "./wishlist.merge";

export const startGuestWishlistCleanup = () => {
  let running = false;
  const clean = async () => {
    if (running) return;
    running = true;
    try {
      await cleanupGuestWishlists();
    } catch {
      console.error(
        "Guest wishlist cleanup failed; it will retry on the next daily run",
      );
    } finally {
      running = false;
    }
  };
  const timer = setInterval(() => {
    void clean();
  }, 24 * 60 * 60_000);
  timer.unref();
  void clean();
  return () => clearInterval(timer);
};
