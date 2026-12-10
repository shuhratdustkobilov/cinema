import { useRef, useState, useEffect } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { MediaItem } from "../types/media.ts";
import { MediaCard } from "./MediaCard.tsx";

interface MediaRowProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  items: MediaItem[];
  onPlay: (item: MediaItem) => void;
  onSelectItem: (item: MediaItem) => void;
  watchlistIds: number[];
  onToggleWatchlist: (id: number, item?: MediaItem) => void;
  showRank?: boolean;
  onSeeAll?: () => void;
}

export const MediaRow: React.FC<MediaRowProps> = ({
  title,
  subtitle,
  icon,
  items,
  onPlay,
  onSelectItem,
  watchlistIds,
  onToggleWatchlist,
  showRank = false,
  onSeeAll,
}) => {
  const rowRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const checkScroll = () => {
    if (!rowRef.current) return;
    const { scrollLeft, scrollWidth, clientWidth } = rowRef.current;
    setCanScrollLeft(scrollLeft > 10);
    setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 10);
  };

  useEffect(() => {
    checkScroll();
    const el = rowRef.current;
    if (el) {
      el.addEventListener("scroll", checkScroll, { passive: true });
      window.addEventListener("resize", checkScroll);
    }
    return () => {
      if (el) el.removeEventListener("scroll", checkScroll);
      window.removeEventListener("resize", checkScroll);
    };
  }, [items]);

  const scroll = (direction: "left" | "right") => {
    if (!rowRef.current) return;
    const amount =
      direction === "left"
        ? -rowRef.current.clientWidth * 0.75
        : rowRef.current.clientWidth * 0.75;
    rowRef.current.scrollBy({ left: amount, behavior: "smooth" });
  };

  if (items.length === 0) return null;

  return (
    <section className={`${showRank ? "mb-12" : "mb-20"} animate-slideUp`}>
      {/* Row Header */}
      <div className="flex items-center justify-between gap-4 mb-4 px-1">
        <div className="flex items-baseline gap-3">
          <div className="flex items-center gap-2.5">
            {/* Red left-accent bar */}
            {!showRank && (
              <div
                className="w-1 h-6 rounded-full flex-shrink-0"
                style={{ background: "var(--color-accent)" }}
              />
            )}
            {icon && <div className="text-[#6e6e73] shrink-0">{icon}</div>}
            <h2 className="text-[21px] sm:text-[22px] font-bold text-[#1d1d1f] tracking-[-0.035em]">
              {title}
            </h2>
            {showRank && onSeeAll && (
              <button
                onClick={onSeeAll}
                className="group/btn -ml-1 flex items-center text-[#86868b] transition-colors hover:text-[#1d1d1f]"
                aria-label={`See all ${title}`}
              >
                <ChevronRight className="h-5 w-5 transition-transform group-hover/btn:translate-x-0.5" aria-hidden="true" />
              </button>
            )}
          </div>
          {subtitle && (
            <span className="hidden sm:inline-block text-xs font-medium text-[#6e6e73]">
              {subtitle}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          {onSeeAll && !showRank && (
            <button
              onClick={onSeeAll}
              className="flex items-center gap-1.5 text-xs font-semibold transition-colors group/btn cursor-pointer"
              style={{ color: "var(--color-accent)" }}
            >
              <ChevronRight className="h-5 w-5 text-[#86868b] transition-transform group-hover/btn:translate-x-0.5" aria-hidden="true" />
            </button>
          )}

          {/* Desktop scroll arrows */}
          <div className="hidden md:flex items-center gap-1">
            <button
              onClick={() => scroll("left")}
              disabled={!canScrollLeft}
              className={`w-8 h-8 rounded-lg flex items-center justify-center border transition-all cursor-pointer ${
                canScrollLeft
                  ? "text-[#1d1d1f] hover:scale-105"
                  : "text-zinc-700 cursor-not-allowed opacity-40"
              }`}
              style={
                canScrollLeft
                  ? {
                      background: "rgba(255,255,255,0.92)",
                      backdropFilter: "blur(8px)",
                      borderColor: "#E5E5EA",
                    }
                  : {
                      background: "#F5F5F7",
                      borderColor: "#E5E5EA",
                    }
              }
              aria-label="Scroll left"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => scroll("right")}
              disabled={!canScrollRight}
              className={`w-8 h-8 rounded-lg flex items-center justify-center border transition-all cursor-pointer ${
                canScrollRight
                  ? "text-[#1d1d1f] hover:scale-105"
                  : "text-zinc-700 cursor-not-allowed opacity-40"
              }`}
              style={
                canScrollRight
                  ? {
                      background: "var(--color-accent)",
                      borderColor: "transparent",
                      boxShadow: "0 0 10px var(--color-accent-glow)",
                    }
                  : {
                      background: "rgba(10,10,15,0.5)",
                      borderColor: "#E5E5EA",
                    }
              }
              aria-label="Scroll right"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Scrolling track */}
      <div
        ref={rowRef}
        className={`flex items-stretch ${showRank ? "gap-3 sm:gap-4" : "gap-4 sm:gap-5"} overflow-x-auto pb-4 pt-1 px-1 scrollbar-none snap-x snap-mandatory`}
      >
        {items.map((item, index) => (
          <div
            key={`${item.type}-${item.id}`}
            className={`shrink-0 snap-start ${
              showRank
                ? ""
                : "w-[240px] sm:w-[260px] md:w-[280px] lg:w-[300px] 2xl:w-[320px]"
            }`}
            style={
              showRank
                ? { width: "clamp(130px, calc((min(84vw, 1600px) - 112px) / 8), 190px)" }
                : undefined
            }
          >
            <MediaCard
              item={item}
              onPlay={onPlay}
              onClick={onSelectItem}
              isWatchlisted={watchlistIds.includes(item.id)}
              onToggleWatchlist={onToggleWatchlist}
              variant={showRank ? "poster" : "landscape"}
              rank={showRank ? index + 1 : undefined}
            />
          </div>
        ))}
      </div>
    </section>
  );
};
