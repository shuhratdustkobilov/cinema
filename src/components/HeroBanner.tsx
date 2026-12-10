import { useState, useEffect, useCallback } from "react";
import {
  Play,
  Info,
  Plus,
  Check,
  ChevronLeft,
  ChevronRight,
  Star,
} from "lucide-react";
import type { MediaItem } from "../types/media.ts";

interface HeroBannerProps {
  items: MediaItem[];
  onPlay: (item: MediaItem) => void;
  onOpenDetails: (item: MediaItem) => void;
  watchlistIds: number[];
  onToggleWatchlist: (id: number) => void;
}

export const HeroBanner: React.FC<HeroBannerProps> = ({
  items,
  onPlay,
  onOpenDetails,
  watchlistIds,
  onToggleWatchlist,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const heroList = items;
  const safeIndex = heroList.length
    ? Math.min(Math.max(0, currentIndex), heroList.length - 1)
    : 0;
  const currentItem = heroList[safeIndex];

  const handleNext = useCallback(() => {
    if (heroList.length <= 1) return;
    setCurrentIndex((previous) => (previous + 1) % heroList.length);
  }, [heroList.length]);

  const handlePrev = useCallback(() => {
    if (heroList.length <= 1) return;
    setCurrentIndex((previous) => (previous - 1 + heroList.length) % heroList.length);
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
        width: "100%",
        height: "clamp(430px, 42vw, 720px)",
        marginLeft: "auto",
        marginRight: "auto",
        maxWidth: "calc(100vw - 32px)",
        borderRadius: "12px",
      }}
    >
      {heroList.map((item, index) => {
        const active = index === safeIndex;
        return (
          <div
            key={item.type + "-" + item.id}
            className={
              "absolute inset-0 transition-opacity duration-1000 ease-in-out " +
              (active ? "z-0 opacity-100" : "pointer-events-none z-0 opacity-0")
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
              style={{ transform: "scale(1.015)" }}
            />
          </div>
        );
      })}

      <div className="pointer-events-none absolute inset-0 z-10">
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg, rgba(0,6,13,0.96) 0%, rgba(0,6,13,0.82) 24%, rgba(0,6,13,0.48) 47%, rgba(0,6,13,0.12) 76%, rgba(0,6,13,0.02) 100%)",
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(0deg, #00060d 0%, rgba(0,6,13,0.68) 12%, rgba(0,6,13,0.18) 45%, transparent 72%)",
          }}
        />
        <div
          className="absolute inset-x-0 top-0 h-32"
          style={{
            background: "linear-gradient(180deg, rgba(0,6,13,0.62), transparent)",
          }}
        />
      </div>

      <div
        className="relative z-20 flex h-full items-center"
        style={{
          paddingLeft: "clamp(1.5rem, 3.8vw, 4.5rem)",
          paddingRight: "clamp(1.5rem, 3.8vw, 4.5rem)",
          paddingTop: "2.5rem",
          paddingBottom: "2.5rem",
          transform: "translateY(90px)",
        }}
      >
        <div className="w-full max-w-[30rem] space-y-3 sm:space-y-3.5">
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
            className="font-display max-w-[30rem] text-[25px] font-bold leading-[1.12] tracking-[-0.035em] text-white drop-shadow-2xl sm:text-[27px] md:text-[28px] lg:text-[30px]"
            style={{ textShadow: "0 3px 26px rgba(0,0,0,0.8)" }}
          >
            {currentItem.title}
          </h1>

          {currentItem.tagline && (
            <p className="max-w-[28rem] text-[13px] font-medium italic leading-[1.4] text-white/80 sm:text-sm">
              {currentItem.tagline}
            </p>
          )}

          <p className="line-clamp-3 max-w-[28rem] text-[14px] leading-[1.45] text-zinc-200 sm:text-[15px]">
            {currentItem.overview}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => onPlay(currentItem)}
              className="flex min-h-12 items-center gap-3 rounded-full bg-white px-6 py-3 text-[14px] font-semibold text-black shadow-lg shadow-black/20 transition hover:bg-zinc-200 active:scale-[0.98]"
            >
              <Play className="h-5 w-5 fill-current" aria-hidden="true" />
              Watch now
            </button>

            <button
              type="button"
              onClick={() => onToggleWatchlist(currentItem.id)}
              className="flex h-14 w-14 items-center justify-center rounded-full border border-white/10 bg-white/[0.17] text-white backdrop-blur-md transition hover:bg-white/25"
              aria-label={isWatchlisted ? "Remove from watchlist" : "Add to watchlist"}
              title={isWatchlisted ? "Saved to watchlist" : "Add to watchlist"}
            >
              {isWatchlisted ? (
                <Check className="h-6 w-6" aria-hidden="true" />
              ) : (
                <Plus className="h-7 w-7" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onOpenDetails(currentItem)}
              className="flex h-14 w-14 items-center justify-center rounded-full border border-white/10 bg-white/[0.17] text-white backdrop-blur-md transition hover:bg-white/25"
              aria-label={"More information about " + currentItem.title}
              title="More information"
            >
              <Info className="h-6 w-6" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {heroList.length > 1 && (
        <>
          <button
            type="button"
            onClick={handlePrev}
            className="absolute left-3 top-1/2 z-30 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/20 text-white/90 transition hover:bg-black/60 hover:text-white sm:left-5"
            aria-label="Previous featured title"
          >
            <ChevronLeft className="h-8 w-8" />
          </button>
          <button
            type="button"
            onClick={handleNext}
            className="absolute right-3 top-1/2 z-30 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/20 text-white/90 transition hover:bg-black/60 hover:text-white sm:right-5"
            aria-label="Next featured title"
          >
            <ChevronRight className="h-8 w-8" />
          </button>

          <div className="absolute bottom-7 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2">
            {heroList.map((item, index) => (
              <button
                key={item.type + "-" + item.id + "-dot"}
                type="button"
                onClick={() => setCurrentIndex(index)}
                className="h-1.5 rounded-full transition-all"
                style={{
                  width: index === safeIndex ? "22px" : "6px",
                  background:
                    index === safeIndex ? "#ffffff" : "rgba(255,255,255,0.45)",
                }}
                aria-label={"Go to featured title " + (index + 1)}
                aria-current={index === safeIndex ? "true" : undefined}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
};
