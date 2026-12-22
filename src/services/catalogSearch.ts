import { catalogRoutes } from "./catalogRoutes.ts";
import type { MediaItem } from "../types/media.ts";

export function entityType(item: MediaItem) {
  return item.media_type ?? (item.type === "movie" ? "movie" : "tv");
}

export function catalogKey(item: MediaItem): string {
  return entityType(item) + ":" + item.id;
}

// Published anime routes are typed separately to avoid ID-only matches.
const published = new Set(catalogRoutes.map(route => {
  const [, type, id] = route.split("/");
  // All the published anime routes are TV series.
  return (type === "anime" ? "tv" : type) + ":" + id;
}));
export function isPublished(item: MediaItem) {
  return published.has(catalogKey(item));
}

function normalize(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/['’‘ʻʼ`]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function closeWord(a: string, b: string) {
  if (b.startsWith(a)) return true;
  if (a.length < 3 || Math.abs(a.length - b.length) > 1) return false;
  if (a.length === b.length) {
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    return (a.length >= 4 && a.slice(i + 1) === b.slice(i + 1)) ||
      (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  }
  const [longer, shorter] = a.length > b.length ? [a, b] : [b, a];
  if (longer.length < 4) return false;
  let i = 0;
  while (i < shorter.length && longer[i] === shorter[i]) i++;
  return longer.slice(i + 1) === shorter.slice(i);
}

function scoreTitle(value: string, needle: string) {
  const title = normalize(value);
  if (!title || !needle) return 0;
  if (title === needle) return 100;
  if (title.startsWith(needle)) return 80;
  if (title.includes(needle)) return 60;
  const compact = needle.replaceAll(" ", "");
  if (title.replaceAll(" ", "").includes(compact)) return 50;
  const words = title.split(" ");
  const tokens = needle.split(" ");
  if (tokens.every(token => words.some(word => word.startsWith(token)))) return 40;
  if (tokens.every(token => words.some(word => closeWord(token, word)))) return 25;
  return 0;
}

type SearchTitle = Pick<MediaItem, "title" | "original_title" | "alternative_titles" | "collection_title"> & {release_date?: string};

function titleScore(item: SearchTitle, needle: string) {
  let score = 0;
  for (const title of [item.title, item.original_title, ...(item.alternative_titles ?? [])]) {
    if (title) score = Math.max(score, scoreTitle(title, needle));
    if (score === 100) break;
  }
  if (item.collection_title) score = Math.max(score, Math.min(35, scoreTitle(item.collection_title, needle)));
  return score;
}

export function searchTitleScore(item: SearchTitle, query: string) {
  const needle = normalize(query);
  const year = needle.match(/^(.+) ((?:19|20)\d{2})$/);
  if (!year) return titleScore(item, needle);
  // A year can be part of the real title, as in "Blade Runner 2049".
  const explicit = titleScore(item, needle);
  if (explicit >= 50) return explicit;
  return item.release_date?.startsWith(year[2]) ? titleScore(item, year[1]) : 0;
}

// Remote entries have already passed membership checks. Keep them even when
// their display title does not repeat the franchise name or matched alias.
export function rankCatalog(query: string, local: MediaItem[], verified: MediaItem[] = []) {
  const ranked = new Map<string, { item: MediaItem; score: number }>();
  const include = (item: MediaItem, minimum: number) => {
    if (!Number.isSafeInteger(item.id) || item.id <= 0) return;
    const score = Math.max(minimum, searchTitleScore(item, query));
    if (!score) return;
    const key = catalogKey(item);
    if (score > (ranked.get(key)?.score ?? 0)) ranked.set(key, { item, score });
  };
  for (const item of local) include(item, 0);
  for (const item of verified) include(item, 1);
  return [...ranked.values()].sort((a, b) => b.score - a.score).map(row => row.item);
}

export interface FranchisePart {
  id: number;
  type: "movie" | "tv";
  title: string;
  aliases?: string[];
  externalUrl?: string;
  release_date?: string;
  vote_average?: number;
  poster_path?: string;
  backdrop_path?: string;
}

export function isCatalogPart(part: FranchisePart) {
  return !part.externalUrl && Number.isSafeInteger(part.id) && part.id > 0 &&
    (part.type === "movie" || part.type === "tv");
}

export function franchiseCard(part: FranchisePart, collection?: string): MediaItem | null {
  if (!isCatalogPart(part) || !part.title || !part.poster_path?.startsWith("/")) return null;
  const poster = "https://image.tmdb.org/t/p/w500" + part.poster_path;
  return {
    id: part.id, title: part.title, type: part.type, media_type: part.type,
    alternative_titles: part.aliases, collection_title: collection,
    overview: "", genres: [], release_date: part.release_date || "",
    poster_path: poster, vote_average: part.vote_average ?? 0,
    backdrop_path: part.backdrop_path?.startsWith("/") ?
      "https://image.tmdb.org/t/p/original" + part.backdrop_path : poster,
  };
}
