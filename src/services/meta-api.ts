import axios from "axios";
import { config } from "../config";

interface MetaMediaItem {
  id: string;
  media_type: string;
  timestamp: string;
  permalink: string;
  media_url?: string;
  caption?: string;
  like_count?: number;
  comments_count?: number;
}

interface MetaPaginatedResponse {
  data: MetaMediaItem[];
  paging?: {
    cursors?: { before: string; after: string };
    next?: string;
  };
}

const MAX_MEDIA_PER_SYNC = 500;
const PAGE_SIZE = 25;

/**
 * Searches for a hashtag and returns its IG hashtag ID.
 */
export async function searchHashtag(hashtagName: string): Promise<string> {
  const url = `${config.meta.baseUrl}/${config.meta.apiVersion}/ig_hashtag_search`;
  const response = await axios.get(url, {
    params: {
      user_id: config.meta.userId,
      q: hashtagName,
      access_token: config.meta.accessToken,
    },
  });

  const data = response.data?.data;
  if (!data || data.length === 0) {
    throw new Error(`Hashtag "${hashtagName}" not found`);
  }

  return data[0].id;
}

/**
 * Fetches media for a hashtag with full pagination support.
 * Handles up to MAX_MEDIA_PER_SYNC items.
 */
export async function fetchHashtagMedia(
  hashtagId: string,
  endpoint: "top_media" | "recent_media"
): Promise<MetaMediaItem[]> {
  const fields =
    "id,media_type,timestamp,permalink,media_url,caption,like_count,comments_count";

  let allMedia: MetaMediaItem[] = [];
  let nextUrl: string | null = null;

  // First request
  const initialUrl = `${config.meta.baseUrl}/${config.meta.apiVersion}/${hashtagId}/${endpoint}`;

  let currentUrl: string = initialUrl;
  let params: Record<string, string> | undefined = {
    user_id: config.meta.userId,
    fields,
    limit: PAGE_SIZE.toString(),
    access_token: config.meta.accessToken,
  };

  while (allMedia.length < MAX_MEDIA_PER_SYNC) {
    let response;
    try {
      response = await axios.get<MetaPaginatedResponse>(currentUrl, {
        params,
      });
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.data?.error) {
        const metaError = err.response.data.error;
        throw new Error(
          `Meta API error (${endpoint}): ${metaError.message} (code ${metaError.code})`
        );
      }
      throw err;
    }

    const items = response.data.data || [];
    allMedia = allMedia.concat(items);

    // Check for next page
    nextUrl = response.data.paging?.next || null;
    if (!nextUrl || items.length === 0) break;

    // Subsequent requests use the full `next` URL (includes cursor)
    currentUrl = nextUrl;
    params = undefined; // params are embedded in the next URL
  }

  return allMedia.slice(0, MAX_MEDIA_PER_SYNC);
}
