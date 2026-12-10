import { useEffect, useState } from "react";
import {
  X,
  Play,
  Bookmark,
  Star,
  Calendar,
  Tv,
  Sparkles,
  Check,
} from "lucide-react";
import type { MediaItem, Season } from "../types/media.ts";
import { getMediaSeason } from "../services/tmdbApi.ts";

interface MediaModalProps {
  item: MediaItem | null;
  onClose: () => void;
  onPlay: (item: MediaItem, season?: number, episode?: number) => void;
  isWatchlisted: boolean;
  onToggleWatchlist: (id: number, item?: MediaItem) => void;
}

export const MediaModal: React.FC<MediaModalProps> = ({
  item,
  onClose,
  onPlay,
  isWatchlisted,
  onToggleWatchlist,
}) => {
  const [selectedSeasonNumber, setSelectedSeasonNumber] = useState<number>(1);
  const [loadedSeason, setLoadedSeason] = useState<Season | null>(null);
  const [loadingEpisodes, setLoadingEpisodes] = useState(false);

  const isSeries = Boolean(
    item &&
      (item.media_type === "tv" ||
        item.type === "tv" ||
        item.seasons?.length ||
        item.seasons_count),
  );
  const seasons: Season[] = (item?.seasons || []).filter(
    (season) => season.season_number > 0,
  );
  const currentSeason =
    seasons.find((season) => season.season_number === selectedSeasonNumber) ||
    seasons[0];

  useEffect(() => {
    if (!item || !isSeries || !currentSeason) {
      setLoadedSeason(null);
      setLoadingEpisodes(false);
      return;
    }

    let active = true;
    setLoadingEpisodes(true);
    getMediaSeason(item.id, currentSeason.season_number)
      .then((season) => {
        if (active) setLoadedSeason(season);
      })
      .finally(() => {
        if (active) setLoadingEpisodes(false);
      });

    return () => {
      active = false;
    };
  }, [item?.id, item?.media_type, isSeries, currentSeason?.season_number]);

  const currentSeasonData =
    loadedSeason?.season_number === currentSeason?.season_number
      ? loadedSeason
      : currentSeason;

  if (!item) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 md:p-6 bg-[#00060d]/94 backdrop-blur-md overflow-y-auto animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl bg-white rounded-2xl border border-[#e5e5ea] shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-3.5 right-3.5 z-20 w-8 h-8 rounded-full bg-[#00060d]/94 hover:bg-[#0a1722] text-zinc-300 hover:text-white flex items-center justify-center border border-[#263b4b]/70 backdrop-blur-md transition-all cursor-pointer"
          title="Close details"
          aria-label="Close details"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Modal Scrollable Container */}
        <div className="overflow-y-auto flex-1">
          {/* Header Backdrop */}
          <div className="relative h-64 sm:h-80 w-full overflow-hidden bg-[#0a1722]">
            <img
              src={item.backdrop_path || item.poster_path}
              alt={`Backdrop for ${item.title} streaming on Vi-Play`}
              loading="eager"
              decoding="async"
              width={1280}
              height={720}
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/40 to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-r from-zinc-950/90 via-transparent to-transparent" />

            {/* Title Overlay in Banner */}
            <div className="absolute bottom-6 left-6 right-6 flex items-end justify-between gap-4">
              <div className="space-y-1.5 max-w-xl">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-sky-600/30 text-sky-300 border border-sky-500/40">
                    {item.type === "anime"
                      ? item.media_type === "movie"
                        ? "Anime Movie"
                        : "Anime Series"
                      : item.type}
                  </span>
                  <span className="flex items-center gap-1 text-xs text-amber-400 font-semibold">
                    <Star className="w-3.5 h-3.5 fill-amber-400" />
                    {item.vote_average.toFixed(1)}
                  </span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight leading-tight">
                  {item.title}
                </h1>
                {item.tagline && (
                  <p className="text-xs sm:text-sm text-sky-300/80 italic line-clamp-1">
                    "{item.tagline}"
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Modal Content Body */}
          <div className="p-6 sm:p-8 space-y-6">
            {/* Quick Actions & Meta */}
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#e5e5ea]">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  onClick={() => {
                    if (isSeries && currentSeasonData?.episodes?.length) {
                      onPlay(
                        item,
                        currentSeasonData.season_number,
                        currentSeasonData.episodes[0].episode_number,
                      );
                    } else if (isSeries) {
                      onPlay(item, 1, 1);
                    } else {
                      onPlay(item);
                    }
                  }}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white font-semibold shadow-lg shadow-sky-600/30 transition-all cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  {isSeries ? "Play S1 E1" : "Play Movie"}
                </button>

                <button
                  onClick={() => onToggleWatchlist(item.id, item)}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium border transition-all cursor-pointer ${
                    isWatchlisted
                      ? "bg-purple-950/60 border-sky-500 text-sky-300"
                      : "bg-[#f5f5f7] hover:bg-[#eeeeF0] border-[#e5e5ea] text-[#1d1d1f]"
                  }`}
                >
                  {isWatchlisted ? (
                    <Check className="w-4 h-4" />
                  ) : (
                    <Bookmark className="w-4 h-4" />
                  )}
                  {isWatchlisted ? "In Watchlist" : "Add to Watchlist"}
                </button>
              </div>

              <div className="flex items-center gap-4 text-xs text-[#6e6e73]">
                <span className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#86868b]" />
                  {item.release_date}
                </span>
                {item.genres.map((g) => (
                  <span
                    key={g}
                    className="px-2 py-0.5 rounded bg-[#f5f5f7] border border-[#e5e5ea] text-[#6e6e73]"
                  >
                    {g}
                  </span>
                ))}
              </div>
            </div>

            {/* Overview / Synopsis */}
            <div className="space-y-2">
              <h2 className="text-sm font-semibold text-[#6e6e73] uppercase tracking-wider">
                Overview
              </h2>
              <p className="text-sm sm:text-base text-[#424245] leading-relaxed">
                {item.overview}
              </p>
            </div>

            {/* Seasons & Episodes for TV and Anime */}
            {isSeries && seasons.length > 0 && (
              <div className="space-y-4 pt-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#6e6e73] uppercase tracking-wider flex items-center gap-2">
                    {item.type === "anime" ? (
                      <Sparkles className="w-4 h-4 text-sky-400" />
                    ) : (
                      <Tv className="w-4 h-4 text-indigo-400" />
                    )}
                    Episodes & Seasons
                  </h2>
                </div>

                {/* Season Tabs */}
                {seasons.length > 1 && (
                  <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                    {seasons.map((season) => (
                      <button
                        key={season.season_number}
                        onClick={() =>
                          setSelectedSeasonNumber(season.season_number)
                        }
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                          selectedSeasonNumber === season.season_number
                            ? "bg-sky-600 text-white shadow-sm"
                            : "bg-[#f5f5f7] text-[#6e6e73] hover:text-[#1d1d1f] border border-[#e5e5ea]"
                        }`}
                      >
                        {season.name || `Season ${season.season_number}`}
                      </button>
                    ))}
                  </div>
                )}

                {/* Episodes are loaded on demand from TMDB for the selected season. */}
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {loadingEpisodes && (
                    <p className="px-3 py-4 text-xs text-[#6e6e73]">
                      Loading episodes from TMDB…
                    </p>
                  )}
                  {!loadingEpisodes && !currentSeasonData?.episodes?.length && (
                    <p className="px-3 py-4 text-xs text-[#6e6e73]">
                      Episode information is not available for this season.
                    </p>
                  )}
                  {currentSeasonData?.episodes?.map((ep) => (
                    <div
                      key={ep.episode_number}
                      onClick={() =>
                        onPlay(
                          item,
                          currentSeasonData.season_number,
                          ep.episode_number,
                        )
                      }
                      className="group flex items-center justify-between p-3 rounded-xl bg-[#fafafa] hover:bg-[#f5f5f7] border border-[#e5e5ea] hover:border-sky-500/40 transition-all cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-[#f5f5f7] group-hover:bg-sky-600/10 text-[#6e6e73] group-hover:text-sky-300 flex items-center justify-center shrink-0 font-semibold text-xs transition-colors">
                          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-[#1d1d1f] group-hover:text-[#007aff] truncate">
                            EP {ep.episode_number}: {ep.name}
                          </h3>
                          {ep.overview && (
                            <p className="text-xs text-[#6e6e73] truncate max-w-xl">
                              {ep.overview}
                            </p>
                          )}
                        </div>
                      </div>
                      {ep.runtime && (
                        <span className="text-xs text-[#86868b] shrink-0 ml-3">
                          {ep.runtime}m
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
