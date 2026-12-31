import { readAccountStorage, writeAccountStorage, accountStorageKey } from "./accountAuth.ts";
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
  const request = requestTmdb<{results?: MediaItem[]}>(path).then(data => {
    if (!Array.isArray(data?.results)) return cached?.items || [];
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

async function requestTmdb<T>(path: string, forceRefresh = false): Promise<T | null> {
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      signal: AbortSignal.timeout(12_000),
      ...(forceRefresh ? {cache: "no-store" as const} : {}),
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch (error) {
    console.warn("[SHUHART] TMDB request failed:", path, error);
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
  ).then(async (data) => {
    if (data?.result) return data.result;
    if (forceRefresh) return null;
    await new Promise(resolve => setTimeout(resolve, 750));
    params.set("_refresh", String(Date.now()));
    const fresh = await requestTmdb<{result?: MediaItem | null}>("/api/details?" + params.toString(), true);
    return fresh?.result || null;
  });

  detailsCache.set(key, request);
  const result = await request;
  if ((!result || !(result.cast?.length || result.crew?.length)) && detailsCache.get(key) === request) detailsCache.delete(key);
  return result;
}

/**
 * Search and browse the live TMDB catalogue. The old bundled library is no
 * longer the source of truth for search, category pages or discovery shelves.
 */
let siteSearchCatalogCache: { items: MediaItem[]; expiresAt: number } | null = null;
let siteSearchCatalogRequest: Promise<MediaItem[]> | null = null;

/**
 * Build search results exclusively from the same TMDB shelves that SHUHART
 * displays on its pages. This deliberately does not search the entire TMDB.
 */
async function getSiteSearchCatalog(): Promise<MediaItem[]> {
  if (siteSearchCatalogCache && siteSearchCatalogCache.expiresAt > Date.now()) {
    return siteSearchCatalogCache.items;
  }
  if (siteSearchCatalogRequest) return siteSearchCatalogRequest;

  const sources: Promise<MediaItem[]>[] = [
    ...TMDB_CUSTOM_LISTS.filter(shelf => shelf.listId.trim()).map(shelf => getTmdbCustomList(shelf.listId)),
    getTmdbCustomCatalog(),
    fetchHomeHero(),
  ];
  // Index the complete configured lists, not the display-limited shelves.
  // Extend discovery to multiple pages with bounded parallelism.
  const discovery = async (): Promise<MediaItem[]> => {
    const items: MediaItem[] = [];
    const feeds = ["trending:movie","trending:tv","trending:anime","popular:movie","popular:tv","popular:anime"];
    for (let page=1;page<=10;page++) {
      const rows = await Promise.allSettled(feeds.map(feed => {
        const [kind,type]=feed.split(":");
        return loadPublicCatalog(page===1?feed:feed+":page:"+page, "/api/"+kind+"?type="+type+"&page="+page);
      }));
      for (const row of rows) if (row.status==="fulfilled") items.push(...row.value);
    }
    return items;
  };
  sources.push(discovery());
  siteSearchCatalogRequest = Promise.allSettled(sources)
    .then(rows => {
      const unique = new Map<string, MediaItem>();
      for (const row of rows) if (row.status==="fulfilled") for (const item of row.value) unique.set((item.media_type || (item.type==="anime"?"tv":item.type))+":"+item.id,item);
      for (const entry of publicCatalogMemory.values()) for (const item of entry.items) unique.set((item.media_type || (item.type==="anime"?"tv":item.type))+":"+item.id,item);
      const items = [...unique.values()];
      siteSearchCatalogCache = {
        items,
        expiresAt: Date.now() + (items.length ? 5 * 60 * 1000 : 0),
      };
      return items;
    })
    .finally(() => {
      siteSearchCatalogRequest = null;
    });

  return siteSearchCatalogRequest;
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

export function searchTitleScore(item: MediaItem, query: string): number {
  const normalize = (value: string) => value.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
  const needle=normalize(query);
  if (!needle) return 0;
  const tokens=needle.split(" ");
  return Math.max(0,...[item.title,item.original_title || ""].map(value=>{
    const title=normalize(value);
    if (title===needle) return 100;
    if (title.startsWith(needle)) return 80;
    if (title.includes(needle)) return 60;
    if (title.replace(/ /g,"").includes(needle.replace(/ /g,""))) return 50;
    if (tokens.every(token=>title.split(" ").some(word=>word.startsWith(token)))) return 40;
    const close = (a:string,b:string) => {
      if (a===b || b.startsWith(a)) return true;
      if (a.length<4 || Math.abs(a.length-b.length)>1) return false;
      if (a.length===b.length) {
        const diff=[...a].map((c,i)=>c!==b[i]?i:-1).filter(i=>i>=0);
        return diff.length===1 || (diff.length===2 && diff[1]===diff[0]+1 && a[diff[0]]===b[diff[1]] && a[diff[1]]===b[diff[0]]);
      }
      const longer=a.length>b.length?a:b, shorter=a.length>b.length?b:a;
      return [...longer].some((_,i)=>longer.slice(0,i)+longer.slice(i+1)===shorter);
    };
    const words=title.split(" ");
    if (tokens.every(token=>words.some(word=>close(token,word)))) return 25;
    return 0;
  }));
}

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

  // Search only titles already present in SHUHART's visible catalogue shelves.
  if (trimmedQuery) {
    const catalogue = await getSiteSearchCatalog();
    const keyOf = (item: MediaItem) => (item.media_type || (item.type === "anime" ? "tv" : item.type)) + ":" + item.id;
    const matches = catalogue.filter(item => searchTitleScore(item, trimmedQuery) > 0)
      .sort((a,b) => searchTitleScore(b,trimmedQuery)-searchTitleScore(a,trimmedQuery));
    const unique = new Map(matches.map(item => [keyOf(item), item]));
    const known = new Map(catalogue.map(item => [keyOf(item), item]));
    // Expand verified franchise membership from catalogue matches, not arbitrary TMDB recommendations.
    const seeds = matches.filter(item => searchTitleScore(item,trimmedQuery) >= 60).slice(0,3);
    const groups = await Promise.allSettled(seeds.map(item =>
      requestTmdb<{results?: {id:number;type:string}[]}>("/api/franchise?id="+item.id+"&type="+(item.media_type || (item.type==="anime"?"tv":item.type)))
    ));
    const missing = new Map<string,{id:number;type:"movie"|"tv"}>();
    for (const group of groups) if (group.status==="fulfilled") {
      for (const part of group.value?.results || []) {
        if (!Number.isInteger(part.id) || part.id<=0 || (part.type!=="movie" && part.type!=="tv")) continue;
        const key=part.type+":"+part.id;
        if (unique.has(key)) continue;
        const existing=known.get(key);
        if (existing) unique.set(key,existing);
        else missing.set(key,{id:part.id,type:part.type});
      }
    }
    const pending=[...missing.values()];
    for (let i=0;i<pending.length;i+=6) {
      const batch=await Promise.allSettled(pending.slice(i,i+6).map(part=>getMediaDetails(part.id,part.type,part.type)));
      for (const result of batch) if (result.status==="fulfilled" && result.value) unique.set(keyOf(result.value),result.value);
    }
    return [...unique.values()].filter(item =>
      (category==="all" || item.type===category) &&
      (!genre || genre==="All" || item.genres.some(value=>value.toLocaleLowerCase().includes(genre.toLocaleLowerCase())))
    ).sort((a,b)=>searchTitleScore(b,trimmedQuery)-searchTitleScore(a,trimmedQuery));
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
    if (trimmedQuery) {
      const needle = trimmedQuery.toLocaleLowerCase();
      items = items.filter((item) =>
        [item.title, item.original_title || "", item.overview, ...item.genres]
          .some((value) => value.toLocaleLowerCase().includes(needle)),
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
