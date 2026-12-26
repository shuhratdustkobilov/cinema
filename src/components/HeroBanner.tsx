import { analyzeAmbientArtwork } from "../services/ambientArtwork.ts";
import { useNavigate } from "react-router-dom";
import { buildMediaPath } from "../utils/slug.ts";
import { TitleLogo } from "./TitleLogo.tsx";
import { useState, useEffect, useCallback } from "react";
import {
  LockKeyhole,
  Plus,
  Bookmark,
  Check,
  Star,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { accountStorageKey, isAccountResolved } from "../services/accountAuth.ts";
import { getMediaDetails } from "../services/tmdbApi.ts";
import type { MediaItem } from "../types/media.ts";

interface HeroBannerProps {
  items: MediaItem[];
  tickerItems?: MediaItem[];
  onPlay: (item: MediaItem) => void;
  onOpenDetails: (item: MediaItem) => void;
  watchlistIds: number[];
  onToggleWatchlist: (id: number) => void;
}

export const HeroBanner: React.FC<HeroBannerProps> = ({
  items,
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
  const [overviewOpen,setOverviewOpen]=useState(false);
  const watchedKey=currentItem ? accountStorageKey("watched:"+(currentItem.media_type || currentItem.type)+":"+currentItem.id) : null;
  const [watched,setWatched]=useState(false);
  useEffect(()=>{setOverviewOpen(false);setWatched(Boolean(watchedKey && localStorage.getItem(watchedKey)==="1"));},[watchedKey,currentItem?.id]);
  const toggleWatched=()=>{if(!watchedKey){window.dispatchEvent(new CustomEvent("shuhart:open-sign-in"));return;} if(watched) localStorage.removeItem(watchedKey);else localStorage.setItem(watchedKey,"1");setWatched(!watched);};
  const [tones, setTones] = useState<Record<string,string>>({});
  const toneKey = (item: MediaItem) => JSON.stringify([item.backdrop_path,item.poster_path]);
  useEffect(() => {
    if (!isNowShowing) return;
    let active = true;
    void Promise.all(heroList.map(async item => [toneKey(item), await analyzeAmbientArtwork(item.backdrop_path, true) || await analyzeAmbientArtwork(item.poster_path, true) || "#141414"] as const)).then(entries => { if (active) setTones(Object.fromEntries(entries)); });
    return () => { active = false; };
  }, [heroList, isNowShowing]);
  const tone = currentItem ? tones[toneKey(currentItem)] : undefined;
  const tonesReady = !isNowShowing || heroList.every(item => Boolean(tones[toneKey(item)]));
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
    if (isPaused || !tonesReady || heroList.length <= 1) return;
    const interval = window.setInterval(handleNext, 7000);
    return () => window.clearInterval(interval);
  }, [isPaused, handleNext, heroList.length, tonesReady]);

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
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className={"group relative mx-auto mb-9 overflow-hidden " + (isNowShowing ? "now-showing-tone" : "bg-[#00060d]")}
      style={{
        width: isNowShowing ? "100vw" : "min(var(--catalog-width, 78vw), 1600px)",
        height: isNowShowing ? "calc(clamp(420px, 30vw, 540px) + 56px)" : "max(430px, calc(100svh - 64px))",
        marginLeft: isNowShowing ? "calc(50% - 50vw)" : "auto",
        marginRight: isNowShowing ? "calc(50% - 50vw)" : "auto",
        maxWidth: isNowShowing ? "none" : "100%",
        borderRadius: isNowShowing ? 0 : "4px",
        ...(isNowShowing ? {backgroundColor:"var(--page-bg)", isolation:"isolate"} : {}),
      }}
    >
      {isNowShowing && <style>{`@property --page-bg { syntax: "<color>"; inherits: true; initial-value: #141414; } #root:has(.now-showing-tone) { --page-bg: ${tone || "#141414"}; transition: --page-bg .6s ease; background-color: var(--page-bg); } #root:has(.now-showing-tone) > div { background: var(--page-bg) !important; } #root:has(.now-showing-tone) header { position: sticky; top: 0; background: transparent !important; margin-bottom: -56px; } @media (min-width: 640px) { #root:has(.now-showing-tone) header { margin-bottom: -52px; } } #root:has(.now-showing-tone) header[data-scrolled="true"] { background: color-mix(in srgb, var(--page-bg) 85%, transparent) !important; backdrop-filter: blur(12px); } .now-showing-tone { --hero-shell: min(84vw, 1600px, calc(100vw - 32px)); } @media (max-width: 767px) { .now-showing-tone { --hero-shell: calc(100vw - 32px); } } .now-showing-tone .tone-art { left: auto; right: 0; width: var(--hero-shell); mask-image: linear-gradient(to right, transparent, black 5%, black 100%); } @media (min-width: 1024px) { .now-showing-tone .tone-art { width: calc(var(--hero-shell) * .76); } } .now-showing-tone .hero-copy { position: relative; isolation: isolate; text-shadow: 0 1px 4px #000, 0 2px 9px #000; } .now-showing-tone .hero-copy h1 img { filter: drop-shadow(0 2px 5px rgba(0,0,0,.85)); } #root:has(.now-showing-tone) header { text-shadow: 0 1px 4px #000, 0 2px 8px #000; } .now-showing-tone .hero-credits { text-shadow: 0 1px 4px #000, 0 2px 8px #000; } `}</style>}
      {heroList.map((item, index) => {
        const active = index === safeIndex;
        return (
          <div
            key={item.type + "-" + item.id}
            className={
              "absolute inset-0 " + (isNowShowing ? "tone-art " : "") + "transition-opacity duration-300 ease-in-out " +
              (active ? "z-[1] opacity-100" : "pointer-events-none z-0 opacity-0")
            }
            aria-hidden={!active}
          >
            <img
              src={item.backdrop_path || item.poster_path}
              alt={item.title + (item.release_date ? " (" + item.release_date.slice(0, 4) + ")" : "")}
              fetchPriority={index === safeIndex ? "high" : "low"}
              loading={isNowShowing || index === safeIndex ? "eager" : "lazy"}
              decoding="async"
              className={"relative h-full w-full " + (isNowShowing ? "object-cover object-[50%_20%]" : "object-cover object-center")}
            />
          </div>
        );
      })}

      <button type="button" aria-label={`Open ${currentItem.title} details`} onClick={() => onOpenDetails(currentItem)} className="absolute inset-0 z-[11] cursor-pointer bg-transparent" />
      <div className="pointer-events-none absolute inset-0 z-10">

        <div
          className={isNowShowing ? "absolute inset-y-0 left-0 w-full lg:w-[70%]" : "absolute inset-0"}
          style={{
            background:
              isNowShowing ? "linear-gradient(to right, var(--page-bg) 0%, var(--page-bg) 42%, color-mix(in srgb, var(--page-bg) 80%, transparent) 58%, color-mix(in srgb, var(--page-bg) 40%, transparent) 78%, transparent 100%)" : "linear-gradient(90deg, rgba(0,6,13,0.65) 0%, rgba(0,6,13,0.35) 24%, rgba(0,6,13,0.08) 47%, transparent 76%)",
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              isNowShowing ? "linear-gradient(to top, var(--page-bg) 0%, var(--page-bg) 3.6%, color-mix(in srgb, var(--page-bg) 80%, transparent) 13.5%, color-mix(in srgb, var(--page-bg) 40%, transparent) 29.25%, transparent 45%)" : "linear-gradient(0deg, rgba(0,6,13,0.88) 0%, rgba(0,6,13,0.45) 15%, transparent 55%)",
          }}
        />
        <div
          className="absolute inset-x-0 top-0 h-32"
          style={{
            background: isNowShowing ? "linear-gradient(to bottom, rgba(0,0,0,.45), transparent)" : "linear-gradient(180deg, rgba(0,6,13,0.15), transparent)",
          }}
        />
      </div>

      <div
        className={"relative" + " z-20 pointer-events-none flex h-full flex-col justify-end gap-3 md:flex-row md:items-end md:justify-between"}
        style={{
          maxWidth: isNowShowing ? "min(1320px, var(--hero-shell))" : undefined,
          marginInline: "auto",
          paddingLeft: isNowShowing ? "24px" : "clamp(1.5rem, 3.35vw, 4rem)",
          paddingRight: isNowShowing ? "24px" : "clamp(1.5rem, 3.35vw, 4rem)",
          paddingTop: "0",
          paddingBottom: "54px",
        }}
      >
        <div className={"w-full max-w-[24rem] space-y-2 " + (isNowShowing ? "hero-copy " : "") + (hasTicker ? "md:max-w-[42%]" : "")}>
          <h1
            className={isNowShowing ? "mb-3 w-full text-3xl font-black leading-[0.98] tracking-[-0.045em] text-white drop-shadow-2xl" : "font-display max-w-[24rem] text-[25px] font-bold leading-[1.08] tracking-[-0.035em] text-white drop-shadow-2xl sm:text-[27px] md:text-[28px]"}
            style={{ textShadow: "0 3px 26px rgba(0,0,0,0.8)" }}
          >
            <TitleLogo item={currentItem} className={isNowShowing ? "max-h-[90px] max-w-[min(280px,100%)]" : "max-h-28 max-w-full"} />
          </h1>

          {isNowShowing ? <>
            <div className="flex w-full min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px] font-medium text-white/85">
              {metadata?.certification && <><span className="rounded-md border border-white/35 px-1.5 py-0.5">{metadata.certification}</span><span>·</span></>}
              {currentItem.release_date && <span>{currentItem.release_date.slice(0,4)}</span>}
              {duration && <><span>·</span><span>{duration}</span></>}
              {currentItem.genres.length>0 && <><span>·</span><span>{currentItem.genres.filter(g=>g!=="Anime").slice(0,3).map(g=>g==="Science Fiction"?"Sci-Fi":g).join(", ")}</span></>}
              {signedIn && imdbRating?.key===imdbKey && <><span>·</span><span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap"><span className="rounded-[2px] bg-[#f5c518] px-0.5 text-[10px] font-black leading-[16px] tracking-tight text-black">IMDb</span>{imdbRating.rating.toFixed(1)}</span></>}
            </div>
            <div className="mt-2 w-full max-w-[390px] min-w-0">
              <p className={"text-[13px] leading-[19px] text-white/85 "+(overviewOpen?"max-h-32 overflow-y-auto pointer-events-auto":"line-clamp-3")}>{currentItem.overview}</p>
              {currentItem.overview && currentItem.overview.length>150 && <button type="button" aria-expanded={overviewOpen} onClick={()=>setOverviewOpen(v=>!v)} className="pointer-events-auto mt-1 text-xs font-medium text-white/70 hover:text-white">{overviewOpen?"Less":"More"}</button>}
              {director.length>0 && <p className="pointer-events-auto mt-2 flex flex-wrap items-baseline gap-x-1 text-[13px] font-medium text-white/75"><span>Directed by</span>{director.map((p,i)=><button type="button" key={p.id} onClick={()=>openPerson(p)} className="hover:underline">{p.name}{i<director.length-1?",":""}</button>)}</p>}
            </div>
            <div className="pointer-events-auto mt-3 flex w-full flex-wrap items-center gap-3">
              <button type="button" onClick={()=>onPlay(currentItem)} disabled={signedIn===null} style={{visibility:signedIn===null?"hidden":"visible"}} className="inline-flex shrink-0 items-center justify-center gap-3 rounded-full bg-white px-6 py-2 text-[13px] font-bold text-black active:scale-[0.98]">
                {signedIn?<svg viewBox="0 0 16 16" className="h-4 w-4" fill="currentColor" aria-hidden="true"><path d="M2 1l13 7-13 7z"/></svg>:<LockKeyhole className="h-4 w-4"/>}{signedIn?"Watch":"Watch Now"}
              </button>
              <button type="button" onClick={()=>onToggleWatchlist(currentItem.id)} aria-pressed={isWatchlisted} aria-label="Watchlist" title="Watchlist" className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/[0.12] text-white/85 backdrop-blur-md hover:bg-white/20">{isWatchlisted?<Check className="h-5 w-5"/>:<Bookmark className="h-5 w-5"/>}</button>
              <button type="button" onClick={toggleWatched} aria-pressed={watched} aria-label="Watched" title="Watched" className={"flex h-9 w-9 items-center justify-center rounded-full border border-white/10 text-white/85 backdrop-blur-md hover:bg-white/20 "+(watched?"bg-white/30":"bg-white/[0.12]")}><svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="12" cy="12" r="10"/><path d="m7 12 3 3 7-7"/></svg></button>
            </div>
          </> : <>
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

          <div className="flex flex-wrap items-center gap-1.5 text-[12px] font-medium text-white/80">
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
          {isNowShowing && director.length > 0 && <p className="pointer-events-auto flex flex-wrap gap-x-1 text-[13px] text-white/75"><span>Directed by</span>{director.map((p,i)=><button type="button" key={p.id} onClick={()=>openPerson(p)} className="hover:underline">{p.name}{i<director.length-1?",":""}</button>)}</p>}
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
          </>}
        </div>
        {!isNowShowing && (starring.length > 0 || director.length > 0) && <div className={"pointer-events-auto max-w-full text-[12px] leading-[1.4] text-white/85 md:pb-1 " + (isNowShowing ? "hero-credits" : "")}>
          {starring.length > 0 && <p className="flex flex-wrap items-baseline gap-x-1 md:flex-nowrap"><span>Starring</span>{starring.map((p,i)=><button type="button" key={p.id} onClick={()=>openPerson(p)} className="whitespace-nowrap hover:underline focus-visible:underline">{p.name}{i<starring.length-1?",":""}</button>)}</p>}
          {director.length > 0 && <p className="flex flex-wrap items-baseline gap-x-1 md:flex-nowrap"><span>Director</span>{director.map((p,i)=><button type="button" key={p.id} onClick={()=>openPerson(p)} className="whitespace-nowrap hover:underline focus-visible:underline">{p.name}{i<director.length-1?",":""}</button>)}</p>}
        </div>}
      </div>
      {hasTicker && (
        <div className="absolute bottom-[4%] left-1/2 z-30 flex w-[72%] max-w-[1400px] -translate-x-1/2 items-center gap-3 max-md:w-[96%] max-md:gap-1">
          <button type="button" aria-label="Previous featured movie" onClick={() => setCurrentIndex((safeIndex + heroList.length - 1) % heroList.length)} className="shrink-0 text-white hover:text-white/70"><ChevronLeft className="h-6 w-6" /></button>
          <div className="grid min-w-0 flex-1 grid-cols-4 gap-3 md:gap-6">
            {heroList.map((item, index) => (
              <button key={item.id} type="button" onClick={() => { if (tonesReady) setCurrentIndex(index); }} aria-label={item.title} aria-current={index === safeIndex ? "true" : undefined} className={"relative aspect-video min-w-0 overflow-hidden rounded-lg border-2 shadow-lg transition-colors " + (index === safeIndex ? "border-white" : "border-transparent hover:border-white/60")}>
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
                onClick={() => { if (tonesReady) setCurrentIndex(index); }}
                className="flex h-8 w-5 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-1 focus-visible:outline-white"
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
