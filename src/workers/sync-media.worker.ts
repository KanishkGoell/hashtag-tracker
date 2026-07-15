import axios from "axios";
import path from "path";
import db from "../db/connection";
import { fetchHashtagMedia } from "../services/meta-api";
import { getStorage } from "../services/storage";

interface SyncPayload {
  hashtag: string;
  hashtagId: string;
  dbHashtagId: string;
  endpoint: "top_media" | "recent_media";
}

/**
 * Worker handler: fetches media from Meta, deduplicates, stores metadata,
 * and downloads/uploads media assets to storage.
 */
export async function syncMediaHandler(
  payload: Record<string, unknown>
): Promise<void> {
  const { hashtag, hashtagId, dbHashtagId, endpoint } = payload as unknown as SyncPayload;

  console.log(`[Worker] Starting sync for #${hashtag} (${endpoint})`);

  // 1. Fetch media from Meta (handles pagination up to 500 items)
  const mediaItems = await fetchHashtagMedia(hashtagId, endpoint);
  console.log(`[Worker] Fetched ${mediaItems.length} items from ${endpoint}`);

  let inserted = 0;
  let skipped = 0;

  for (const item of mediaItems) {
    // 2. Check for duplicates using ig_media_id
    const existing = await db("media")
      .where("ig_media_id", item.id)
      .first();

    if (existing) {
      skipped++;
      continue;
    }

    // 3. Determine storage key for the asset
    const ext = getExtension(item.media_type);
    const storageKey = `${hashtag}/${item.id}${ext}`;

    // 4. Download and upload media asset (if URL available)
    let assetDownloaded = false;
    if (item.media_url) {
      try {
        const response = await axios.get(item.media_url, {
          responseType: "arraybuffer",
          timeout: 30000,
        });
        const buffer = Buffer.from(response.data);
        const contentTypeHeader = response.headers["content-type"];
        const contentType =
          typeof contentTypeHeader === "string"
            ? contentTypeHeader
            : "application/octet-stream";

        const storage = getStorage();
        await storage.upload(storageKey, buffer, contentType);
        assetDownloaded = true;
      } catch (err) {
        console.warn(`[Worker] Failed to download asset for ${item.id}:`, err);
      }
    }

    // 5. Insert media record
    await db("media").insert({
      hashtag_id: dbHashtagId,
      ig_media_id: item.id,
      media_type: item.media_type,
      caption: item.caption || null,
      permalink: item.permalink || null,
      media_url: item.media_url || null,
      like_count: item.like_count || 0,
      comments_count: item.comments_count || 0,
      ig_timestamp: item.timestamp ? new Date(item.timestamp) : null,
      storage_key: assetDownloaded ? storageKey : null,
      asset_downloaded: assetDownloaded,
      source: endpoint,
    });

    inserted++;
  }

  // 6. Update last sync timestamp on hashtag record
  const syncColumn =
    endpoint === "top_media" ? "last_top_sync_at" : "last_recent_sync_at";
  await db("hashtags").where("id", dbHashtagId).update({
    [syncColumn]: new Date(),
  });

  console.log(
    `[Worker] Sync complete for #${hashtag} (${endpoint}): ${inserted} inserted, ${skipped} skipped (duplicates)`
  );
}

function getExtension(mediaType: string): string {
  switch (mediaType) {
    case "VIDEO":
      return ".mp4";
    case "IMAGE":
      return ".jpg";
    case "CAROUSEL_ALBUM":
      return ".jpg";
    default:
      return ".bin";
  }
}
