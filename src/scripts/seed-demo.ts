import db from "../db/connection";

const DEMO_MEDIA = [
  {
    ig_media_id: "demo_matcha_001",
    media_type: "IMAGE",
    caption: "Morning ritual: ceremonial grade matcha with oat milk",
    permalink: "https://www.instagram.com/p/demo001/",
    media_url: "https://example.com/matcha-001.jpg",
    like_count: 1240,
    comments_count: 87,
    source: "top_media",
  },
  {
    ig_media_id: "demo_matcha_002",
    media_type: "VIDEO",
    caption: "How to whisk the perfect matcha — 60 second tutorial",
    permalink: "https://www.instagram.com/p/demo002/",
    media_url: "https://example.com/matcha-002.mp4",
    like_count: 3890,
    comments_count: 214,
    source: "top_media",
  },
  {
    ig_media_id: "demo_matcha_003",
    media_type: "CAROUSEL_ALBUM",
    caption: "3 matcha cafes in Tokyo you need to visit",
    permalink: "https://www.instagram.com/p/demo003/",
    media_url: "https://example.com/matcha-003.jpg",
    like_count: 2105,
    comments_count: 156,
    source: "recent_media",
  },
  {
    ig_media_id: "demo_matcha_004",
    media_type: "IMAGE",
    caption: "Iced matcha latte season is here",
    permalink: "https://www.instagram.com/p/demo004/",
    media_url: "https://example.com/matcha-004.jpg",
    like_count: 876,
    comments_count: 42,
    source: "recent_media",
  },
  {
    ig_media_id: "demo_matcha_005",
    media_type: "IMAGE",
    caption: "Homemade matcha tiramisu — recipe in comments",
    permalink: "https://www.instagram.com/p/demo005/",
    media_url: "https://example.com/matcha-005.jpg",
    like_count: 4521,
    comments_count: 389,
    source: "top_media",
  },
];

async function seedDemo(): Promise<void> {
  let hashtag = await db("hashtags").where("name", "matcha").first();

  if (!hashtag) {
    [hashtag] = await db("hashtags")
      .insert({
        name: "matcha",
        ig_hashtag_id: "17842236959007544",
      })
      .returning("*");
  }

  const [{ count }] = await db("media").count("* as count");
  if (parseInt(count as string, 10) > 0) {
    console.log("Media table already has data — skipping seed.");
    return;
  }

  const now = new Date();
  await db("media").insert(
    DEMO_MEDIA.map((item, index) => ({
      hashtag_id: hashtag.id,
      ...item,
      ig_timestamp: new Date(now.getTime() - index * 3600_000),
      storage_key: null,
      asset_downloaded: false,
    }))
  );

  await db("hashtags").where("id", hashtag.id).update({
    last_top_sync_at: now,
    last_recent_sync_at: now,
  });

  console.log(`Seeded ${DEMO_MEDIA.length} demo media items for #matcha`);
}

seedDemo()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await db.destroy();
  });
