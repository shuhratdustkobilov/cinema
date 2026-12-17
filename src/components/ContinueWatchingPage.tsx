import { useEffect, useState } from "react";
import { ArrowLeft, Clock3, Play, Trash2 } from "lucide-react";
import type { MediaItem } from "../types/media.ts";
import {
  clearWatchHistoryItem,
  getWatchHistory,
  HISTORY_CHANGE_EVENT,
  type WatchHistoryItem,
} from "../services/watchHistory.ts";

interface ContinueWatchingPageProps {
  onPlay: (item: MediaItem, season?: number, episode?: number) => void;
  onSelectItem: (item: MediaItem) => void;
  onBack: () => void;
}

export const ContinueWatchingPage: React.FC<ContinueWatchingPageProps> = ({
  onPlay,
  onSelectItem,
  onBack,
}) => {
  const [history, setHistory] = useState<WatchHistoryItem[]>(getWatchHistory);

  useEffect(() => {
    const refresh = () => setHistory(getWatchHistory());
    window.addEventListener("storage", refresh);
    window.addEventListener(HISTORY_CHANGE_EVENT, refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener(HISTORY_CHANGE_EVENT, refresh);
    };
  }, []);

  const removeItem = (
    event: React.MouseEvent<HTMLButtonElement>,
    entry: WatchHistoryItem,
  ) => {
    event.stopPropagation();
    clearWatchHistoryItem(entry.item.id, entry.season, entry.episode);
    setHistory(getWatchHistory());
  };

  return (
    <section className="mx-auto w-full max-w-[1800px] animate-slideUp">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm text-[#6e6e73]">
            <Clock3 className="h-4 w-4" />
            <span>SHUHART</span>
          </div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-extrabold tracking-tight text-[#1d1d1f] sm:text-3xl">
              Continue Watching
            </h1>
            <span className="rounded-full border border-[#e5e5ea] bg-[#f5f5f7] px-2.5 py-1 text-xs font-bold text-[#6e6e73]">
              {history.length}
            </span>
          </div>
          <p className="mt-2 text-sm text-[#6e6e73]">
            Pick up where you left off.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {history.length > 0 && (
            <button type="button" onClick={() => {
              if (!window.confirm("Clear all Continue Watching history?")) return;
              for (const entry of getWatchHistory()) clearWatchHistoryItem(entry.item.id, entry.season, entry.episode);
              setHistory(getWatchHistory());
            }} className="inline-flex items-center gap-2 rounded-lg border border-[#e5e5ea] px-3.5 py-2 text-sm font-semibold text-[#9ca3af] transition hover:bg-rose-500/10 hover:text-rose-400">
              <Trash2 className="h-4 w-4" /> Clear All
            </button>
          )}
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-lg border border-[#e5e5ea] px-3.5 py-2 text-sm font-semibold text-[#6e6e73] transition hover:border-[#d2d2d7] hover:bg-[#f5f5f7] hover:text-[#1d1d1f]"
        >
          <ArrowLeft className="h-4 w-4" />
          Browse titles
        </button>
        </div>
      </div>

      {history.length === 0 ? (
        <div className="flex min-h-[300px] flex-col items-center justify-center rounded-2xl border border-[#e5e5ea] bg-[#fafafa] px-5 text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#f5f5f7] text-[#6e6e73]">
            <Clock3 className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-bold text-[#1d1d1f]">Nothing to continue yet</h2>
          <p className="mt-2 max-w-sm text-sm leading-6 text-[#6e6e73]">
            Titles you start watching will appear here, so you can easily resume them later.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="mt-5 rounded-lg bg-white px-5 py-2.5 text-sm font-bold text-black transition hover:bg-zinc-200"
          >
            Explore SHUHART
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
          {history.map((entry) => {
            const isEpisode =
              entry.season !== undefined && entry.episode !== undefined;
            const label = isEpisode
              ? `S${entry.season} · E${entry.episode}`
              : entry.item.genres?.[0] || "Movie";

            return (
              <article
                key={`${entry.item.id}-${entry.season ?? 0}-${entry.episode ?? 0}`}
                className="group min-w-0 overflow-hidden rounded-xl border border-[#e5e5ea] bg-white transition duration-300 hover:-translate-y-0.5 hover:border-[#d2d2d7]"
              >
                <button
                  type="button"
                  onClick={() => onSelectItem(entry.item)}
                  className="relative block aspect-video w-full overflow-hidden bg-black text-left"
                  aria-label={`Details for ${entry.item.title}`}
                >
                  <img
                    src={entry.item.backdrop_path || entry.item.poster_path}
                    alt={entry.item.title}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/10" />
                  <div className="absolute inset-0 flex items-center justify-center bg-black/20 opacity-0 transition group-hover:opacity-100">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-black shadow-xl">
                      <Play className="ml-0.5 h-5 w-5 fill-current" />
                    </span>
                  </div>
                  <span className="absolute bottom-0 left-0 h-1 w-full bg-white/20">
                    <span
                      className="block h-full bg-[#00a8e1]"
                      style={{ width: `${Math.max(0, Math.min(100, entry.progressPercent))}%` }}
                    />
                  </span>
                </button>

                <div className="flex items-center justify-between gap-3 px-3.5 py-3">
                  <button
                    type="button"
                    onClick={() => onPlay(entry.item, entry.season, entry.episode)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="block truncate text-sm font-bold text-[#1d1d1f] transition group-hover:text-sky-700">
                      {entry.item.title}
                    </span>
                    <span className="mt-1 block text-xs text-[#6e6e73]">
                      {label} · Resume at {entry.progressPercent}%
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={(event) => removeItem(event, entry)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-500 transition hover:bg-rose-500/10 hover:text-rose-300"
                    aria-label={`Remove ${entry.item.title} from Continue Watching`}
                    title="Remove"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
