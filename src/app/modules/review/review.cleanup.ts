import { ReviewService } from "./review.service";

export const startReviewCleanup = () => {
  let running = false;
  const clean = async () => {
    if (running) return;
    running = true;
    try {
      await ReviewService.purgeHiddenReviews();
    } catch (error) {
      console.error(
        "Hidden review cleanup failed; retrying on the next daily run",
        error,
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
