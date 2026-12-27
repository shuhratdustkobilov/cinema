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
  try { const entry = JSON.parse(localStorage.getItem("shuhart-artwork-v2:" + key) || "null");
    if (entry && entry.expires > Date.now()) return {poster: validArtwork(entry.poster), artwork: validArtwork(entry.artwork), logo: validArtwork(entry.logo)};
  } catch { /* storage unavailable */ }
}
function saveArtwork(key: string, data: CatalogArtwork) {
  if (!data.poster && !data.artwork && !data.logo) return;
  try { localStorage.setItem("shuhart-artwork-v2:" + key, JSON.stringify({...data, expires: Date.now() + 86400000})); } catch { /* storage unavailable */ }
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

 
// Evaluate artwork, not hue. Keep curated/non-TMDB and already suitable images.
const selectionCache = new Map<string, Promise<string | undefined>>();
const artworkIdentity = (url: string) => url.replace(/^https:\/\/image\.tmdb\.org\/t\/p\/[^/]+\//, "");
async function cinematicScore(url: string): Promise<number | null> {
  return new Promise(resolve => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    const timer = setTimeout(() => resolve(null), 4000);
    image.onerror = () => { clearTimeout(timer); resolve(null); };
    image.onload = () => {
      clearTimeout(timer);
      try {
        const canvas = document.createElement("canvas"); canvas.width=64; canvas.height=36;
        const ctx=canvas.getContext("2d"); if(!ctx || image.naturalWidth/image.naturalHeight<1.4) return resolve(null);
        ctx.drawImage(image,0,0,64,36);
        const data=ctx.getImageData(0,0,64,36).data;
        let depth=0, clarity=0, smooth=0, n=0; const light:number[]=[];
        for(let y=0;y<36;y++) for(let x=0;x<64;x++){
          const i=(y*64+x)*4, r=data[i],g=data[i+1],b=data[i+2];
          const l=(.2126*r+.7152*g+.0722*b)/255, hi=Math.max(r,g,b)/255, lo=Math.min(r,g,b)/255;
          light.push(l);
          if(x>=20 && y<28) continue;
          depth+=1-Math.min(1,l/.55);
          clarity+=1-Math.min(1,lo/.45)*(1-(hi-lo));
          if(x>0) smooth+=1-Math.min(1,(Math.abs(r-data[i-4])+Math.abs(g-data[i-3])+Math.abs(b-data[i-2]))/240);
          else smooth+=1;
          n++;
        }
        light.sort((a,b)=>a-b);
        const contrast=Math.min(1,(light[Math.floor(light.length*.9)]-light[Math.floor(light.length*.1)])/.55);
        resolve(.35*depth/n+.30*clarity/n+.20*contrast+.15*smooth/n);
      } catch { resolve(null); }
    };
    image.src=url.replace(/(image\.tmdb\.org\/t\/p\/)[^/]+\//,"$1w300/");
  });
}
export function selectCinematicBackdrop(item: ArtworkItem, current?: string): Promise<string | undefined> {
  if(!current || !current.startsWith("https://image.tmdb.org/t/p/")) return Promise.resolve(current);
  const key="art-cinematic-v5:"+item.type+":"+item.media_type+":"+item.id+":"+current;
  const cached=selectionCache.get(key); if(cached) return cached;
  try { const stored=JSON.parse(localStorage.getItem(key)||"null"); if(stored?.expires>Date.now() && validArtwork(stored.url)) return Promise.resolve(stored.url); } catch {}
  const request=(async()=>{
    const baseline=await cinematicScore(current);
    if(baseline===null || baseline>=.76) return current;
    const candidates=await fetchTmdbBackdrops(item);
    // An existing image outside the automatic candidate list may be manually curated.
    if(!candidates.some(url=>artworkIdentity(url)===artworkIdentity(current))) return current;
    const scores=await Promise.all(candidates.filter(url=>artworkIdentity(url)!==artworkIdentity(current)).slice(0,6).map(async url=>({url,score:await cinematicScore(url)})));
    const best=scores.filter(x=>x.score!==null).sort((a,b)=>b.score!-a.score!)[0];
    if(!best || best.score!<baseline+.12) return current;
    const url=best.url.replace(/(image\.tmdb\.org\/t\/p\/)[^/]+\//,"$1original/");
    const ready=await new Promise<boolean>(resolve=>{const image=new Image();const timer=setTimeout(()=>resolve(false),6000);image.onload=()=>{clearTimeout(timer);resolve(true);};image.onerror=()=>{clearTimeout(timer);resolve(false);};image.src=url;});
    return ready?url:current;
  })().catch(()=>current).then(url=>{try{localStorage.setItem(key,JSON.stringify({url,expires:Date.now()+86400000}));}catch{}return url;});
  selectionCache.set(key,request);return request;
}
