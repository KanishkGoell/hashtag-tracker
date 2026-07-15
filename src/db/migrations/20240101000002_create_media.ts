import type { Knex } from "knex";

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable("media", (table) => {
    table.uuid("id").primary().defaultTo(knex.raw("gen_random_uuid()"));
    table
      .uuid("hashtag_id")
      .notNullable()
      .references("id")
      .inTable("hashtags")
      .onDelete("CASCADE");

    // Instagram media fields
    table.string("ig_media_id").notNullable().unique(); // dedup key
    table.string("media_type").notNullable(); // IMAGE, VIDEO, CAROUSEL_ALBUM
    table.text("caption").nullable();
    table.string("permalink").nullable();
    table.text("media_url").nullable(); // original URL from Meta
    table.integer("like_count").defaultTo(0);
    table.integer("comments_count").defaultTo(0);
    table.timestamp("ig_timestamp").nullable(); // timestamp from IG

    // Storage reference
    table.string("storage_key").nullable(); // path in local/S3 storage
    table.boolean("asset_downloaded").defaultTo(false);

    // Sync metadata
    table.string("source").notNullable(); // "top_media" or "recent_media"

    table.timestamps(true, true);

    // Indexes for query performance
    table.index(["hashtag_id", "created_at"]);
    table.index("ig_media_id");
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists("media");
}
