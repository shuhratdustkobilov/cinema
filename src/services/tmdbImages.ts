import type { MediaItem } from "../types/media.ts";
import { API_BASE_URL } from "./vylaApi.ts";

type ArtworkItem = Pick<MediaItem, "id" | "type" | "media_type">;

const backdropCache = new Map<string, Promise<string[]>>();

export function fetchTmdbBackdrops(item: ArtworkItem): Promise<string[]> {
  const mediaType =
    item.media_type === "tv" || item.type === "tv" ? "tv" : "movie";
  const cacheKey = mediaType + ":" + item.id;
  const cached = backdropCache.get(cacheKey);
  if (cached) return cached;

  const params = new URLSearchParams({
    id: String(item.id),
    type: mediaType,
  });

  const request = fetch(API_BASE_URL + "/api/images?" + params.toString(), {
    signal: AbortSignal.timeout(10000),
  })
    .then(async (response) => {
      if (!response.ok) return [];
      const data = (await response.json()) as { backdrops?: unknown };
      return Array.isArray(data.backdrops)
        ? data.backdrops.filter(
            (value): value is string =>
              typeof value === "string" &&
              value.startsWith("https://image.tmdb.org/"),
          )
        : [];
    })
    .catch((error: unknown) => {
      console.warn("[SHUHART] TMDB backdrops could not be loaded:", error);
      return [];
    });

  backdropCache.set(cacheKey, request);
  return request;
}
