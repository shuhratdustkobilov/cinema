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
  hideHeader?: boolean;
  totalCount?: number;
  afterGrid?: React.ReactNode;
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
  hideHeader = false,
  totalCount,
  afterGrid,
  posterDensity = "standard",
  isPageHeading = true,
}: MediaGridProps & { isPageHeading?: boolean }) => {
  return (
    <section className={horizontal && (title === "All Movies" || title === "Great Movies Now") ? "mb-12" : "mb-12 animate-slideUp"} style={horizontal && (title === "All Movies" || title === "Great Movies Now") ? { width: "min(var(--catalog-width), calc(100vw - 32px))", marginInline: "calc((100% - min(var(--catalog-width), calc(100vw - 32px))) / 2)" } : undefined}>
      {/* Header */}
      {!hideHeader && horizontal && title === "Great Movies Now" && <h1 className="mb-6 text-[28px] font-semibold leading-tight tracking-[-0.025em]" style={{fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", Arial, sans-serif', color: "inherit"}}>{title}</h1>}
      {!hideHeader && !(horizontal && title === "Great Movies Now") && <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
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
            {totalCount ?? items.length}
          </span>
        </div>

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
      </div>}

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
      ) : horizontal && (title === "All Movies" || title === "Great Movies Now") ? (
        <div className={title === "Great Movies Now" ? "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 pb-7" : "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-1 gap-y-9 pb-7"}>
          {items.map((item) => (
            <div key={`${item.type}-${item.id}`} className="relative min-w-0">
              <MediaCard item={item} onPlay={onPlay} onClick={onSelectItem}
                isWatchlisted={watchlistIds.includes(item.id)} onToggleWatchlist={onToggleWatchlist}
                variant={title === "Great Movies Now" ? "poster" : "landscape"} mubiCatalog={title !== "Great Movies Now"} letterboxdPoster={title === "Great Movies Now"} />
            </div>
          ))}
        </div>
      ) : (
        <div
          className={
            horizontal ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4" :
            posterDensity === "compact"
              ? "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-9 gap-2.5 sm:gap-3"
              : "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4"
          }
        >
          {items.map((item) => (
            <div key={`${item.type}-${item.id}`} className={"min-w-0"}>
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
      {afterGrid && <div className="mt-10">{afterGrid}</div>}
    </section>
  );
};
