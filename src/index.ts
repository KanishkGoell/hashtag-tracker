import express from "express";
import { config } from "./config";
import db from "./db/connection";
import { searchHashtag } from "./services/meta-api";
import { getQueue } from "./queue";
import { syncMediaHandler } from "./workers/sync-media.worker";
import { startScheduler } from "./cron/scheduler";
import hashtagsRouter from "./routes/hashtags";

const app = express();

app.use(express.json());

// Routes
app.use("/hashtags", hashtagsRouter);

app.get("/", (_req, res) => {
  res.redirect("/hashtags");
});

// Health check
app.get("/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

async function bootstrap(): Promise<void> {
  console.log("🚀 Starting Hashtag Tracker...");

  // 1. Run migrations
  console.log("[DB] Running migrations...");
  await db.migrate.latest({
    directory: "./src/db/migrations",
  });
  console.log("[DB] Migrations complete");

  // 2. Ensure the "matcha" hashtag is tracked
  const hashtagName = "matcha";
  let hashtag = await db("hashtags").where("name", hashtagName).first();

  if (!hashtag) {
    console.log(`[Init] Searching for hashtag #${hashtagName}...`);
    const igHashtagId = await searchHashtag(hashtagName);
    console.log(`[Init] Found IG hashtag ID: ${igHashtagId}`);

    [hashtag] = await db("hashtags")
      .insert({
        name: hashtagName,
        ig_hashtag_id: igHashtagId,
      })
      .returning("*");
  }

  console.log(`[Init] Tracking hashtag: #${hashtag.name} (${hashtag.ig_hashtag_id})`);

  // 3. Set up the queue and register workers
  const queue = getQueue();
  queue.process("SYNC_TOP_HASHTAG_MEDIA", syncMediaHandler);
  queue.process("SYNC_RECENT_HASHTAG_MEDIA", syncMediaHandler);
  queue.start();

  // 4. Kick off initial top media sync
  await queue.enqueue("SYNC_TOP_HASHTAG_MEDIA", {
    hashtag: hashtag.name,
    hashtagId: hashtag.ig_hashtag_id,
    dbHashtagId: hashtag.id,
    endpoint: "top_media",
  });

  // 5. Start cron scheduler for recurring recent media sync
  startScheduler([
    {
      hashtag: hashtag.name,
      hashtagId: hashtag.ig_hashtag_id,
      dbHashtagId: hashtag.id,
    },
  ]);

  // 6. Start Express server
  app.listen(config.server.port, () => {
    console.log(`[Server] Listening on port ${config.server.port}`);
    console.log(`[Server] API: http://localhost:${config.server.port}/hashtags`);
  });
}

bootstrap().catch((err) => {
  console.error("Fatal error during startup:", err);
  process.exit(1);
});
