import type { MediaItem, MediaType, Season, WatchProgress } from "../types/media.ts";
import { API_BASE_URL } from "./vylaApi.ts";

const WATCHLIST_KEY = "vplay_watchlist";
const WATCHLIST_ITEMS_KEY = "vplay_watchlist_items";
const HISTORY_KEY = "vplay_history";

interface TmdbGenre {
  id: number;
  name: string;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const detailsCache = new Map<string, Promise<MediaItem | null>>();
const seasonCache = new Map<string, Promise<Season | null>>();
const genreCache = new Map<string, CacheEntry<TmdbGenre[]>>();

function getStoredWatchlistItems(): Record<number, MediaItem> {
  try {
    const raw = localStorage.getItem(WATCHLIST_ITEMS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveStoredWatchlistItems(items: Record<number, MediaItem>): void {
  try {
    localStorage.setItem(WATCHLIST_ITEMS_KEY, JSON.stringify(items));
  } catch {
    // Ignore quota errors
  }
}

async function requestTmdb<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch (error) {
    console.warn("[SHUHART] TMDB request failed:", path, error);
    return null;
  }
}

export async function getTmdbGenres(
  category: "movie" | "tv" | "anime",
): Promise<TmdbGenre[]> {
  if (category === "anime") {
    const [movieGenres, tvGenres] = await Promise.all([
      getTmdbGenres("movie"),
      getTmdbGenres("tv"),
    ]);
    const unique = new Map<number, TmdbGenre>();
    [...movieGenres, ...tvGenres].forEach((genre) => unique.set(genre.id, genre));
    return [...unique.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  const cached = genreCache.get(category);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const data = await requestTmdb<{ genres?: TmdbGenre[] }>(
    `/api/genres?type=${category}`,
  );
  const genres = Array.isArray(data?.genres) ? data.genres : [];
  if (genres.length) {
    genreCache.set(category, {
      value: genres,
      expiresAt: Date.now() + 24 * 60 * 60 * 1000,
    });
  }
  return genres;
}

/**
 * Load the full metadata record for one TMDB ID. The private Worker keeps the
 * TMDB API key server-side and maps TMDB's response into SHUHART's MediaItem.
 */
export async function getMediaDetails(
  id: number,
  type: MediaType = "movie",
  mediaType?: "movie" | "tv",
): Promise<MediaItem | null> {
  const resolvedMediaType =
    mediaType || (type === "tv" ? "tv" : type === "movie" ? "movie" : undefined);
  const key = `${type}:${resolvedMediaType || "auto"}:${id}`;
  const cached = detailsCache.get(key);
  if (cached) return cached;

  const params = new URLSearchParams({ id: String(id), type });
  if (resolvedMediaType) params.set("media_type", resolvedMediaType);

  const request = requestTmdb<{ result?: MediaItem | null }>(
    `/api/details?${params.toString()}`,
  ).then((data) => data?.result || null);

  detailsCache.set(key, request);
  const result = await request;
  if (!result) detailsCache.delete(key);
  return result;
}

/**
 * Fetch a TV season's episodes from TMDB. Episode data is requested only when
 * a user opens a series and selects a season.
 */
export async function getMediaSeason(
  id: number,
  seasonNumber: number,
): Promise<Season | null> {
  const key = `${id}:${seasonNumber}`;
  const cached = seasonCache.get(key);
  if (cached) return cached;

  const params = new URLSearchParams({
    id: String(id),
    season: String(seasonNumber),
  });
  const request = requestTmdb<{ result?: Season | null }>(
    `/api/season?${params.toString()}`,
  ).then((data) => data?.result || null);
  seasonCache.set(key, request);

  const result = await request;
  if (!result) seasonCache.delete(key);
  return result;
}

/**
 * Search and browse the live TMDB catalogue. The old bundled library is no
 * longer the source of truth for search, category pages or discovery shelves.
 */
export async function getMediaList({
  category = "all",
  query = "",
  genre = "",
}: {
  category?: "all" | MediaType | "watchlist";
  query?: string;
  genre?: string;
} = {}): Promise<MediaItem[]> {
  if (category === "watchlist") {
    const ids = getWatchlistIds();
    const stored = getStoredWatchlistItems();
    const results = await Promise.all(
      ids.map(async (id) => {
        const saved = stored[id];
        const type = saved?.type || "movie";
        const item = await getMediaDetails(
          id,
          type,
          saved?.media_type || (type === "tv" ? "tv" : type === "movie" ? "movie" : undefined),
        );
        return item || saved || null;
      }),
    );
    return results.filter((item): item is MediaItem => Boolean(item));
  }

  const trimmedQuery = query.trim();
  let items: MediaItem[] = [];

  if (trimmedQuery) {
    const params = new URLSearchParams({ query: trimmedQuery, page: "1" });
    const data = await requestTmdb<{ results?: MediaItem[] }>(
      `/api/search?${params.toString()}`,
    );
    items = Array.isArray(data?.results) ? data.results : [];
    if (category !== "all") {
      items = items.filter((item) => item.type === category);
    }
  } else if (genre && genre !== "All" && category !== "anime") {
    const genres = await getTmdbGenres(category === "tv" ? "tv" : "movie");
    const selected = genres.find(
      (item) => item.name.toLocaleLowerCase() === genre.toLocaleLowerCase(),
    );
    if (selected) {
      const params = new URLSearchParams({
        type: category === "tv" ? "tv" : "movie",
        with_genres: String(selected.id),
        page: "1",
      });
      const data = await requestTmdb<{ results?: MediaItem[] }>(
        `/api/popular?${params.toString()}`,
      );
      items = Array.isArray(data?.results) ? data.results : [];
    }
  }

  if (!items.length && !trimmedQuery && !(genre && genre !== "All" && category !== "anime")) {
    const type = category === "all" ? "all" : category;
    const data = await requestTmdb<{ results?: MediaItem[] }>(
      `/api/trending?type=${encodeURIComponent(type)}&page=1`,
    );
    items = Array.isArray(data?.results) ? data.results : [];
  }

  if (genre && genre !== "All") {
    items = items.filter((item) =>
      item.genres.some((value) =>
        value.toLocaleLowerCase().includes(genre.toLocaleLowerCase()),
      ),
    );
  }

  return items;
}

/** Fetch live trending or popular shelves from TMDB through the Worker. */
export async function fetchShelf(
  type: "trending" | "popular",
  mediaType: "movie" | "tv" | "anime" | "all",
  limit = 20,
): Promise<MediaItem[]> {
  const data = await requestTmdb<{ results?: MediaItem[] }>(
    `/api/${type}?type=${encodeURIComponent(mediaType)}&page=1`,
  );
  const results = Array.isArray(data?.results) ? data.results : [];
  return results.slice(0, limit);
}

// ── Watchlist helpers ─────────────────────────────────────────────────────────
export function getWatchlistIds(): number[] {
  try {
    const raw = localStorage.getItem(WATCHLIST_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function isItemInWatchlist(id: number): boolean {
  return getWatchlistIds().includes(id);
}

export function toggleWatchlist(id: number, item?: MediaItem): boolean {
  const ids = getWatchlistIds();
  const index = ids.indexOf(id);
  let isAdded = false;
  const storedItems = getStoredWatchlistItems();

  if (index > -1) {
    ids.splice(index, 1);
    delete storedItems[id];
    isAdded = false;
  } else {
    ids.push(id);
    if (item) storedItems[id] = item;
    isAdded = true;
  }

  localStorage.setItem(WATCHLIST_KEY, JSON.stringify(ids));
  saveStoredWatchlistItems(storedItems);
  return isAdded;
}

// ── Watch history helpers ─────────────────────────────────────────────────────
export function getWatchHistory(): WatchProgress[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveWatchProgress(progress: WatchProgress): void {
  const history = getWatchHistory().filter(
    (item) => item.mediaId !== progress.mediaId,
  );
  history.unshift(progress);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 30)));
}
