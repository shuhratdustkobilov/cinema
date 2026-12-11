import { useEffect, useMemo, useState, type FC } from "react";
import {
  ArrowLeft,
  Bookmark,
  CalendarDays,
  Check,
  Clapperboard,
  Clock3,
  Globe2,
  Play,
  Star,
  Tv,
  X,
} from "lucide-react";
import type { MediaItem, MediaVideo } from "../types/media.ts";

interface MediaDetailsPageProps {
  item: MediaItem;
  onClose: () => void;
  onPlay: (item: MediaItem, season?: number, episode?: number) => void;
  onSelectItem: (item: MediaItem) => void;
  isWatchlisted: boolean;
  onToggleWatchlist: (id: number, item?: MediaItem) => void;
}

function formatRuntime(minutes?: number): string | null {
  if (!minutes || minutes <= 0) return null;
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return hours && remaining
    ? `${hours}h ${remaining}m`
    : hours
      ? `${hours}h`
      : `${remaining}m`;
}

function formatMoney(value?: number): string | null {
  if (!value || value <= 0) return null;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

function displayDate(value?: string): string | null {
  if (!value) return null;
  const date = new Date(value + "T00:00:00");
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(date);
}

export const MediaDetailsPage: FC<MediaDetailsPageProps> = ({
  item,
  onClose,
  onPlay,
  isWatchlisted,
  onToggleWatchlist,
}) => {
  const [activeTrailer, setActiveTrailer] = useState<MediaVideo | null>(null);
  const isSeries = item.media_type === "tv" || item.type === "tv";
  const videos = useMemo(
    () =>
      (item.videos || [])
        .filter((video) => video.site === "YouTube" && video.key)
        .sort((a, b) => {
          const scoreA =
            (a.official ? 4 : 0) +
            (a.type === "Trailer" ? 3 : a.type === "Teaser" ? 1 : 0);
          const scoreB =
            (b.official ? 4 : 0) +
            (b.type === "Trailer" ? 3 : b.type === "Teaser" ? 1 : 0);
          return scoreB - scoreA;
        }),
    [item.videos],
  );
  const primaryTrailer =
    videos.find((video) => video.type === "Trailer" && video.official) ||
    videos.find((video) => video.type === "Trailer") ||
    videos.find((video) => video.type === "Teaser") ||
    videos[0];

  const runtime = formatRuntime(item.runtime);
  const releaseDate = displayDate(item.release_date);
  const year = item.release_date?.slice(0, 4) || item.year;
  const directors = (item.crew || [])
    .filter((person) => person.job === "Director" || person.job === "Creator")
    .map((person) => person.name);
  const writers = (item.crew || [])
    .filter((person) => ["Writer", "Screenplay", "Story"].includes(person.job))
    .map((person) => person.name);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
    setActiveTrailer(null);
  }, [item.id]);

  const play = () => {
    if (isSeries) onPlay(item, 1, 1);
    else onPlay(item);
  };

  const metadata = [
    { label: "Status", value: item.status },
    { label: "Original Language", value: item.original_language?.toUpperCase() },
    { label: isSeries ? "First Air Date" : "Release Date", value: releaseDate },
    { label: "Runtime", value: runtime },
    { label: "Budget", value: formatMoney(item.budget) },
    { label: "Revenue", value: formatMoney(item.revenue) },
    ...(isSeries && item.seasons_count
      ? [{ label: "Seasons", value: String(item.seasons_count) }]
      : []),
  ].filter((entry) => Boolean(entry.value));

  return (
    <div className="w-full bg-white text-[#1d1d1f]">
      {/* Film overview: poster at left, TMDB title information at right. */}
      <section className="relative isolate mx-auto mt-0 w-[90%] max-w-[1600px] overflow-hidden rounded-xl bg-[#f2f0e6]">
        <div className="absolute inset-0 -z-20 overflow-hidden">
          {item.backdrop_path && (
            <img
              src={item.backdrop_path}
              alt=""
              className="h-full w-full scale-105 object-cover object-center opacity-25 blur-[1px]"
              loading="eager"
              decoding="async"
            />
          )}
        </div>
        <div className="absolute inset-0 -z-10 bg-[#f5f3e9]/80" />
        <div className="mx-auto grid max-w-[1400px] items-center gap-7 px-5 py-7 sm:grid-cols-[190px_minmax(0,1fr)] sm:gap-8 sm:px-8 sm:py-9 lg:grid-cols-[225px_minmax(0,1fr)] lg:gap-10 lg:px-10">
          <div className="mx-auto w-[170px] shrink-0 overflow-hidden rounded-lg bg-white shadow-lg sm:mx-0 sm:w-[190px] lg:w-[225px]">
            <img
              src={item.poster_path}
              alt={`${item.title} poster`}
              loading="eager"
              className="aspect-[2/3] w-full object-cover"
            />
            <button
              type="button"
              onClick={play}
              className="flex w-full items-center justify-center gap-2 bg-[#062b49] px-3 py-3 text-left text-white transition hover:bg-[#0a3d65]"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-white/10 text-[9px] font-black">
                ART
              </span>
              <span className="flex-1">
                <span className="block text-[10px] font-medium text-white/65">Now Streaming</span>
                <span className="block text-xs font-semibold">Watch Now</span>
              </span>
              <Play className="h-3.5 w-3.5 fill-current" />
            </button>
          </div>

          <div className="min-w-0 py-1">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <h1 className="text-2xl font-bold leading-tight tracking-tight text-[#171719] sm:text-3xl">
                {item.title}
              </h1>
              {year && <span className="text-xl font-normal text-[#66666b]">({year})</span>}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-[#414147]">
              {item.certification && (
                <span className="rounded border border-[#a5a5aa] px-1.5 py-0.5 font-semibold">
                  {item.certification}
                </span>
              )}
              {releaseDate && (
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="h-3.5 w-3.5 text-[#77777d]" />
                  {releaseDate}
                </span>
              )}
              {item.genres.length > 0 && (
                <span>{item.genres.filter((genre) => genre !== "Anime").join(", ")}</span>
              )}
              {runtime && (
                <span className="inline-flex items-center gap-1">
                  <Clock3 className="h-3.5 w-3.5 text-[#77777d]" />
                  {runtime}
                </span>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              {item.vote_average > 0 && (
                <div className="flex h-12 w-12 flex-col items-center justify-center rounded-full border-[3px] border-[#16a66a] bg-[#092f29] text-white shadow-sm">
                  <span className="text-sm font-bold leading-none">
                    {Math.round(item.vote_average * 10)}%
                  </span>
                </div>
              )}
              {item.vote_average > 0 && (
                <span className="text-xs font-semibold text-[#242428]">
                  TMDB Score
                  <span className="mt-0.5 block text-[10px] font-normal text-[#77777d]">
                    {item.vote_average.toFixed(1)} / 10
                  </span>
                </span>
              )}
              {primaryTrailer && (
                <button
                  type="button"
                  onClick={() => setActiveTrailer(primaryTrailer)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#092e4a] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#12486e]"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Play Trailer
                </button>
              )}
              <button
                type="button"
                onClick={() => onToggleWatchlist(item.id, item)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#c8c8cd] bg-white/70 px-4 py-2 text-xs font-semibold text-[#242428] transition hover:bg-white"
              >
                {isWatchlisted ? <Check className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
                {isWatchlisted ? "In Watchlist" : "Add to Watchlist"}
              </button>
            </div>

            {item.tagline && (
              <p className="mt-5 text-sm italic text-[#66666b]">“{item.tagline}”</p>
            )}
            <div className="mt-4 max-w-4xl">
              <h2 className="text-sm font-bold text-[#202024]">Overview</h2>
              <p className="mt-1.5 text-sm leading-6 text-[#303036]">
                {item.overview || "No synopsis is available on TMDB."}
              </p>
            </div>

            {(directors.length > 0 || writers.length > 0) && (
              <div className="mt-4 flex flex-wrap gap-x-8 gap-y-2 text-xs text-[#35353a]">
                {directors.length > 0 && (
                  <p>
                    <span className="font-semibold">{directors.slice(0, 2).join(", ")}</span>
                    <span className="ml-1 text-[#77777d]">Director</span>
                  </p>
                )}
                {writers.length > 0 && (
                  <p>
                    <span className="font-semibold">{writers.slice(0, 2).join(", ")}</span>
                    <span className="ml-1 text-[#77777d]">Screenplay / Story</span>
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Cast strip and concise TMDB facts. */}
      <section className="mx-auto grid w-[90%] max-w-[1600px] gap-8 px-0 pb-16 pt-7 sm:grid-cols-[minmax(0,1fr)_230px] lg:grid-cols-[minmax(0,1fr)_270px] lg:gap-10">
        <div className="min-w-0">
          {item.cast && item.cast.length > 0 && (
            <>
              <h2 className="mb-4 text-lg font-bold text-[#1d1d1f]">Top Billed Cast</h2>
              <div className="flex gap-3 overflow-x-auto pb-4 scrollbar-none">
                {item.cast.slice(0, 18).map((person) => (
                  <div
                    key={person.id}
                    className="w-[112px] shrink-0 overflow-hidden rounded-lg border border-[#e5e5ea] bg-white shadow-sm sm:w-[124px]"
                  >
                    {person.profile_path ? (
                      <img
                        src={person.profile_path}
                        alt={person.name}
                        loading="lazy"
                        className="aspect-[4/5] w-full object-cover object-top"
                      />
                    ) : (
                      <div className="flex aspect-[4/5] items-center justify-center bg-[#f0f1f3] text-3xl font-semibold text-[#99999f]">
                        {person.name.charAt(0)}
                      </div>
                    )}
                    <div className="p-2.5">
                      <p className="line-clamp-2 text-xs font-bold text-[#252529]">{person.name}</p>
                      {person.character && (
                        <p className="mt-1 line-clamp-2 text-[10px] leading-4 text-[#77777d]">
                          {person.character}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <aside className="space-y-4 border-t border-[#e5e5ea] pt-5 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-1">
          {metadata.map((entry) => (
            <div key={entry.label}>
              <p className="text-xs font-medium text-[#77777d]">{entry.label}</p>
              <p className="mt-0.5 text-sm font-medium text-[#252529]">{entry.value}</p>
            </div>
          ))}
          {item.homepage && (
            <a
              href={item.homepage}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 pt-1 text-xs font-semibold text-[#007aff] hover:text-[#0066cc]"
            >
              Official website <Globe2 className="h-3.5 w-3.5" />
            </a>
          )}
        </aside>
      </section>

      {activeTrailer && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4 sm:p-8">
          <button
            type="button"
            onClick={() => setActiveTrailer(null)}
            className="absolute right-4 top-4 z-10 rounded-full border border-white/25 bg-black/50 p-2 text-white transition hover:bg-white/15"
            aria-label="Close trailer"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="aspect-video w-full max-w-5xl overflow-hidden rounded-xl bg-black shadow-2xl">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(activeTrailer.key)}?autoplay=1&rel=0`}
              title={`${item.title} — ${activeTrailer.name}`}
              className="h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          </div>
        </div>
      )}
    </div>
  );
};
