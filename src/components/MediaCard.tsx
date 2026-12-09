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
}

export const MediaCard: React.FC<MediaCardProps> = ({
  item,
  onClick,
  onPlay,
  isWatchlisted,
  onToggleWatchlist,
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
        border: "1px solid rgba(255,255,255,0.05)",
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
          "rgba(255,255,255,0.05)";
        (e.currentTarget as HTMLAnchorElement).style.boxShadow = "none";
      }}
    >
      {/* Poster */}
      <div
        className="relative aspect-video w-full overflow-hidden"
        style={{ background: "#07121c" }}
      >
        {artwork.src ? (
          <img
            src={artwork.src}
            onError={artwork.tryNext}
            alt={altText}
            loading="lazy"
            decoding="async"
            width={1280}
            height={720}
            className="w-full h-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#102536] to-[#050b12] px-4 text-center text-sm font-semibold text-zinc-500">
            {item.title}
          </div>
        )}

  {/* Rating badge — top right */}
        <span
          className="absolute top-2 right-2 flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-md text-amber-400"
          style={{
            background: "rgba(0,0,0,0.80)",
            backdropFilter: "blur(6px)",
            border: "1px solid rgba(255,255,255,0.08)",
          }}
        >
          <Star className="w-2.5 h-2.5 fill-amber-400" aria-hidden="true" />
          {item.vote_average.toFixed(1)}
        </span>

        {/* Hover / focus overlay with play + watchlist */}
        <div
          className="absolute inset-0 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-300 flex items-center justify-center gap-2.5"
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
            className="w-12 h-12 rounded-full flex items-center justify-center text-white transition-all cursor-pointer transform scale-90 group-hover:scale-100 group-focus-within:scale-100 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950"
            style={{
              background: "var(--color-accent)",
              boxShadow: "0 0 20px var(--color-accent-glow)",
            }}
            title="Play"
            aria-label={`Play ${item.title}`}
          >
            <Play className="w-5 h-5 fill-current ml-0.5" aria-hidden="true" />
          </button>

          <button
            onClick={(e) => {
              e.stopPropagation();
              onToggleWatchlist(item.id, item);
            }}
            className="w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950"
            style={{
              background: isWatchlisted
                ? "rgba(0,168,225,0.20)"
                : "rgba(0,0,0,0.75)",
              backdropFilter: "blur(6px)",
              borderColor: isWatchlisted
                ? "var(--color-accent)"
                : "rgba(255,255,255,0.15)",
              color: isWatchlisted ? "#7dd3fc" : "#d4d4d8",
            }}
            title={isWatchlisted ? "Remove from Watchlist" : "Add to Watchlist"}
            aria-label={
              isWatchlisted
                ? `Remove ${item.title} from Watchlist`
                : `Add ${item.title} to Watchlist`
            }
          >
            {isWatchlisted ? (
              <Check className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Bookmark className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Card info */}
      <div
        className="px-1.5 py-2"
        style={{ background: "var(--color-bg)" }}
      >
        <h3 className="text-[13px] font-medium text-zinc-100 line-clamp-1 group-hover:text-white transition-colors">
          {item.title}
        </h3>
      </div>
    </a>
  );
};
