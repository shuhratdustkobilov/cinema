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

let artworkActive = 0;
const artworkQueue: (() => void)[] = [];
async function queuedArtworkFetch(url: string): Promise<Response> {
  if (artworkActive >= 4) await new Promise<void>(resolve => artworkQueue.push(resolve));
  artworkActive++;
  try { return await fetch(url, {signal: AbortSignal.timeout(10000)}); }
  finally { artworkActive--; artworkQueue.shift()?.(); }
}
const artworkCache = new Map<string, Promise<{poster?: string; artwork?: string; logo?: string}>>();
export function fetchCatalogArtwork(item: ArtworkItem): Promise<{poster?: string; artwork?: string; logo?: string}> {
  const type = item.media_type || (item.type === "tv" ? "tv" : "movie");
  const key = type + ":" + item.id;
  const cached = artworkCache.get(key);
  if (cached) return cached;
  const request = queuedArtworkFetch(API_BASE_URL + "/api/images?" + new URLSearchParams({id: String(item.id), type, artwork: "1"}))
    .then(async response => {
      if (!response.ok) throw new Error("Artwork unavailable");
      const data = await response.json();
      const valid = (v: unknown): string | undefined => typeof v === "string" && v.startsWith("https://image.tmdb.org/") ? v : undefined;
      return {poster: valid(data.poster), artwork: valid(data.artwork), logo: valid(data.logo)};
    }).catch(() => { artworkCache.delete(key); return {}; });
  artworkCache.set(key, request);
  return request;
}
