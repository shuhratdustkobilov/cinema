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
    hero: "1",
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

  void request.then(values => { if (!values.length) backdropCache.delete(cacheKey); });
  backdropCache.set(cacheKey, request);
  return request;
}

let artworkActive = 0;
const artworkQueue: (() => void)[] = [];
async function queuedArtworkFetch(url: string): Promise<Response> {
  if (artworkActive >= 12) await new Promise<void>(resolve => artworkQueue.push(resolve));
  else artworkActive++;
  try { return await fetch(url, {signal: AbortSignal.timeout(10000)}); }
  finally { const next = artworkQueue.shift(); if (next) next(); else artworkActive--; }
}
type CatalogArtwork = {poster?: string; artwork?: string; logo?: string};
const artworkCache = new Map<string, Promise<CatalogArtwork>>();
const validArtwork = (v: unknown): string | undefined => typeof v === "string" && v.startsWith("https://image.tmdb.org/") ? v : undefined;
function readArtwork(key: string): CatalogArtwork | undefined {
  try { const entry = JSON.parse(localStorage.getItem("shuhart-artwork-v1:" + key) || "null");
    if (entry && entry.expires > Date.now()) return {poster: validArtwork(entry.poster), artwork: validArtwork(entry.artwork), logo: validArtwork(entry.logo)};
  } catch { /* storage unavailable */ }
}
function saveArtwork(key: string, data: CatalogArtwork) {
  if (!data.poster && !data.artwork && !data.logo) return;
  try { localStorage.setItem("shuhart-artwork-v1:" + key, JSON.stringify({...data, expires: Date.now() + 86400000})); } catch { /* storage unavailable */ }
}
export function readCachedArtwork(item: ArtworkItem): CatalogArtwork | undefined {
  return readArtwork((item.media_type || (item.type === "tv" ? "tv" : "movie")) + ":" + item.id);
}
export function fetchCatalogArtwork(item: ArtworkItem): Promise<{poster?: string; artwork?: string; logo?: string}> {
  const type = item.media_type || (item.type === "tv" ? "tv" : "movie");
  const key = type + ":" + item.id;
  const cached = artworkCache.get(key);
  if (cached) return cached;
  const stored = readArtwork(key);
  if (stored) return Promise.resolve(stored);
  const request = queuedArtworkFetch(API_BASE_URL + "/api/images?" + new URLSearchParams({id: String(item.id), type, artwork: "1"}))
    .then(async response => {
      if (!response.ok) throw new Error("Artwork unavailable");
      const data = await response.json();
      const valid = (v: unknown): string | undefined => typeof v === "string" && v.startsWith("https://image.tmdb.org/") ? v : undefined;
      const result = {poster: valid(data.poster), artwork: valid(data.artwork), logo: valid(data.logo)};
      saveArtwork(key, result);
      return result;
    }).catch(() => { artworkCache.delete(key); return {}; });
  artworkCache.set(key, request);
  return request;
}
