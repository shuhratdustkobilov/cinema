import { readAccountStorage, writeAccountStorage, accountStorageKey } from "./accountAuth.ts";
import { catalogKey, entityType, franchiseCard, isCatalogPart, isPublished, rankCatalog, searchTitleScore, type FranchisePart } from "./catalogSearch.ts";
import type { MediaItem, MediaType, WatchProgress } from "../types/media.ts";
import { API_BASE_URL } from "./vylaApi.ts";

const WATCHLIST_KEY = "vplay_watchlist";
const WATCHLIST_ITEMS_KEY = "vplay_watchlist_items";
const HISTORY_KEY = "vplay_history";

/**
 * SHUHART catalogue shelves. Add a public TMDB List ID to activate a shelf.
 * The list's order is preserved on the site. Empty IDs remain hidden.
 */
export type TmdbCustomShelfVariant = "landscape" | "poster" | "editorial";

export interface TmdbCustomShelfConfig {
  key: string;
  title: string;
  listId: string;
  limit: number;
  mediaType?: MediaType | "all";
  variant?: TmdbCustomShelfVariant;
  showRank?: boolean;
}

export interface TmdbCustomShelfData extends TmdbCustomShelfConfig {
  items: MediaItem[];
}

export const TMDB_CUSTOM_LISTS: TmdbCustomShelfConfig[] = [
  { key: "topMovies", title: "Top 10 Movies", listId: "8726235", limit: 10, mediaType: "movie", variant: "editorial" },
  { key: "topDrama", title: "Top 10 Drama", listId: "", limit: 10, variant: "poster", showRank: true },
  { key: "trending", title: "Trending", listId: "", limit: 20, variant: "landscape" },
  { key: "drama", title: "Drama", listId: "", limit: 20, variant: "landscape" },
  { key: "topTv", title: "Top 10 TV Shows", listId: "", limit: 10, mediaType: "tv", variant: "poster", showRank: true },
  { key: "topAnime", title: "Top 10 Anime", listId: "", limit: 10, mediaType: "anime", variant: "poster", showRank: true },
];

export const TMDB_CUSTOM_LIST_ID = "";

type PublicCatalogEntry = {items: MediaItem[]; savedAt: number};
const publicCatalogMemory = new Map<string, PublicCatalogEntry>();
const publicCatalogPending = new Map<string, Promise<MediaItem[]>>();
const PUBLIC_TTL = 5 * 60 * 1000;
const PUBLIC_MAX_AGE = 24 * 60 * 60 * 1000;
export function readPublicCatalog(key: string): MediaItem[] | undefined {
  return readPublicEntry(key)?.items;
}
function readPublicEntry(key: string): PublicCatalogEntry | undefined {
  let entry = publicCatalogMemory.get(key);
  if (!entry) {
    try {
      const stored = JSON.parse(localStorage.getItem("shuhart-public-v1:" + key) || "null");
      if (stored && Array.isArray(stored.items) && typeof stored.savedAt === "number") {
        entry = stored;
        publicCatalogMemory.set(key, stored);
      }
    } catch { /* storage unavailable */ }
  }
  return entry && Date.now() - entry.savedAt < PUBLIC_MAX_AGE ? entry : undefined;
}
async function loadPublicCatalog(key: string, path: string, force = false): Promise<MediaItem[]> {
  const cached = readPublicEntry(key);
  if (!force && cached && Date.now() - cached.savedAt < PUBLIC_TTL) return cached.items;
  const pending = publicCatalogPending.get(key);
  if (pending) return pending;
  const request = requestTmdb<{ results?: MediaItem[]; complete?: boolean }>(path).then(data => {
    if (!Array.isArray(data?.results)) return cached?.items || [];
    if (data.complete === false) {
      const combined = new Map((cached?.items ?? []).map(item => [catalogKey(item), item]));
      for (const item of data.results) combined.set(catalogKey(item), item);
      // Retry incomplete partitions after a short delay; leave the last good disk copy intact.
      const items = [...combined.values()];
      publicCatalogMemory.set(key, { items, savedAt: Date.now() - PUBLIC_TTL + 15000 });
      return items;
    }
    const items = cached && JSON.stringify(cached.items) === JSON.stringify(data.results) ? cached.items : data.results;
    const entry = {items, savedAt: Date.now()};
    publicCatalogMemory.set(key, entry);
    try { localStorage.setItem("shuhart-public-v1:" + key, JSON.stringify(entry)); } catch { /* storage unavailable */ }
    return items;
  }).finally(() => publicCatalogPending.delete(key));
  publicCatalogPending.set(key, request);
  return request;
}
export function readCachedShelf(type: "trending" | "popular", mediaType: "movie" | "tv" | "anime" | "all"): MediaItem[] {
  return (readPublicCatalog(type + ":" + mediaType) || []).slice(0, 20);
}
export function readCachedCustomShelves(): TmdbCustomShelfData[] {
  return TMDB_CUSTOM_LISTS.filter(s => s.listId.trim()).flatMap(s => {
    const items = readPublicCatalog("custom:" + s.listId.trim());
    return items ? [{...s, items: items.filter(item => !s.mediaType || s.mediaType === "all" || item.type === s.mediaType).slice(0, s.limit)}] : [];
  });
}
const detailsCache = new Map<string, Promise<MediaItem | null>>();

function getStoredWatchlistItems(): Record<number, MediaItem> {
  try {
    const raw = readAccountStorage(WATCHLIST_ITEMS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveStoredWatchlistItems(items: Record<number, MediaItem>): void {
  try {
    writeAccountStorage(WATCHLIST_ITEMS_KEY, JSON.stringify(items));
  } catch {
    // Ignore quota errors
  }
}

async function requestTmdb<T>(path: string, forceRefresh = false, signal?: AbortSignal): Promise<T | null> {
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12_000)]) : AbortSignal.timeout(12_000),
      ...(forceRefresh ? {cache: "no-store" as const} : {}),
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch (error) {
    if (!signal?.aborted) console.warn("[SHUHART] TMDB request failed:", path.split("?")[0], error);
    return null;
  }
}

/**
 * Load one public TMDB v4 Custom List. Lists are cached independently so
 * changing one catalogue does not invalidate every other shelf.
 */
export async function getTmdbCustomList(
  listId: string,
  forceRefresh = false,
): Promise<MediaItem[]> {
  const id = listId.trim();
  if (!id) return [];

  const params = new URLSearchParams({id, language: "en-US", all: "1"});
  return loadPublicCatalog("custom:" + id, "/api/custom-list?" + params.toString(), forceRefresh);
}

/** Load every configured public Custom List in the order defined above. */
export async function getTmdbCustomShelves(): Promise<TmdbCustomShelfData[]> {
  const configured = TMDB_CUSTOM_LISTS.filter((shelf) => shelf.listId.trim());
  return Promise.all(
    configured.map(async (shelf) => {
      const listItems = await getTmdbCustomList(shelf.listId);
      const filtered =
        shelf.mediaType && shelf.mediaType !== "all"
          ? listItems.filter((item) => item.type === shelf.mediaType)
          : listItems;
      return {
        ...shelf,
        items: filtered.slice(0, Math.max(0, shelf.limit)),
      };
    }),
  );
}

/** Backwards-compatible helper for the original single-list configuration. */
export async function getTmdbCustomCatalog(
  forceRefresh = false,
): Promise<MediaItem[]> {
  return getTmdbCustomList(TMDB_CUSTOM_LIST_ID, forceRefresh);
}

/**
 * Load the full metadata record for one TMDB ID. The private Worker keeps the
 * TMDB API key server-side and maps TMDB's response into SHUHART's MediaItem.
 */
export async function getMediaDetails(
  id: number,
  type: MediaType = "movie",
  mediaType?: "movie" | "tv",
  forceRefresh = false,
): Promise<MediaItem | null> {
  const resolvedMediaType =
    mediaType || (type === "tv" ? "tv" : type === "movie" ? "movie" : undefined);
  const key = `${type}:${resolvedMediaType || "auto"}:${id}`;
  const cached = detailsCache.get(key);
  if (cached && !forceRefresh) return cached;

  const params = new URLSearchParams({ id: String(id), type });
  if (forceRefresh) params.set("_refresh", String(Date.now()));
  if (resolvedMediaType) params.set("media_type", resolvedMediaType);

  const request = requestTmdb<{ result?: MediaItem | null }>(
    `/api/details?${params.toString()}`, forceRefresh,
  ).then((data) => data?.result || null);

  detailsCache.set(key, request);
  const result = await request;
  if ((!result || !(result.cast?.length || result.crew?.length)) && detailsCache.get(key) === request) detailsCache.delete(key);
  return result;
}

// Keep a catalogue of public, navigable franchise cards already shown in this
// session. Do not import watch history, personal lists or arbitrary detail URLs.
const publicParts = new Map<string, MediaItem>();
export function rememberFranchise(group: { name?: string; results: FranchisePart[] }) {
  const name = group.name?.replace(/\s+collection$/i, "");
  for (const part of group.results) {
    const card = franchiseCard(part, name);
    if (card) publicParts.set(catalogKey(card), card);
  }
}

const indexTypes = ["collections", "movie", "tv", "anime"] as const;
const indexKey = (type: string) => "search-v2:" + type;
const listIds = [...new Set([...TMDB_CUSTOM_LISTS.map(shelf => shelf.listId), TMDB_CUSTOM_LIST_ID].filter(Boolean))];

export function cachedSearchItems() {
  return [
    ...indexTypes.flatMap(type => readPublicCatalog(indexKey(type)) ?? []),
    ...listIds.flatMap(id => readPublicCatalog("custom:" + id) ?? []),
    ...publicParts.values(),
  ];
}

type SearchOptions = {
  shelves?: MediaItem[];
  onResults?: (items: MediaItem[]) => void;
  signal?: AbortSignal;
};

async function searchCatalog(query: string, { shelves = [], onResults, signal }: SearchOptions) {
  const known = new Map<string, MediaItem>();
  const include = (items: MediaItem[]) => {
    for (const item of items) {
      const key = catalogKey(item);
      const current = known.get(key);
      if (!current || item.collection_title || item.alternative_titles?.length) {
        known.set(key, current ? {
          ...current,
          collection_title: item.collection_title || current.collection_title,
          alternative_titles: [...new Set([...(current.alternative_titles ?? []), ...(item.alternative_titles ?? [])])],
        } : item);
      }
    }
  };
  include(shelves);
  include([...publicParts.values()]);

  // The former client loop spent the entire discovery budget before the
  // franchise request. Each public index partition is now cached independently.
  const sources = [
    ...listIds.map(id => getTmdbCustomList(id)),
    ...indexTypes.map(type => loadPublicCatalog(indexKey(type), "/api/search-index?type=" + type)),
    fetchHomeHero(),
    getMediaDetails(278, "movie").then(item => item ? [item] : []),
  ];
  await Promise.allSettled(sources.map(async source => {
    const rows = await source;
    if (signal?.aborted || !rows.length) return;
    include(rows);
    if (onResults) onResults(rankCatalog(query, [...known.values()]));
  }));
  if (signal?.aborted) return [];
  const catalog = [...known.values()];
  const direct = rankCatalog(query, catalog);
  if (query.length < 3 || /\s(?:19|20)\d{2}\s*$/.test(query)) return direct;

  // Provider search can resolve translated titles, but only the exact
  // media type + ID already in this catalogue is eligible for display.
  const aliases = requestTmdb<{ results?: MediaItem[]; editorial?: string[] }>(
    "/api/search?scope=catalogue&query=" + encodeURIComponent(query) + "&page=1", false, signal,
  ).then(data => (data?.results ?? []).flatMap(candidate => {
    const key = catalogKey(candidate);
    const local = known.get(key);
    if (local) return [local];
    if (isPublished(candidate) || data?.editorial?.includes(key)) return [candidate];
    return [];
  }));

  // One representative per known collection. Never fan out from every
  // partial match while the user is still typing.
  const seeds = new Map<string, MediaItem>();
  for (const item of direct) {
    const score = searchTitleScore(item, query);
    if (score < 60 && !item.collection_title) continue;
    const key = item.collection_title || catalogKey(item);
    if (!seeds.has(key)) seeds.set(key, item);
    if (seeds.size === 2) break;
  }
  const groups = [...seeds.values()].map(async seed => {
    const group = await requestTmdb<{ name?: string; results?: FranchisePart[] }>(
      "/api/franchise?id=" + seed.id + "&type=" + entityType(seed), false, signal,
    );
    const parts = group?.results?.filter(isCatalogPart) ?? [];
    if (signal?.aborted || !parts.some(p => p.type + ":" + p.id === catalogKey(seed))) return [];
    const collection = group?.name?.replace(/\s+collection$/i, "");
    const isSeriesQuery = !!collection && searchTitleScore({ title: collection }, query) >= 25;
    const results: MediaItem[] = [];
    const missing: FranchisePart[] = [];
    for (const part of parts) {
      const existing = known.get(part.type + ":" + part.id);
      const card = existing || franchiseCard(part, collection);
      if (!isSeriesQuery && !searchTitleScore({ title: part.title, alternative_titles: part.aliases }, query)) continue;
      if (card) results.push(card);
      else missing.push(part);
    }
    // Older R2 entries lack posters. Resolve those by ID only and reject a
    // media-type fallback to a different work with the same numeric ID.
    for (let i = 0; i < missing.length && !signal?.aborted; i += 4) {
      await Promise.allSettled(missing.slice(i, i + 4).map(async part => {
        const item = await getMediaDetails(part.id, part.type, part.type);
        if (item && catalogKey(item) === part.type + ":" + part.id) results.push(item);
      }));
    }
    return results;
  });
  const verified: MediaItem[] = [];
  await Promise.allSettled([aliases, ...groups].map(async source => {
    const rows = await source;
    if (!signal?.aborted && rows.length) {
      verified.push(...rows);
      onResults?.(rankCatalog(query, direct, verified));
    }
  }));
  return rankCatalog(query, direct, verified);
}

// Fixed editorial Home selection, in display order (TMDB movie IDs).
const HOME_HERO_IDS = [238, 78, 496243, 389];
const HOME_HERO_KEY = "editorial-home-hero-v7";
export function readCachedHomeHero(): MediaItem[] {
  const cached = readPublicCatalog(HOME_HERO_KEY) || [];
  return HOME_HERO_IDS.flatMap(id => cached.filter(item => item.id === id && item.backdrop_path).slice(0, 1));
}
export async function fetchHomeHero(): Promise<MediaItem[]> {
  const cached = readCachedHomeHero();
  const results = await Promise.all(HOME_HERO_IDS.map(async id =>
    {
      const item = (await getMediaDetails(id, "movie")) || cached.find(item => item.id === id) || null;
      if (item && id === 603) return { ...item, backdrop_path: "https://image.tmdb.org/t/p/original/gWKuriZ4IUTwFoKoa39wl8c9LRk.jpg" };
      if (item && id === 78) return { ...item, backdrop_path: "https://image.tmdb.org/t/p/original/5iPXoOd5OvHy7e1h2EQIWYVt7PO.jpg" };
      if (item && id === 103) return { ...item, backdrop_path: "https://image.tmdb.org/t/p/original/yHmOzqpGv8YH6Db8YDU4EwqqqFv.jpg" };
      if (item && id === 278) return { ...item, backdrop_path: "https://image.tmdb.org/t/p/original/qEULn1hjODqVzJwlKFT1iUs7M7Y.jpg" };
      if (item && id === 389) return { ...item, backdrop_path: "https://image.tmdb.org/t/p/original/woD0I8gYaalyj2Jb7aMqCT8DrWs.jpg" };
      if (item && id === 62) return { ...item, backdrop_path: "https://image.tmdb.org/t/p/original/ac99D0t8uGtIfwJmYX0gMZBdMJS.jpg" };
      return item;
    }
  ));
  const items = results.filter((item): item is MediaItem => Boolean(item?.backdrop_path));
  if (items.length === HOME_HERO_IDS.length) {
    const entry = {items, savedAt: Date.now()};
    publicCatalogMemory.set(HOME_HERO_KEY, entry);
    try { localStorage.setItem("shuhart-public-v1:" + HOME_HERO_KEY, JSON.stringify(entry)); } catch { /* storage unavailable */ }
  }
  return items;
}

export async function getMediaList({
  category = "all",
  query = "",
  genre = "",
  ...options
}: SearchOptions & {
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
    const matches = await searchCatalog(trimmedQuery, options);
    return matches.filter(item =>
      (category === "all" || item.type === category) &&
      (!genre || genre === "All" || item.genres.some(value => value.toLowerCase().includes(genre.toLowerCase())))
    );
  }

  const configuredShelves = await getTmdbCustomShelves();
  if (configuredShelves.length || TMDB_CUSTOM_LIST_ID) {
    const sourceItems = configuredShelves.length
      ? configuredShelves.flatMap((shelf) => shelf.items)
      : await getTmdbCustomCatalog();
    const uniqueItems = new Map<string, MediaItem>();
    sourceItems.forEach((item) => uniqueItems.set(`${item.type}:${item.id}`, item));
    items = [...uniqueItems.values()];

    if (category !== "all") {
      items = items.filter((item) => item.type === category);
    }
    if (genre && genre !== "All") {
      const selected = genre.toLocaleLowerCase();
      items = items.filter((item) =>
        item.genres.some((value) => value.toLocaleLowerCase().includes(selected)),
      );
    }
    return items;
  }

  if (genre && genre !== "All" && category !== "anime") {
    const params = new URLSearchParams({
      type: category === "tv" ? "tv" : "movie",
      page: "1",
    });
    const data = await requestTmdb<{ results?: MediaItem[] }>(
      `/api/popular?${params.toString()}`,
    );
    items = Array.isArray(data?.results) ? data.results : [];
  }

  if (!items.length && !(genre && genre !== "All" && category !== "anime")) {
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
  if (TMDB_CUSTOM_LIST_ID) {
    const catalog = await getTmdbCustomCatalog();
    const filtered =
      mediaType === "all"
        ? catalog
        : catalog.filter((item) => item.type === mediaType);
    return filtered.slice(0, limit);
  }

  const results = await loadPublicCatalog(type + ":" + mediaType, `/api/${type}?type=${encodeURIComponent(mediaType)}&page=1`);
  return results.slice(0, limit);
}

// ── Watchlist helpers ─────────────────────────────────────────────────────────
export function getWatchlistIds(): number[] {
  try {
    const raw = readAccountStorage(WATCHLIST_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function isItemInWatchlist(id: number): boolean {
  return getWatchlistIds().includes(id);
}

export function toggleWatchlist(id: number, item?: MediaItem): boolean {
  if (!accountStorageKey(WATCHLIST_KEY)) return false;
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

  writeAccountStorage(WATCHLIST_KEY, JSON.stringify(ids));
  saveStoredWatchlistItems(storedItems);
  return isAdded;
}

// ── Watch history helpers ─────────────────────────────────────────────────────
export function getWatchHistory(): WatchProgress[] {
  try {
    const raw = readAccountStorage(HISTORY_KEY);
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
  writeAccountStorage(HISTORY_KEY, JSON.stringify(history.slice(0, 30)));
}

/** Load TMDB recommendations for a title's Related shelf. */
export async function getRelatedMedia(
  id: number,
  mediaType: "movie" | "tv",
  hint: MediaType = mediaType,
): Promise<MediaItem[]> {
  const params = new URLSearchParams({
    id: String(id),
    media_type: mediaType,
    type: hint,
  });
  const data = await requestTmdb<{ results?: MediaItem[] }>(
    `/api/related?${params.toString()}`,
  );
  return Array.isArray(data?.results) ? data.results : [];
}
