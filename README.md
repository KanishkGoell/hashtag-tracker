# Hashtag Tracker

Instagram hashtag media ingestion pipeline built with Express, TypeScript, and Postgres.

---

## setup

### Prerequisites

- Node.js 18+
- PostgreSQL 14+
- npm or yarn

### Installation

```bash
# Install dependencies
npm install

# Copy environment variables
cp .env.example .env
# Edit .env with your values (defaults work for local Postgres)

# Create the database
createdb hashtag_tracker

# Run database migrations
npm run migrate

# Start in development mode (with hot reload)
npm run dev

# OR build and run production
npm run build
npm start
```

### Verifying it works

1. The server starts on `http://localhost:3000`
2. On first boot it:
  - Runs migrations to create `hashtags` and `media` tables
  - Searches Meta for the `matcha` hashtag ID
  - Enqueues an initial `top_media` sync job
  - Starts a cron job that syncs `recent_media` every 3 hours
3. Query the API:

```bash
# Health check
curl http://localhost:3000/health

# Get paginated media (defaults: page=1, limit=20)
curl "http://localhost:3000/hashtags"

# With pagination
curl "http://localhost:3000/hashtags?page=2&limit=50"

# Filter by hashtag name
curl "http://localhost:3000/hashtags?hashtag=matcha"
```

---

## vars


| Variable                | Description                   | Default                  |
| ----------------------- | ----------------------------- | ------------------------ |
| `META_ACCESS_TOKEN`     | Instagram page token          | (provided in assignment) |
| `META_USER_ID`          | Instagram business account ID | `17841413741308252`      |
| `META_API_VERSION`      | Graph API version             | `v24.0`                  |
| `DATABASE_HOST`         | Postgres host                 | `localhost`              |
| `DATABASE_PORT`         | Postgres port                 | `5432`                   |
| `DATABASE_NAME`         | Postgres database name        | `hashtag_tracker`        |
| `DATABASE_USER`         | Postgres user                 | `postgres`               |
| `DATABASE_PASSWORD`     | Postgres password             | `postgres`               |
| `STORAGE_TYPE`          | `local` or `s3`               | `local`                  |
| `STORAGE_LOCAL_PATH`    | Path for local file storage   | `./storage`              |
| `AWS_REGION`            | AWS region (if using S3)      | `us-east-1`              |
| `AWS_S3_BUCKET`         | S3 bucket name                | `hashtag-tracker-media`  |
| `AWS_ACCESS_KEY_ID`     | AWS key (if using S3)         | —                        |
| `AWS_SECRET_ACCESS_KEY` | AWS secret (if using S3)      | —                        |
| `PORT`                  | Express server port           | `3000`                   |


---

## tradeoffs

### Architecture Decisions

1. **In-memory queue over SQS**: Keeps the local dev experience simple. The `IQueue` interface means swapping in an SQS adapter requires zero changes to worker code — only a new implementation class and a factory switch.
2. **Local file storage over S3**: Same pattern — `IStorageProvider` interface with `LocalStorageProvider` and `S3StorageProvider` implementations. Toggle via `STORAGE_TYPE` env var.
3. **Sequential job processing**: The in-memory queue processes one job at a time. This avoids rate-limiting issues with Meta's API. In production with SQS, you'd configure concurrency and backoff via the queue service.
4. **Knex over raw SQL or a full ORM**: Knex provides typed migrations, a clean query builder, and stays lightweight. It avoids the overhead of Prisma/TypeORM for a focused service like this.
5. **Deduplication by `ig_media_id`**: Unique constraint on the `ig_media_id` column. Before each insert, we check for existence. This handles the overlap between `top_media` and `recent_media` results cleanly.
6. **Asset download inline with sync**: Media assets are downloaded during the sync job rather than in a separate pipeline. For 500 items this is acceptable; at scale you'd split download into a separate queue job with retry logic.
7. **No retry/dead-letter queue**: The in-memory queue logs failures but doesn't retry. In production, SQS provides retry policies and DLQs out of the box.

### Database Schema Rationale

- `**ig_media_id` (unique)**: The deduplication key. Even if the same media appears in both `top_media` and `recent_media`, it's stored once.
- `**source` column**: Records whether the item was first ingested via `top_media` or `recent_media` — useful for analytics.
- `**storage_key`**: Decouples the storage backend from the record. The key format is `{hashtag}/{ig_media_id}.{ext}`.
- `**asset_downloaded` flag**: Allows re-running failed downloads without re-fetching metadata.
- **Composite index on `(hashtag_id, created_at)`**: Optimizes the paginated API query which orders by creation time and filters by hashtag.

### What I'd add with more time

- Retry logic with exponential backoff for Meta API and asset downloads
- Separate download worker for parallelized asset fetching
- Rate limiter middleware for the API
- Request validation (zod or joi)
- Structured logging (pino)
- Docker Compose for Postgres + app
- Integration tests against a test database
- Monitoring: job success/failure metrics, API latency

---

## ai-usage

### Tools used

- **Claude** (via Cursor IDE): Used as a pair-programming partner for architecture discussion, code generation, and reviewing edge cases.

### What AI helped with

- Initial project scaffolding (package.json, tsconfig, folder structure)
- Migration file generation and schema refinement
- Boilerplate for interfaces (storage, queue)
- Express route setup and pagination logic
- Identifying edge cases and failure modes

### What I reviewed / wrote myself

- Architecture decisions (queue interface, storage abstraction, dedup strategy)
- Database schema design and field selection rationale (which fields to keep vs skip)
- Meta API pagination handling — I confirmed the cursor-based `next` URL pattern from Meta's docs
- Tradeoff analysis (batch insert vs per-item, offset vs cursor pagination)
- Worker flow design (fetch → dedup → download → store)
- Error handling strategy (fail fast vs partial results)
- All code was reviewed line-by-line before committing

