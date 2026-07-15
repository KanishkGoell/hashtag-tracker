import { Router, Request, Response } from "express";
import db from "../db/connection";

const router = Router();

/**
 * GET /hashtags
 *
 * Returns paginated media for tracked hashtags.
 * Query params:
 *   - page (default: 1)
 *   - limit (default: 20, max: 100)
 *   - hashtag (optional filter by hashtag name)
 *
 * Response:
 * {
 *   data: MediaItem[],
 *   pagination: { page, limit, total, totalPages }
 * }
 */
router.get("/", async (req: Request, res: Response) => {
  try {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
    const hashtagFilter = req.query.hashtag as string | undefined;

    const offset = (page - 1) * limit;

    // Build query
    let query = db("media")
      .join("hashtags", "media.hashtag_id", "hashtags.id")
      .select(
        "media.id",
        "media.ig_media_id",
        "media.media_type",
        "media.caption",
        "media.permalink",
        "media.media_url",
        "media.like_count",
        "media.comments_count",
        "media.ig_timestamp",
        "media.storage_key",
        "media.asset_downloaded",
        "media.source",
        "media.created_at",
        "hashtags.name as hashtag_name"
      );

    if (hashtagFilter) {
      query = query.where("hashtags.name", hashtagFilter);
    }

    // Get total count
    const countQuery = db("media")
      .join("hashtags", "media.hashtag_id", "hashtags.id");

    if (hashtagFilter) {
      countQuery.where("hashtags.name", hashtagFilter);
    }

    const [{ count }] = await countQuery.count("media.id as count");
    const total = parseInt(count as string, 10);

    // Get paginated data, ordered by creation time descending
    const data = await query
      .orderBy("media.created_at", "desc")
      .limit(limit)
      .offset(offset);

    res.json({
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("[API] Error fetching hashtag media:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
