import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { MediaItem } from "../types/media.ts";
import {
  getMediaDetails,
  getTmdbCustomCatalog,
  TMDB_CUSTOM_LIST_ID,
} from "../services/tmdbApi.ts";
import { MediaCard } from "./MediaCard.tsx";

const TRENDING_ART_IDS = [
  419430, // Get Out
  496243, // Parasite
  694, // The Shining
  769, // Goodfellas
  78, // Blade Runner
  103, // Taxi Driver
  28, // Apocalypse Now
  238, // The Godfather
  62, // 2001: A Space Odyssey
];

interface TrendingArtRowProps {
  onPlay: (item: MediaItem) => void;
  onSelectItem: (item: MediaItem) => void;
  watchlistIds: number[];
  onToggleWatchlist: (id: number, item?: MediaItem) => void;
}

export const TrendingArtRow: React.FC<TrendingArtRowProps> = ({
  onPlay,
  onSelectItem,
  watchlistIds,
  onToggleWatchlist,
}) => {
  const rowRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const [items, setItems] = useState<MediaItem[]>([]);

  useEffect(() => {
    let active = true;
    const loadItems = TMDB_CUSTOM_LIST_ID
      ? getTmdbCustomCatalog().then((items) => items.slice(0, 9))
      : Promise.all(
          TRENDING_ART_IDS.map((id) => getMediaDetails(id, "movie", "movie")),
        ).then((results) =>
          results.filter((item): item is MediaItem => Boolean(item)),
        );

    loadItems.then((results) => {
      if (active) setItems(results);
    });
    return () => {
      active = false;
    };
  }, []);

  const checkScroll = () => {
    if (!rowRef.current) return;
    const { scrollLeft, scrollWidth, clientWidth } = rowRef.current;
    setCanScrollLeft(scrollLeft > 10);
    setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 10);
  };

  useEffect(() => {
    checkScroll();
    const element = rowRef.current;
    if (element) {
      element.addEventListener("scroll", checkScroll, { passive: true });
      window.addEventListener("resize", checkScroll);
    }
    return () => {
      if (element) element.removeEventListener("scroll", checkScroll);
      window.removeEventListener("resize", checkScroll);
    };
  }, [items.length]);

  const scroll = (direction: "left" | "right") => {
    if (!rowRef.current) return;
    rowRef.current.scrollBy({
      left: (direction === "left" ? -1 : 1) * rowRef.current.clientWidth * 0.9,
      behavior: "smooth",
    });
  };

  if (!items.length) return null;

  return (
    <section className="mb-12 animate-slideUp" aria-labelledby="trending-art-title">
      <div className="mb-4 flex items-center justify-between gap-4 px-1">
        <h2
          id="trending-art-title"
          className="text-[21px] font-bold tracking-[-0.035em] text-[#1d1d1f] sm:text-[22px]"
        >
          Trending Art
        </h2>
      </div>

      <div className="group/trending relative">
        <div
          ref={rowRef}
          className="flex snap-x snap-mandatory items-stretch gap-3 overflow-x-auto px-1 pb-4 pt-1 scrollbar-none sm:gap-4"
        >
          {items.map((item) => (
            <div
              key={`${item.type}-${item.id}`}
              className="shrink-0 snap-start"
              style={{
                width: "clamp(190px, calc((min(84vw, 1600px) - 56px) / 4), 310px)",
              }}
            >
              <MediaCard
                item={item}
                onPlay={onPlay}
                onClick={onSelectItem}
                isWatchlisted={watchlistIds.includes(item.id)}
                onToggleWatchlist={onToggleWatchlist}
                variant="editorial"
              />
            </div>
          ))}
        </div>

        <div className="pointer-events-none absolute inset-y-0 left-0 right-0 hidden items-center justify-between md:flex">
          <button
            type="button"
            onClick={() => scroll("left")}
            disabled={!canScrollLeft}
            aria-label="Scroll Trending Art left"
            className={`pointer-events-auto -ml-3 flex h-12 w-9 items-center justify-center rounded-full bg-white/90 text-[#1d1d1f] shadow-sm backdrop-blur-md transition-all duration-200 hover:scale-105 hover:bg-white ${canScrollLeft ? "opacity-0 group-hover/trending:opacity-100 focus-visible:opacity-100" : "invisible opacity-0"}`}
          >
            <ChevronLeft className="h-6 w-6" strokeWidth={1.8} />
          </button>
          <button
            type="button"
            onClick={() => scroll("right")}
            disabled={!canScrollRight}
            aria-label="Scroll Trending Art right"
            className={`pointer-events-auto -mr-3 flex h-12 w-9 items-center justify-center rounded-full bg-white/90 text-[#1d1d1f] shadow-sm backdrop-blur-md transition-all duration-200 hover:scale-105 hover:bg-white ${canScrollRight ? "opacity-60 group-hover/trending:opacity-100 focus-visible:opacity-100" : "invisible opacity-0"}`}
          >
            <ChevronRight className="h-6 w-6" strokeWidth={1.8} />
          </button>
        </div>
      </div>
    </section>
  );
};
