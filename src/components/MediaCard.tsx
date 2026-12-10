import { Star, Play, Bookmark, Check } from "lucide-react";
import { useTmdbBackdrop } from "../hooks/useTmdbBackdrop.ts";
import type { MediaItem } from "../types/media.ts";
import { buildMediaPath } from "../utils/slug.ts";

interface MediaCardProps {
  item: MediaItem;
  onClick: (item: MediaItem) => void;
  onPlay: (item: MediaItem) => void;
  isWatchlisted: boolean;
  onToggleWatchlist: (id: number, item?: MediaItem) => void;
  variant?: "landscape" | "poster" | "editorial";
  posterFallback?: string;
  rank?: number;
}

export const MediaCard: React.FC<MediaCardProps> = ({
  item,
  onClick,
  onPlay,
  isWatchlisted,
  onToggleWatchlist,
  variant = "landscape",
  posterFallback,
  rank,
}) => {
  const mediaHref = buildMediaPath(item.type, item.id, item.title);
  const releaseYear = item.release_date?.slice(0, 4) || item.year || "";
  const altText = `${item.title}${releaseYear ? ` (${releaseYear})` : ""}`;
  const artwork = useTmdbBackdrop(item);

  return (
    <a
      href={mediaHref}
      onClick={(e) => {
        // Allow ctrl/cmd click to open in new tab
        if (!e.ctrlKey && !e.metaKey && !e.shiftKey) {
          e.preventDefault();
          onClick(item);
        }
      }}
      className="group relative flex flex-col rounded-xl overflow-hidden cursor-pointer transition-all duration-300 no-underline text-inherit"
      style={{
        background: "var(--color-surface)",
        border: "1px solid rgba(0,0,0,0.08)",
        transform: "translateY(0)",
      }}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLAnchorElement).style.transform =
          "translateY(-4px)";
        (e.currentTarget as HTMLAnchorElement).style.borderColor =
          "var(--color-accent)";
        (e.currentTarget as HTMLAnchorElement).style.boxShadow =
          "0 8px 32px var(--color-accent-glow)";
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLAnchorElement).style.transform =
          "translateY(0)";
        (e.currentTarget as HTMLAnchorElement).style.borderColor =
          "rgba(0,0,0,0.08)";
        (e.currentTarget as HTMLAnchorElement).style.boxShadow = "none";
      }}
    >
      {/* Artwork */}
      <div
        className={`relative w-full overflow-hidden ${variant === "editorial" ? "aspect-[4/5]" : variant === "poster" ? "aspect-[2/3]" : "aspect-video"}`}
        style={{ background: "#F5F5F7" }}
      >
        {(() => {
          const imageSrc =
            variant !== "landscape"
              ? item.poster_path || artwork.src
              : artwork.src || item.backdrop_path || item.poster_path;
          return imageSrc ? (
            <img
              src={imageSrc}
              onError={
                variant === "landscape"
                  ? artwork.tryNext
                  : (event) => {
                      const image = event.currentTarget;
                      if (
                        posterFallback &&
                        image.dataset.fallbackUsed !== "true"
                      ) {
                        image.dataset.fallbackUsed = "true";
                        image.src = posterFallback;
                      }
                    }
              }
              alt={altText}
              loading="lazy"
              decoding="async"
              width={variant !== "landscape" ? 500 : 1280}
              height={variant === "editorial" ? 625 : variant === "poster" ? 750 : 720}
              className="h-full w-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#f5f5f7] to-[#e8e8ed] px-4 text-center text-sm font-semibold text-[#6e6e73]">
              {item.title}
            </div>
          );
        })()}

        {variant !== "landscape" && (
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-black/15" />
        )}

        {variant === "poster" && rank !== undefined && (
          <span
            className="absolute left-3 top-2 z-10 font-display text-[38px] font-extrabold leading-none text-white"
            style={{ textShadow: "0 2px 10px rgba(0,0,0,0.65)" }}
          >
            {rank}
          </span>
        )}

        <span
          className="absolute right-2 top-2 z-10 flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold text-amber-400"
          style={{
            background: "rgba(0,0,0,0.80)",
            backdropFilter: "blur(6px)",
            border: "1px solid rgba(255,255,255,0.08)",
          }}
        >
          <Star className="h-2.5 w-2.5 fill-amber-400" aria-hidden="true" />
          {item.vote_average.toFixed(1)}
        </span>

        {variant !== "landscape" && (
          <div className="absolute inset-x-0 bottom-0 z-10 px-3 pb-3 pt-10 text-white">
            <h3 className="line-clamp-2 text-[14px] font-bold leading-[1.15] tracking-[-0.02em] drop-shadow-md">
              {item.title}
            </h3>
            <p className="mt-1 text-[11px] font-medium text-white/80 drop-shadow">
              {item.genres?.[0] || (item.type === "anime" ? "Anime" : item.type === "tv" ? "TV" : "Movie")}
            </p>
          </div>
        )}

        {/* Hover / focus overlay with play + watchlist */}
        <div
          className="absolute inset-0 z-20 flex items-center justify-center gap-2.5 opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-within:opacity-100"
          style={{
            background:
              "linear-gradient(to top, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.45) 50%, transparent 100%)",
          }}
        >
          <button
            onClick={(e) => {
              e.stopPropagation();
              onPlay(item);
            }}
            className="flex h-12 w-12 scale-90 transform cursor-pointer items-center justify-center rounded-full text-white transition-all group-hover:scale-100 group-focus-within:scale-100 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950"
            style={{
              background: "var(--color-accent)",
              boxShadow: "0 0 20px var(--color-accent-glow)",
            }}
            title="Play"
            aria-label={`Play ${item.title}`}
          >
            <Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden="true" />
          </button>

          <button
            onClick={(e) => {
              e.stopPropagation();
              onToggleWatchlist(item.id, item);
            }}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950"
            style={{
              background: isWatchlisted ? "rgba(0,168,225,0.20)" : "rgba(0,0,0,0.75)",
              backdropFilter: "blur(6px)",
              borderColor: isWatchlisted ? "var(--color-accent)" : "rgba(255,255,255,0.15)",
              color: isWatchlisted ? "#7dd3fc" : "#d4d4d8",
            }}
            title={isWatchlisted ? "Remove from Watchlist" : "Add to Watchlist"}
            aria-label={isWatchlisted ? `Remove ${item.title} from Watchlist` : `Add ${item.title} to Watchlist`}
          >
            {isWatchlisted ? (
              <Check className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Bookmark className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {variant !== "poster" && (
        <div className="px-1.5 py-2" style={{ background: "var(--color-bg)" }}>
          <h3 className="line-clamp-1 text-[13px] font-semibold text-[#1d1d1f] transition-colors group-hover:text-[#007aff]">
            {item.title}
          </h3>
        </div>
      )}
    </a>
  );
};
