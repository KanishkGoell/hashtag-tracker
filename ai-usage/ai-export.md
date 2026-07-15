# AI Chat Session 1 — Architecture & Initial Setup
**Tool:** Claude (via Cursor IDE)  
**Date:** 2024-07-12  
**Duration:** ~25 minutes

---

## User

I need to build an Instagram hashtag media tracker. The system should:
- Track a specific hashtag ("matcha")
- Fetch top_media and recent_media from Meta's Graph API
- Store metadata in Postgres
- Download media assets to storage
- Avoid duplicates
- Expose a paginated read API

Stack: Express + TypeScript + Postgres. I want it structured so local infra (in-memory queue, local file storage) can be swapped for AWS (SQS, S3) later.

What's the right architecture here? I want to think through the layers before writing any code.

---

## Assistant

Good instinct to plan first. Here's how I'd layer this:

**1. API Layer** — Express routes. Just one endpoint: `GET /hashtags` with cursor/offset pagination.

**2. Ingestion Pipeline** — This is the core. Break it into:
- A **Meta API client** that handles pagination (cursor-based `next` URLs)
- A **sync worker** that orchestrates: fetch → deduplicate → download asset → persist
- A **queue** that decouples scheduling from execution

**3. Storage abstraction** — Interface with two implementations:
- `LocalStorageProvider` (writes to disk)
- `S3StorageProvider` (uses `@aws-sdk/client-s3`)

**4. Queue abstraction** — Same pattern:
- `InMemoryQueue` (array + setInterval polling)
- Future: `SQSQueue`

**5. Scheduling** — `node-cron` for the 3-hour recent_media sync. Enqueues a job rather than doing work directly.

**Deduplication strategy:** Use Instagram's `media_id` as a unique key in Postgres. Before insert, check existence. The unique constraint is your safety net.

**Pagination handling:** Meta's paginated responses include a `paging.next` URL. Follow it until either no `next` is returned or you hit 500 items (the cap mentioned in your requirements).

Want me to start scaffolding, or do you want to discuss the schema first?

---

## User

Let's discuss schema. What fields should I store? The assignment suggests media ID, caption, media_type, media_url, permalink. What would you add or skip?

---

## Assistant

Here's my recommendation:

**Keep (from Meta response):**
- `ig_media_id` — your dedup key, unique constraint
- `media_type` — IMAGE, VIDEO, CAROUSEL_ALBUM
- `caption` — nullable text, can be long
- `permalink` — the instagram.com link
- `media_url` — original CDN URL (these expire, which is exactly why you download)
- `like_count` — useful for ranking/analytics
- `comments_count` — same
- `timestamp` — when IG says it was posted (rename to `ig_timestamp` to avoid collision with your own timestamps)

**Add (system fields):**
- `id` — UUID primary key (don't use IG's media_id as PK, it's a string and external)
- `hashtag_id` — FK to a hashtags table (makes it multi-hashtag ready)
- `storage_key` — the path/key where the asset lives in storage
- `asset_downloaded` — boolean flag so you can retry failed downloads
- `source` — "top_media" or "recent_media" (useful to know provenance)
- `created_at` / `updated_at` — standard audit timestamps

**Skip:**
- `thumbnail_url` — only relevant for VIDEO, and you're downloading the full asset anyway
- `children` (for carousels) — adds complexity, carousel cover image is enough for v1

The `hashtags` table itself should track:
- `id`, `name`, `ig_hashtag_id`
- `last_top_sync_at`, `last_recent_sync_at` — helps you know when syncs ran

---

## User

Makes sense. The asset_downloaded flag is smart — I hadn't thought about partial failures. Let's scaffold this. Start with the project structure, package.json, and tsconfig.

---

## Assistant

Here's the structure I'd recommend:

```
src/
├── config/           — env-based config object
├── cron/             — node-cron scheduler
├── db/
│   ├── migrations/   — knex migration files
│   ├── connection.ts — knex instance
│   └── knexfile.ts
├── queue/
│   ├── queue.interface.ts
│   ├── in-memory-queue.ts
│   └── index.ts      — factory function
├── routes/
│   └── hashtags.ts   — GET /hashtags
├── services/
│   ├── meta-api.ts   — Graph API client
│   └── storage/
│       ├── storage.interface.ts
│       ├── local-storage.ts
│       ├── s3-storage.ts
│       └── index.ts  — factory
├── workers/
│   └── sync-media.worker.ts
└── index.ts          — bootstrap
```

Let me generate the `package.json`:

```json
{
  "name": "hashtag-tracker",
  "version": "1.0.0",
  "scripts": {
    "build": "tsc",
    "start": "node dist/index.js",
    "dev": "ts-node-dev --respawn src/index.ts",
    "migrate": "knex migrate:latest --knexfile src/db/knexfile.ts",
    "migrate:rollback": "knex migrate:rollback --knexfile src/db/knexfile.ts"
  },
  "dependencies": {
    "axios": "^1.7.2",
    "dotenv": "^16.4.5",
    "express": "^4.19.2",
    "knex": "^3.1.0",
    "node-cron": "^3.0.3",
    "pg": "^8.12.0",
    "uuid": "^9.0.1"
  },
  "devDependencies": {
    "@types/express": "^4.17.21",
    "@types/node": "^20.14.9",
    "@types/node-cron": "^3.0.11",
    "@types/uuid": "^9.0.8",
    "ts-node": "^10.9.2",
    "ts-node-dev": "^2.0.0",
    "typescript": "^5.5.3"
  }
}
```

I chose Knex over Prisma because it's lighter, gives you raw SQL access when needed, and the migration system is straightforward for a focused service like this.

---

## User

Good. Go ahead with the tsconfig and config module.

---

## Assistant

```typescript
// tsconfig.json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "commonjs",
    "lib": ["ES2020"],
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "declaration": true,
    "sourceMap": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist"]
}
```

```typescript
// src/config/index.ts
import dotenv from "dotenv";
dotenv.config();

export const config = {
  meta: {
    accessToken: process.env.META_ACCESS_TOKEN!,
    userId: process.env.META_USER_ID!,
    apiVersion: process.env.META_API_VERSION || "v24.0",
    baseUrl: `https://graph.facebook.com`,
  },
  db: {
    host: process.env.DATABASE_HOST || "localhost",
    port: parseInt(process.env.DATABASE_PORT || "5432", 10),
    database: process.env.DATABASE_NAME || "hashtag_tracker",
    user: process.env.DATABASE_USER || "postgres",
    password: process.env.DATABASE_PASSWORD || "postgres",
  },
  storage: {
    type: (process.env.STORAGE_TYPE || "local") as "local" | "s3",
    localPath: process.env.STORAGE_LOCAL_PATH || "./storage",
    s3: {
      region: process.env.AWS_REGION || "us-east-1",
      bucket: process.env.AWS_S3_BUCKET || "hashtag-tracker-media",
    },
  },
  server: {
    port: parseInt(process.env.PORT || "3000", 10),
  },
};
```

The non-null assertions (`!`) on `accessToken` and `userId` are intentional — the app should crash at startup if these aren't set rather than silently failing later during API calls.

---

## User

Perfect. Let's move to the database layer next.
