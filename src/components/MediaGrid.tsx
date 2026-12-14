import { useRef } from "react";
import type { MediaItem } from "../types/media.ts";
import { MediaCard } from "./MediaCard.tsx";

interface MediaGridProps {
  title: string;
  icon?: React.ReactNode;
  items: MediaItem[];
  onPlay: (item: MediaItem) => void;
  onSelectItem: (item: MediaItem) => void;
  watchlistIds: number[];
  onToggleWatchlist: (id: number, item?: MediaItem) => void;
  genres?: string[];
  selectedGenre?: string;
  onSelectGenre?: (genre: string) => void;
  horizontal?: boolean;
  posterDensity?: "standard" | "compact";
}

export const MediaGrid: React.FC<MediaGridProps> = ({
  title,
  icon,
  items,
  onPlay,
  onSelectItem,
  watchlistIds,
  onToggleWatchlist,
  genres = [],
  selectedGenre = "All",
  onSelectGenre,
  horizontal = false,
  posterDensity = "standard",
  isPageHeading = true,
}: MediaGridProps & { isPageHeading?: boolean }) => {
  const railRef = useRef<HTMLDivElement>(null);
  const scroll = (direction: number) => {
    const rail = railRef.current;
    if (rail) rail.scrollBy({ left: direction * rail.clientWidth * 0.8, behavior: "smooth" });
  };
  return (
    <section className="mb-12 animate-slideUp">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-2.5">
          <div
            className="w-1 h-6 rounded-full shrink-0"
            style={{ background: "var(--color-accent)" }}
          />
          {icon && <div className="text-[#6e6e73]">{icon}</div>}
          {isPageHeading ? (
            <h1 className="text-xl sm:text-2xl font-bold text-[#1d1d1f] tracking-tight">
              {title}
            </h1>
          ) : (
            <h2 className="text-xl sm:text-2xl font-bold text-[#1d1d1f] tracking-tight">
              {title}
            </h2>
          )}
          <span
            className="text-xs font-semibold px-2 py-0.5 rounded-full text-zinc-500"
            style={{
              background: "#F5F5F7",
              border: "1px solid #E5E5EA",
            }}
          >
            {items.length}
          </span>
        </div>

        {horizontal && items.length > 0 && (
          <div className="flex gap-2 ml-auto">
            <button type="button" aria-label={`Scroll ${title} left`} onClick={() => scroll(-1)} className="px-3 py-1 text-xl text-[#6e6e73] hover:text-[#1d1d1f]">‹</button>
            <button type="button" aria-label={`Scroll ${title} right`} onClick={() => scroll(1)} className="px-3 py-1 text-xl text-[#6e6e73] hover:text-[#1d1d1f]">›</button>
          </div>
        )}
        {/* Genre chips */}
        {!horizontal && genres.length > 0 && onSelectGenre && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            {["All", ...genres].map((g) => (
              <button
                key={g}
                onClick={() => onSelectGenre(g)}
                className="px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-all cursor-pointer"
                style={
                  selectedGenre === g
                    ? {
                        background: "var(--color-accent)",
                        color: "#fff",
                        boxShadow: "0 0 10px var(--color-accent-glow)",
                      }
                    : {
                        background: "#F5F5F7",
                        color: "#6E6E73",
                        border: "1px solid #E5E5EA",
                      }
                }
              >
                {g}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Grid */}
      {items.length === 0 ? (
        <div
          role="status"
          aria-live="polite"
          className="p-12 text-center rounded-2xl"
          style={{
            background: "#FAFAFA",
            border: "1px solid #E5E5EA",
          }}
        >
          <p className="text-zinc-500 text-sm">
            No titles found in this category.
          </p>
        </div>
      ) : (
        <div
          ref={railRef}
          className={
            horizontal ? "flex min-w-0 overflow-x-auto snap-x snap-mandatory gap-2.5 sm:gap-3 pb-4 scrollbar-none" :
            posterDensity === "compact"
              ? "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-9 gap-2.5 sm:gap-3"
              : "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4"
          }
        >
          {items.map((item) => (
            <div key={`${item.type}-${item.id}`} className={horizontal ? "shrink-0 snap-start w-[240px] sm:w-[260px] md:w-[280px] lg:w-[300px] 2xl:w-[320px]" : "min-w-0"}>
            <MediaCard
              item={item}
              onPlay={onPlay}
              onClick={onSelectItem}
              isWatchlisted={watchlistIds.includes(item.id)}
              onToggleWatchlist={onToggleWatchlist}
              variant={horizontal ? "landscape" : "poster"}
            />
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
