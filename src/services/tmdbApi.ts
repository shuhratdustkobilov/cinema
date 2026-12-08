import { MEDIA_LIBRARY } from "../data/library.ts";
import type { MediaItem, MediaType, WatchProgress } from "../types/media.ts";

const WATCHLIST_KEY = "vplay_watchlist";
const WATCHLIST_ITEMS_KEY = "vplay_watchlist_items";
const HISTORY_KEY = "vplay_history";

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

/**
 * Returns all media items, fetching live from TMDB via the worker.
 * Falls back to MEDIA_LIBRARY if the worker is unreachable.
 */
/**
 * Returns only titles explicitly maintained in SHUHART's single library.
 * Search, categories and watchlist never fetch or inject external TMDB titles.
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
  let items = [...MEDIA_LIBRARY];

  if (category === "watchlist") {
    const savedIds = new Set(getWatchlistIds());
    items = items.filter((item) => savedIds.has(item.id));
  } else if (category !== "all") {
    items = items.filter((item) => item.type === category);
  }

  const q = query.trim().toLocaleLowerCase();
  if (q) {
    items = items.filter((item) =>
      [item.title, item.original_title ?? "", item.overview, ...item.genres]
        .some((value) => value.toLocaleLowerCase().includes(q)),
    );
  }

  if (genre && genre !== "All") {
    const selected = genre.toLocaleLowerCase();
    items = items.filter((item) =>
      item.genres.some((value) => value.toLocaleLowerCase().includes(selected)),
    );
  }

  return items;
}

/**
 * Fetch a full shelf of live items from the worker.
 * Returns MEDIA_LIBRARY filtered by type as fallback.
 */
/**
 * Builds home shelves from the local library, never from remote discovery.
 */
export async function fetchShelf(
  type: "trending" | "popular",
  mediaType: "movie" | "tv" | "anime" | "all",
  limit = 20,
): Promise<MediaItem[]> {
  let items = [...MEDIA_LIBRARY];
  if (mediaType !== "all") {
    items = items.filter((item) => item.type === mediaType);
  }

  if (type === "trending") {
    items.sort((a, b) => b.vote_average - a.vote_average);
  } else {
    items.sort((a, b) => (b.vote_count ?? 0) - (a.vote_count ?? 0));
  }

  return items.slice(0, limit);
}

/**
 * Find media by TMDB ID — check curated first, then live fetch from worker
 */
export function getMediaById(id: number): MediaItem | undefined {
  return MEDIA_LIBRARY.find((m) => m.id === id);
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
    if (item) {
      storedItems[id] = item;
    }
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
    (p) => p.mediaId !== progress.mediaId,
  );
  history.unshift(progress);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 30)));
}
