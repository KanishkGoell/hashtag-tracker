import dotenv from "dotenv";
import path from "path";

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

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
