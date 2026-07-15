import cron from "node-cron";
import { getQueue } from "../queue";

interface ScheduledHashtag {
  hashtag: string;
  hashtagId: string;
  dbHashtagId: string;
}

/**
 * Schedules recurring sync of recent media every 3 hours.
 */
export function startScheduler(trackedHashtags: ScheduledHashtag[]): void {
  const queue = getQueue();

  // Run every 3 hours: "0 */3 * * *"
  cron.schedule("0 */3 * * *", async () => {
    console.log("[Cron] Triggering recent media sync");

    for (const tag of trackedHashtags) {
      await queue.enqueue("SYNC_RECENT_HASHTAG_MEDIA", {
        hashtag: tag.hashtag,
        hashtagId: tag.hashtagId,
        dbHashtagId: tag.dbHashtagId,
        endpoint: "recent_media",
      });
    }
  });

  console.log("[Cron] Scheduler started — recent media sync every 3 hours");
}
