import { TitleLogo } from "./TitleLogo.tsx";
import { useState, useEffect, useCallback } from "react";
import {
  LockKeyhole,
  Plus,
  Check,
  Star,
} from "lucide-react";
import { accountStorageKey, isAccountResolved } from "../services/accountAuth.ts";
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
  tickerItems = [],
  onOpenDetails,
  onPlay,
  watchlistIds,
  onToggleWatchlist,
}) => {
  const [signedIn, setSignedIn] = useState<boolean | null>(() => isAccountResolved() ? accountStorageKey("watch") !== null : null);
  useEffect(() => {
    const refresh = () => setSignedIn(isAccountResolved() ? accountStorageKey("watch") !== null : null);
    window.addEventListener("shuhart:library-scope-changed", refresh);
    refresh();
    return () => window.removeEventListener("shuhart:library-scope-changed", refresh);
  }, []);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const heroList = items;
  const hasTicker = tickerItems.length > 0;
  const safeIndex = heroList.length
    ? Math.min(Math.max(0, currentIndex), heroList.length - 1)
    : 0;
  const currentItem = heroList[safeIndex];

  const handleNext = useCallback(() => {
    if (heroList.length <= 1) return;
    setCurrentIndex((previous) => (previous + 1) % heroList.length);
  }, [heroList.length]);


  useEffect(() => {
    if (isPaused || heroList.length <= 1) return;
    const interval = window.setInterval(handleNext, 7000);
    return () => window.clearInterval(interval);
  }, [isPaused, handleNext, heroList.length]);

  if (!currentItem) return null;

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
      className="group relative mx-auto mb-9 overflow-hidden bg-[#00060d]"
      style={{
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
        return (
          <div
            key={item.type + "-" + item.id}
            className={
              "absolute inset-0 transition-opacity duration-300 ease-in-out " +
              (active ? "z-[1] opacity-100" : "pointer-events-none z-0 opacity-0")
            }
            aria-hidden={!active}
          >
            <img
              src={item.backdrop_path || item.poster_path}
              alt={item.title + (item.release_date ? " (" + item.release_date.slice(0, 4) + ")" : "")}
              fetchPriority={index === safeIndex ? "high" : "low"}
              loading={index === safeIndex ? "eager" : "lazy"}
              decoding="async"
              className="h-full w-full object-cover object-center"
            />
          </div>
        );
      })}

      <div className="pointer-events-none absolute inset-0 z-10">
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
      </div>

      <div
        className="relative z-20 flex h-full items-end"
        style={{
          paddingLeft: "clamp(1.5rem, 3.35vw, 4rem)",
          paddingRight: "clamp(1.5rem, 3.35vw, 4rem)",
          paddingTop: "0",
          paddingBottom: "54px",
        }}
      >
        <div className={"w-full max-w-[24rem] space-y-2 " + (hasTicker ? "max-md:mb-28 md:max-w-[42%]" : "")}>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-white/90">
            <span className="rounded-sm bg-white/15 px-2.5 py-1 uppercase tracking-wider backdrop-blur-sm">
              {typeLabel}
            </span>
            {currentItem.vote_average > 0 && (
              <span className="flex items-center gap-1 rounded-sm bg-black/40 px-2 py-1 text-amber-300">
                <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                {currentItem.vote_average.toFixed(1)}
              </span>
            )}
            {currentItem.release_date && (
              <span className="rounded-sm bg-black/40 px-2 py-1">
                {currentItem.release_date.slice(0, 4)}
              </span>
            )}
            {currentItem.genres.slice(0, 2).map((genre) => (
              <span key={genre} className="rounded-sm bg-black/40 px-2 py-1 text-white/75">
                {genre}
              </span>
            ))}
          </div>

          <h1
            className="font-display max-w-[24rem] text-[25px] font-bold leading-[1.08] tracking-[-0.035em] text-white drop-shadow-2xl sm:text-[27px] md:text-[28px]"
            style={{ textShadow: "0 3px 26px rgba(0,0,0,0.8)" }}
          >
            <TitleLogo item={currentItem} className="max-h-28 max-w-full" />
          </h1>

          {currentItem.tagline && (
            <p className="max-w-[24rem] text-[13px] font-medium italic leading-[1.35] text-white/80">
              {currentItem.tagline}
            </p>
          )}

          <p className="line-clamp-3 max-w-[24rem] text-[13px] leading-[1.35] text-zinc-200">
            {currentItem.overview}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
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
      </div>
      {hasTicker && (
        <div className="absolute bottom-12 right-[3%] z-30 w-[48%] max-md:bottom-3 max-md:left-[3%] max-md:w-[94%]">
          <style>{`
            @keyframes hero-mini-ticker { to { transform: translateX(-50%); } }
            .hero-mini-track { animation: hero-mini-ticker 42s linear infinite; }
            .hero-mini-track:hover, .hero-mini-track:focus-within { animation-play-state: paused; }
            @media (prefers-reduced-motion: reduce) { .hero-mini-track { animation: none; } }
          `}</style>
          <div className="overflow-hidden">
            <div className="hero-mini-track flex w-max" style={{ "--mini-width": "clamp(100px, 10vw, 190px)" } as React.CSSProperties}>
              {[0, 1].map(copy => (
                <div key={copy} className="flex shrink-0 gap-2 pr-2" aria-hidden={copy === 1}>
                  {tickerItems.map(item => (
                    <button key={item.type + "-" + item.id} type="button" tabIndex={copy ? -1 : 0} onClick={() => onOpenDetails(item)} aria-label={item.title} className="relative aspect-video shrink-0 overflow-hidden rounded-lg border border-white/20 bg-black/30 hover:border-white focus-visible:outline focus-visible:outline-white" style={{ width: "var(--mini-width)" }}>
                      <img src={item.backdrop_path || item.poster_path} alt={item.title} loading="eager" decoding="async" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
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
