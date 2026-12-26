import { analyzeAmbientArtwork, type EdgeColors } from "../services/ambientArtwork.ts";
import { useNavigate } from "react-router-dom";
import { buildMediaPath } from "../utils/slug.ts";
import { TitleLogo } from "./TitleLogo.tsx";
import { useState, useEffect, useCallback, useLayoutEffect, useRef } from "react";
import {
  LockKeyhole,
  Plus,
  Check,
  Star,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { accountStorageKey, isAccountResolved } from "../services/accountAuth.ts";
import { getMediaDetails } from "../services/tmdbApi.ts";
import type { MediaItem } from "../types/media.ts";

type SlideColors = { tone: string | null; edges?: EdgeColors };
const tones = new Map<string, Promise<SlideColors>>();
export function preloadBackdropTone(url: string) {
  let pending = tones.get(url);
  if (!pending) {
    let edges: EdgeColors | undefined;
    pending = analyzeAmbientArtwork(url, sampled => { edges = sampled; })
      .then(tone => ({tone, edges}));
    tones.set(url, pending);
  }
  return pending;
}

interface HeroBannerProps {
  cinematic?: boolean;
  items: MediaItem[];
  tickerItems?: MediaItem[];
  onPlay: (item: MediaItem) => void;
  onOpenDetails: (item: MediaItem) => void;
  watchlistIds: number[];
  onToggleWatchlist: (id: number) => void;
}

export const HeroBanner: React.FC<HeroBannerProps> = ({
  items,
  cinematic = false,
  tickerItems,
  onPlay,
  onOpenDetails,
  watchlistIds,
  onToggleWatchlist,
}) => {
  const navigate = useNavigate();
  const [signedIn, setSignedIn] = useState<boolean | null>(() => isAccountResolved() ? accountStorageKey("watch") !== null : null);
  useEffect(() => {
    const refresh = () => setSignedIn(isAccountResolved() ? accountStorageKey("watch") !== null : null);
    window.addEventListener("shuhart:library-scope-changed", refresh);
    refresh();
    return () => window.removeEventListener("shuhart:library-scope-changed", refresh);
  }, []);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const isNowShowing = tickerItems !== undefined;
  const heroList = items;
  const hasTicker = false;
  const safeIndex = heroList.length
    ? Math.min(Math.max(0, currentIndex), heroList.length - 1)
    : 0;
  const currentItem = heroList[safeIndex];
  const section = useRef<HTMLElement>(null);
  const [palette, setPalette] = useState<Record<string,SlideColors>>({});
  useEffect(() => {
    if (!cinematic) return;
    let active = true;
    items.forEach(item => {
      const url = item.backdrop_path || item.poster_path;
      void preloadBackdropTone(url).then(async ({tone, edges}) => {
        const color = tone || await analyzeAmbientArtwork(item.poster_path) || "#141414";
        const background = edges ? `color-mix(in srgb, ${color} 35%, ${edges.base})` : color;
        if (active) setPalette(previous => ({...previous, [url]: {tone: background, edges}}));
      });
    });
    return () => { active = false; };
  }, [cinematic, items]);
  const ready = !cinematic || items.every(item => palette[item.backdrop_path || item.poster_path]);
  const tone = currentItem && palette[currentItem.backdrop_path || currentItem.poster_path]?.tone;
  useLayoutEffect(() => {
    if (!cinematic || !tone) return;
    document.body.style.setProperty("--page-bg", tone);
    return () => { document.body.style.removeProperty("--page-bg"); };
  }, [cinematic, tone]);
  useEffect(() => {
    const hero = section.current;
    if (!cinematic || !hero) return;
    const observer = new IntersectionObserver(([entry]) => {
      hero.toggleAttribute("data-past", !entry.isIntersecting && entry.boundingClientRect.bottom <= 0);
    });
    observer.observe(hero);
    return () => observer.disconnect();
  }, [cinematic]);

  const imdbId = currentItem?.id;
  const imdbType = currentItem?.type === "tv" || currentItem?.media_type === "tv" ? "tv" : "movie";
  const imdbKey = imdbType + ":" + imdbId;
  const [kpRating, setKpRating] = useState<{rating:number;votes:number|null}|null>(null);
  const [imdbRating, setImdbRating] = useState<{key:string;rating:number;votes:number|null}|null>(null);
  const [rtRating, setRtRating] = useState<{key:string;critics:number|null;letterboxd:number|null;metacritic:number|null}|null>(null);
  useEffect(() => {
    setRtRating(null);
    setKpRating(null);
    setImdbRating(null);
    if (!signedIn || !imdbId) return;
    const controller = new AbortController();
    fetch("/api/kinopoisk-rating"+`?id=${encodeURIComponent(String(imdbId))}&type=${imdbType}`,{credentials:"same-origin",signal:controller.signal}).then(r=>r.ok?r.json():null).then(data=>{if(!controller.signal.aborted && typeof data?.rating==="number" && data.rating>0 && data.rating<=10) setKpRating({rating:data.rating,votes:Number.isSafeInteger(data.votes) && data.votes>=0 ? data.votes : null});}).catch(()=>{});
    fetch(`/api/rt-rating?id=${encodeURIComponent(String(imdbId))}&type=${imdbType}`, {credentials:"same-origin",signal:controller.signal,cache:"no-store"})
      .then(async response => response.ok ? await response.json() : null)
      .then(data => { if (!controller.signal.aborted && data?.source === "MDBList") setRtRating({key:imdbKey,critics:typeof data.critics === "number" ? data.critics : null,metacritic:typeof data.metacritic === "number" ? data.metacritic : null,letterboxd:typeof data.letterboxd === "number" && data.letterboxd>0 && data.letterboxd<=5 ? data.letterboxd : null});; if (!controller.signal.aborted && data?.source === "MDBList" && Number.isFinite(data.rating)) setImdbRating({key:imdbKey,rating:data.rating,votes:Number.isFinite(data.votes)?data.votes:null}); })
      .catch(() => {});
    return () => controller.abort();
  }, [signedIn, imdbId, imdbType, imdbKey]);


  const [details, setDetails] = useState<{key:string;item:MediaItem}|null>(null);
  useEffect(() => {
    if (!imdbId) return;
    let active = true;
    getMediaDetails(imdbId, imdbType).then(item => { if (active && item) setDetails({key:imdbKey,item}); }).catch(()=>{});
    return () => { active = false; };
  }, [imdbId, imdbType, imdbKey]);
  const metadata = details?.key === imdbKey ? details.item : currentItem;
  const starring = (metadata?.cast || []).filter(p=>p.name && p.id).slice(0,3);
  const director = (metadata?.crew || []).filter(p=>p.job==="Director" && p.name && p.id).slice(0,3);
  const minutes = metadata?.runtime || 0;
  const duration = minutes ? [Math.floor(minutes/60) ? Math.floor(minutes/60)+"h" : "", minutes%60 ? minutes%60+"m" : ""].filter(Boolean).join(" ") : "";

  const handleNext = useCallback(() => {
    if (heroList.length <= 1) return;
    setCurrentIndex((previous) => (previous + 1) % heroList.length);
  }, [heroList.length]);


  useEffect(() => {
    if (!ready || isPaused || heroList.length <= 1) return;
    const interval = window.setInterval(handleNext, 7000);
    return () => window.clearInterval(interval);
  }, [ready, isPaused, handleNext, heroList.length]);

  if (!currentItem) return null;

  const openPerson = (person: {id:number;name:string;profile_path?:string}) => navigate(buildMediaPath(currentItem.type, currentItem.id, currentItem.title), {state:{heroPerson:person}});
  const isWatchlisted = watchlistIds.includes(currentItem.id);
  const typeLabel =
    currentItem.type === "anime"
      ? currentItem.media_type === "movie"
        ? "Anime Film"
        : "Anime Series"
      : currentItem.type === "tv"
        ? "TV Series"
        : "Movie";

  return (
    <section
      ref={section}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className={`group relative mx-auto mb-9 overflow-hidden ${cinematic ? "cinema-hero" : "bg-[#00060d]"}`}
      style={cinematic ? undefined : {
        width: "min(var(--catalog-width, 78vw), 1600px)",
        height: "max(430px, calc(100svh - 64px))",
        marginLeft: "auto",
        marginRight: "auto",
        maxWidth: "100%",
        borderRadius: "4px",
      }}
    >
      {heroList.map((item, index) => {
        const active = index === safeIndex;
        const edges = cinematic ? palette[item.backdrop_path || item.poster_path]?.edges : undefined;
        return (
          <div
            key={item.type + "-" + item.id}
            className={
              "absolute inset-0 transition-opacity ease-in-out " +
              (cinematic ? "cinema-frame duration-600 " : "duration-300 ") +
              (active ? "z-[1] opacity-100" : "pointer-events-none z-0 opacity-0")
            }
            style={edges ? {backgroundImage: edges.left.gradient + ", " + edges.right.gradient} : undefined}
            data-contrast-left={edges?.left.highContrast || undefined}
            data-contrast-right={edges?.right.highContrast || undefined}
            aria-hidden={!active}
          >
            <img
              src={item.backdrop_path || item.poster_path}
              alt={item.title + (item.release_date ? " (" + item.release_date.slice(0, 4) + ")" : "")}
              fetchPriority={index === safeIndex ? "high" : "low"}
              loading={cinematic || isNowShowing || index === safeIndex ? "eager" : "lazy"}
              decoding="async"
              className={cinematic ? "cinema-still" : "relative h-full w-full object-cover object-center"}
            />
          </div>
        );
      })}

      <button type="button" aria-label={`Open ${currentItem.title} details`} onClick={() => onOpenDetails(currentItem)} className="absolute inset-0 z-[11] cursor-pointer bg-transparent" />
      {!cinematic && <div className="pointer-events-none absolute inset-0 z-10">
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg, rgba(0,6,13,0.65) 0%, rgba(0,6,13,0.35) 24%, rgba(0,6,13,0.08) 47%, transparent 76%)",
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(0deg, rgba(0,6,13,0.88) 0%, rgba(0,6,13,0.45) 15%, transparent 55%)",
          }}
        />
        <div
          className="absolute inset-x-0 top-0 h-32"
          style={{
            background: "linear-gradient(180deg, rgba(0,6,13,0.15), transparent)",
          }}
        />
      </div>}

      <div
        className={"hero-content relative" + " z-20 pointer-events-none flex h-full flex-col justify-end gap-3 md:flex-row md:items-end md:justify-between"}
        style={{
          ...(cinematic && {width: "min(var(--catalog-width), 1600px)", marginInline:"auto"}),
          paddingLeft: "clamp(1.5rem, 3.35vw, 4rem)",
          paddingRight: "clamp(1.5rem, 3.35vw, 4rem)",
          paddingTop: "0",
          paddingBottom: "54px",
        }}
      >
        <div className={"hero-copy w-full max-w-[24rem] space-y-2 " + (hasTicker ? "md:max-w-[42%]" : "")}>
          <h1
            className="font-display max-w-[24rem] text-[25px] font-bold leading-[1.08] tracking-[-0.035em] text-white drop-shadow-2xl sm:text-[27px] md:text-[28px]"
            style={{ textShadow: "0 3px 26px rgba(0,0,0,0.8)" }}
          >
            <TitleLogo item={currentItem} className="max-h-28 max-w-full" />
          </h1>

          <div className="flex flex-wrap items-center gap-1 text-[13px] font-medium text-white/90">
            <span>{typeLabel}</span>
            {currentItem.genres.slice(0,2).map(g=><span key={g}>· {g}</span>)}
            {metadata?.certification && <span className="text-white/65">{metadata.certification}</span>}
          </div>
          {currentItem.tagline && (
            <p className="max-w-[24rem] text-[13px] font-medium italic leading-[1.35] text-white/80">
              {currentItem.tagline}
            </p>
          )}

          <p className="line-clamp-3 max-w-[24rem] text-[13px] leading-[1.35] text-zinc-200">
            {currentItem.overview}
          </p>

          <div className="hero-ratings flex flex-wrap items-center gap-1.5 text-[12px] font-medium text-white/80">
            {currentItem.release_date && <span>{currentItem.release_date.slice(0,4)}</span>}
            {duration && <span>· {duration}</span>}
            {signedIn && imdbRating?.key === imdbKey && (
              <div className="flex shrink-0 items-center gap-1 text-white/80" title="IMDb rating and votes">
                <Star className="h-4 w-4 fill-[#f5c518] text-[#f5c518]" aria-hidden="true" />
                <span className="inline-flex items-center gap-1 whitespace-nowrap text-[12px] font-normal">{imdbRating.rating.toFixed(1)} {imdbRating.votes != null && <span>({new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:1}).format(imdbRating.votes)})</span>}</span>
              </div>
            )}
            {signedIn && kpRating != null && <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap" title="Kinopoisk"><span className="font-bold text-[#ff6600]">КП</span>{kpRating.rating.toFixed(1)} {kpRating.votes != null && <span className="font-normal">({new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:1}).format(kpRating.votes)})</span>}</span>}
            {signedIn && rtRating?.key === imdbKey && rtRating.critics != null && <span title="Rotten Tomatoes Tomatometer">{rtRating.critics >= 60 ? "🍅" : "✳️"} {rtRating.critics}%</span>}
            {signedIn && rtRating?.key === imdbKey && rtRating.letterboxd != null && <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap" title="Letterboxd rating"><span aria-hidden="true" className="inline-flex gap-[1px]"><span className="h-2 w-2 rounded-full bg-[#ff8000]"/><span className="h-2 w-2 rounded-full bg-[#00e054]"/><span className="h-2 w-2 rounded-full bg-[#40bcf4]"/></span>{rtRating.letterboxd.toFixed(1)}/5</span>}
            {signedIn && rtRating?.key === imdbKey && rtRating?.metacritic != null && <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap" title="Metacritic"><span className="rounded-sm px-1 py-0.5 text-[10px] font-bold leading-none" style={{backgroundColor:rtRating.metacritic>=61?"#66cc33":rtRating.metacritic>=40?"#ffcc33":"#ff0000",color:"#111"}}>{rtRating.metacritic}</span><span>Metacritic</span></span>}
          </div>
          <div className="pointer-events-auto flex w-fit flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => onPlay(currentItem)}
              style={{ visibility: signedIn === null ? "hidden" : "visible", backgroundColor: signedIn === true ? "#ffffff" : "#b68a25", color: signedIn === true ? "#000000" : "#ffffff", transition: "none" }}
              disabled={signedIn === null}
              className={signedIn ? "inline-flex h-11 items-center justify-center gap-3 rounded-full bg-white px-5 text-[14px] font-bold text-black active:scale-[0.98]" : "inline-flex min-h-12 items-center justify-center gap-3 rounded-full bg-[#b68a25] px-8 py-3 text-[13px] font-bold uppercase tracking-wide text-white active:scale-[0.98]"}
            >
              {signedIn ? <svg viewBox="0 0 16 16" className="h-4 w-4" fill="currentColor" aria-hidden="true"><path d="M2 1l13 7-13 7z"/></svg> : <LockKeyhole className="h-4 w-4" aria-hidden="true" />}
              {signedIn ? "WATCH" : "Watch now"}
            </button>

            <button
              type="button"
              onClick={() => onToggleWatchlist(currentItem.id)}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-white/[0.17] text-white backdrop-blur-md transition hover:bg-white/25"
              aria-label={isWatchlisted ? "Remove from watchlist" : "Add to watchlist"}
              title={isWatchlisted ? "Saved to watchlist" : "Add to watchlist"}
            >
              {isWatchlisted ? (
                <Check className="h-6 w-6" aria-hidden="true" />
              ) : (
                <Plus className="h-7 w-7" aria-hidden="true" />
              )}
            </button>

          </div>
        </div>
        {(starring.length > 0 || director.length > 0) && <div className="hero-credits pointer-events-auto max-w-full text-[12px] leading-[1.4] text-white/85 md:pb-1">
          {starring.length > 0 && <p className="flex flex-wrap items-baseline gap-x-1 md:flex-nowrap"><span>Starring</span>{starring.map((p,i)=><button type="button" key={p.id} onClick={()=>openPerson(p)} className="whitespace-nowrap hover:underline focus-visible:underline">{p.name}{i<starring.length-1?",":""}</button>)}</p>}
          {director.length > 0 && <p className="flex flex-wrap items-baseline gap-x-1 md:flex-nowrap"><span>Director</span>{director.map((p,i)=><button type="button" key={p.id} onClick={()=>openPerson(p)} className="whitespace-nowrap hover:underline focus-visible:underline">{p.name}{i<director.length-1?",":""}</button>)}</p>}
        </div>}
      </div>
      {hasTicker && (
        <div className="absolute bottom-[4%] left-1/2 z-30 flex w-[72%] max-w-[1400px] -translate-x-1/2 items-center gap-3 max-md:w-[96%] max-md:gap-1">
          <button type="button" aria-label="Previous featured movie" onClick={() => setCurrentIndex((safeIndex + heroList.length - 1) % heroList.length)} className="shrink-0 text-white hover:text-white/70"><ChevronLeft className="h-6 w-6" /></button>
          <div className="grid min-w-0 flex-1 grid-cols-4 gap-3 md:gap-6">
            {heroList.map((item, index) => (
              <button key={item.id} type="button" onClick={() => setCurrentIndex(index)} aria-label={item.title} aria-current={index === safeIndex ? "true" : undefined} className={"relative aspect-video min-w-0 overflow-hidden rounded-lg border-2 shadow-lg transition-colors " + (index === safeIndex ? "border-white" : "border-transparent hover:border-white/60")}>
                <img src={item.backdrop_path || item.poster_path} alt={item.title} loading="eager" decoding="async" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
          <button type="button" aria-label="Next featured movie" onClick={() => setCurrentIndex((safeIndex + 1) % heroList.length)} className="shrink-0 text-white hover:text-white/70"><ChevronRight className="h-6 w-6" /></button>
        </div>
      )}
      {!hasTicker && heroList.length > 1 && (
        <>

          <div style={{bottom: "20px"}} className="absolute left-1/2 z-30 flex h-8 -translate-x-1/2 items-center rounded-full bg-black/35 px-1.5 backdrop-blur-md">
            {heroList.map((item, index) => (
              <button
                key={item.type + "-" + item.id + "-dot"}
                type="button"
                onClick={() => setCurrentIndex(index)}
                className="flex h-8 w-5 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-1 focus-visible:outline-white"
                disabled={cinematic && !palette[item.backdrop_path || item.poster_path]}
                aria-label={"Go to featured title " + (index + 1)}
                aria-current={index === safeIndex ? "true" : undefined}
              >
                <span aria-hidden="true" className={"h-2 w-2 rounded-full transition-colors duration-300 " + (index === safeIndex ? "bg-white" : "bg-white/35")} />
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
};
