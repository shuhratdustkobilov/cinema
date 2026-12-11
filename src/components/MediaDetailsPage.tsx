import { useEffect, useMemo, useRef, useState, type FC } from "react";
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
  Tag,
  Tv,
} from "lucide-react";
import type { MediaItem } from "../types/media.ts";

interface MediaDetailsPageProps {
  item: MediaItem;
  onClose: () => void;
  onPlay: (item: MediaItem, season?: number, episode?: number) => void;
  isWatchlisted: boolean;
  onToggleWatchlist: (id: number, item?: MediaItem) => void;
}

function formatRuntime(minutes?: number): string | null {
  if (!minutes || minutes <= 0) return null;
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return hours ? `${hours}h ${remaining}m` : `${remaining}m`;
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
  const [showTrailer, setShowTrailer] = useState(false);
  const trailerRef = useRef<HTMLDivElement>(null);
  const isSeries = item.media_type === "tv" || item.type === "tv";
  const trailer = useMemo(
    () =>
      item.videos?.find((video) => video.type === "Trailer") ||
      item.videos?.find((video) => video.type === "Teaser") ||
      item.videos?.[0],
    [item.videos],
  );
  const runtime = formatRuntime(item.runtime);
  const releaseDate = displayDate(item.release_date);
  const year = item.release_date?.slice(0, 4) || item.year;
  const budget = formatMoney(item.budget);
  const revenue = formatMoney(item.revenue);
  const poster = item.poster_path;
  const backdrop = item.backdrop_path || poster;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [item.id]);

  useEffect(() => {
    if (showTrailer) {
      trailerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [showTrailer]);

  const play = () => {
    if (isSeries) onPlay(item, 1, 1);
    else onPlay(item);
  };

  const metadata = [
    { label: "Status", value: item.status },
    { label: "Original language", value: item.original_language?.toUpperCase() },
    { label: isSeries ? "First air date" : "Release date", value: releaseDate },
    { label: "Runtime", value: runtime },
    { label: "Certification", value: item.certification },
    { label: "Budget", value: budget },
    { label: "Revenue", value: revenue },
    ...(isSeries
      ? [{ label: "Seasons", value: item.seasons_count ? String(item.seasons_count) : undefined }]
      : []),
  ].filter((entry) => Boolean(entry.value));

  return (
    <div className="min-h-[calc(100vh-60px)] -mt-6 bg-[#05070b] text-white">
      {/* Apple TV-inspired title hero */}
      <section className="relative isolate overflow-hidden">
        <div
          className="absolute inset-0 -z-20 bg-cover bg-center"
          style={{ backgroundImage: backdrop ? `url("${backdrop}")` : undefined }}
        />
        <div className="absolute inset-0 -z-10 bg-[#030609]/70 backdrop-blur-[1px]" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#030609] via-[#030609]/85 to-[#030609]/45" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#05070b] via-transparent to-[#05070b]/35" />

        <div className="mx-auto max-w-[1440px] px-5 pb-16 pt-7 sm:px-8 sm:pb-20 lg:px-12">
          <button
            type="button"
            onClick={onClose}
            className="mb-9 inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/30 px-4 py-2 text-sm font-medium text-white/80 backdrop-blur transition hover:border-white/35 hover:bg-white/10 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to catalogue
          </button>

          <div className="grid items-center gap-8 md:grid-cols-[230px_minmax(0,1fr)] md:gap-10 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-14">
            <div className="mx-auto w-[190px] overflow-hidden rounded-xl border border-white/15 bg-white/5 shadow-2xl shadow-black/50 sm:w-[230px] md:mx-0 md:w-full lg:rounded-2xl">
              {poster ? (
                <img
                  src={poster}
                  alt={`${item.title} poster`}
                  loading="eager"
                  className="aspect-[2/3] w-full object-cover"
                />
              ) : (
                <div className="flex aspect-[2/3] items-center justify-center text-white/40">
                  <Clapperboard className="h-12 w-12" />
                </div>
              )}
            </div>

            <div className="max-w-4xl">
              <div className="mb-4 flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-white/65">
                <span className="rounded-full border border-sky-300/30 bg-sky-400/10 px-3 py-1 text-sky-200">
                  {item.type === "anime" ? (isSeries ? "Anime Series" : "Anime Film") : isSeries ? "TV Series" : "Movie"}
                </span>
                {item.certification && (
                  <span className="rounded border border-white/25 px-2 py-1">{item.certification}</span>
                )}
                {year && <span>{year}</span>}
              </div>

              <h1 className="max-w-4xl text-4xl font-bold leading-[1.03] tracking-[-0.045em] text-white sm:text-5xl lg:text-6xl">
                {item.title}
              </h1>
              {item.original_title && item.original_title !== item.title && (
                <p className="mt-2 text-base text-white/55">{item.original_title}</p>
              )}

              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-white/70">
                {item.vote_average > 0 && (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
                    <Star className="h-4 w-4 fill-current" />
                    {item.vote_average.toFixed(1)}
                    <span className="font-normal text-white/45">/ 10</span>
                  </span>
                )}
                {runtime && (
                  <span className="inline-flex items-center gap-1.5">
                    <Clock3 className="h-4 w-4" /> {runtime}
                  </span>
                )}
                {releaseDate && (
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays className="h-4 w-4" /> {releaseDate}
                  </span>
                )}
                {item.vote_count ? <span>{item.vote_count.toLocaleString()} TMDB ratings</span> : null}
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {item.genres.filter((genre) => genre !== "Anime").map((genre) => (
                  <span
                    key={genre}
                    className="rounded-full border border-white/15 bg-black/25 px-3 py-1 text-xs text-white/75"
                  >
                    {genre}
                  </span>
                ))}
              </div>

              {item.tagline && (
                <p className="mt-6 text-base italic text-sky-100/80">“{item.tagline}”</p>
              )}
              <p className="mt-4 max-w-3xl text-sm leading-7 text-white/75 sm:text-base">
                {item.overview}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={play}
                  className="inline-flex min-h-12 items-center gap-2.5 rounded-full bg-white px-7 py-3 text-sm font-bold text-black shadow-lg shadow-black/30 transition hover:scale-[1.02] hover:bg-zinc-200 active:scale-[0.98]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  {isSeries ? "Play Episode 1" : "Play Movie"}
                </button>
                {trailer && (
                  <button
                    type="button"
                    onClick={() => setShowTrailer(true)}
                    className="inline-flex min-h-12 items-center gap-2.5 rounded-full border border-white/30 bg-white/10 px-6 py-3 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    Watch Trailer
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onToggleWatchlist(item.id, item)}
                  className="inline-flex min-h-12 items-center gap-2 rounded-full border border-white/20 bg-black/20 px-5 py-3 text-sm font-semibold text-white/90 transition hover:bg-white/10"
                >
                  {isWatchlisted ? <Check className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
                  {isWatchlisted ? "In Watchlist" : "Add to Watchlist"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1440px] space-y-16 px-5 pb-20 pt-12 sm:px-8 lg:px-12">
        {/* Trailer */}
        <section ref={trailerRef} className="scroll-mt-24">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-300">Watch</p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Trailer</h2>
            </div>
            {trailer && <span className="text-xs text-white/45">Source: TMDB · YouTube</span>}
          </div>

          {trailer ? (
            showTrailer ? (
              <div className="aspect-video overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl">
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(trailer.key)}?autoplay=1&rel=0`}
                  title={`${item.title} — ${trailer.name}`}
                  className="h-full w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowTrailer(true)}
                className="group relative block aspect-video w-full overflow-hidden rounded-2xl border border-white/10 bg-[#111820] text-left shadow-2xl"
                aria-label={`Play trailer for ${item.title}`}
              >
                <img
                  src={`https://img.youtube.com/vi/${encodeURIComponent(trailer.key)}/maxresdefault.jpg`}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover opacity-70 transition duration-700 group-hover:scale-[1.02] group-hover:opacity-85"
                  onError={(event) => {
                    event.currentTarget.src = `https://img.youtube.com/vi/${encodeURIComponent(trailer.key)}/hqdefault.jpg`;
                  }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-black/15" />
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-black shadow-xl transition group-hover:scale-110">
                    <Play className="ml-1 h-7 w-7 fill-current" />
                  </span>
                </span>
                <span className="absolute bottom-5 left-6 right-6">
                  <span className="block text-lg font-bold text-white sm:text-2xl">{trailer.name}</span>
                  <span className="mt-1 block text-sm text-white/65">{trailer.official ? "Official " : ""}{trailer.type} · YouTube</span>
                </span>
              </button>
            )
          ) : (
            <div className="flex aspect-video max-h-[420px] items-center justify-center rounded-2xl border border-white/10 bg-[#0c1118] px-6 text-center text-sm text-white/45">
              TMDB’da hozircha treyler mavjud emas.
            </div>
          )}
        </section>

        {/* Cast */}
        {item.cast && item.cast.length > 0 && (
          <section>
            <div className="mb-5">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-300">People</p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Top billed cast</h2>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8">
              {item.cast.slice(0, 16).map((person) => (
                <div key={person.id} className="overflow-hidden rounded-xl border border-white/10 bg-[#0c1118]">
                  {person.profile_path ? (
                    <img src={person.profile_path} alt={person.name} loading="lazy" className="aspect-[4/5] w-full object-cover object-top" />
                  ) : (
                    <div className="flex aspect-[4/5] items-center justify-center bg-white/[0.04] text-3xl font-semibold text-white/35">
                      {person.name.charAt(0)}
                    </div>
                  )}
                  <div className="p-3">
                    <p className="line-clamp-1 text-sm font-semibold text-white">{person.name}</p>
                    {person.character && <p className="mt-1 line-clamp-2 text-xs text-white/45">{person.character}</p>}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* TMDB information */}
        <section>
          <div className="mb-6">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-300">The Movie Database</p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Movie information</h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-white/50">
              Film haqidagi ma’lumotlar TMDB bazasidan olinadi va yangilanadi.
            </p>
          </div>

          {metadata.length > 0 && (
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 sm:grid-cols-3 lg:grid-cols-4">
              {metadata.map((entry) => (
                <div key={entry.label} className="min-h-[94px] bg-[#0b1017] p-4 sm:p-5">
                  <p className="text-xs font-medium text-white/40">{entry.label}</p>
                  <p className="mt-2 break-words text-sm font-semibold text-white/90">{entry.value}</p>
                </div>
              ))}
            </div>
          )}

          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <div className="space-y-5 rounded-2xl border border-white/10 bg-[#0b1017] p-5 sm:p-6">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Globe2 className="h-4 w-4 text-sky-300" /> Production & languages
              </div>
              {item.production_companies && item.production_companies.length > 0 && (
                <div>
                  <p className="mb-2 text-xs text-white/40">Production companies</p>
                  <p className="text-sm leading-6 text-white/80">{item.production_companies.join(" · ")}</p>
                </div>
              )}
              {item.networks && item.networks.length > 0 && (
                <div>
                  <p className="mb-2 text-xs text-white/40">Networks</p>
                  <p className="text-sm leading-6 text-white/80">{item.networks.join(" · ")}</p>
                </div>
              )}
              {item.production_countries && item.production_countries.length > 0 && (
                <div>
                  <p className="mb-2 text-xs text-white/40">Countries</p>
                  <p className="text-sm leading-6 text-white/80">{item.production_countries.join(" · ")}</p>
                </div>
              )}
              {item.spoken_languages && item.spoken_languages.length > 0 && (
                <div>
                  <p className="mb-2 text-xs text-white/40">Spoken languages</p>
                  <p className="text-sm leading-6 text-white/80">{item.spoken_languages.join(" · ")}</p>
                </div>
              )}
              {(!item.production_companies?.length && !item.networks?.length && !item.production_countries?.length && !item.spoken_languages?.length) && (
                <p className="text-sm text-white/45">No production details are listed on TMDB yet.</p>
              )}
            </div>

            <div className="space-y-5 rounded-2xl border border-white/10 bg-[#0b1017] p-5 sm:p-6">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Tag className="h-4 w-4 text-sky-300" /> Keywords
              </div>
              {item.keywords && item.keywords.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {item.keywords.map((keyword) => (
                    <span key={keyword} className="rounded-md border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-white/65">
                      {keyword}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-white/45">TMDB’da kalit so‘zlar kiritilmagan.</p>
              )}
            </div>
          </div>

          {item.crew && item.crew.length > 0 && (
            <div className="mt-5 rounded-2xl border border-white/10 bg-[#0b1017] p-5 sm:p-6">
              <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
                <Tv className="h-4 w-4 text-sky-300" /> Filmmakers
              </div>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {item.crew.map((person, index) => (
                  <div key={`${person.id}-${person.job}-${index}`}>
                    <p className="text-sm font-semibold text-white/85">{person.name}</p>
                    <p className="mt-1 text-xs text-white/40">{person.job}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5 text-xs text-white/35">
            <span>TMDB ID: {item.id}</span>
            <a
              href={`https://www.themoviedb.org/${isSeries ? "tv" : "movie"}/${item.id}`}
              target="_blank"
              rel="noreferrer"
              className="text-sky-300 transition hover:text-sky-200"
            >
              View on TMDB ↗
            </a>
          </div>
        </section>
      </div>
    </div>
  );
};
