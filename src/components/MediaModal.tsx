import { useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Bookmark,
  Check,
  Clapperboard,
  Clock3,
  ExternalLink,
  Globe2,
  Play,
  Star,
  Tv,
} from "lucide-react";
import type { MediaItem, MediaVideo, Season } from "../types/media.ts";

interface MediaModalProps {
  item: MediaItem | null;
  onClose: () => void;
  onPlay: (item: MediaItem, season?: number, episode?: number) => void;
  isWatchlisted: boolean;
  onToggleWatchlist: (id: number, item?: MediaItem) => void;
}

function formatDate(value?: string): string {
  if (!value) return "Not available";
  const date = new Date(value + "T00:00:00");
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      });
}

function formatRuntime(value?: number): string {
  if (!value || value <= 0) return "Not available";
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  if (hours && minutes) return `${hours}h ${minutes}m`;
  if (hours) return `${hours}h`;
  return `${minutes}m`;
}

function formatMoney(value?: number): string {
  if (!value || value <= 0) return "Not disclosed";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

export const MediaModal: React.FC<MediaModalProps> = ({
  item,
  onClose,
  onPlay,
  isWatchlisted,
  onToggleWatchlist,
}) => {
  const [selectedSeasonNumber, setSelectedSeasonNumber] = useState<number>(1);
  const [activeTrailer, setActiveTrailer] = useState<MediaVideo | null>(null);
  const trailerRef = useRef<HTMLElement>(null);

  const trailers = useMemo(
    () =>
      (item?.videos || [])
        .filter((video) => video.site === "YouTube" && video.key)
        .sort((a, b) => {
          const scoreA = (a.official ? 4 : 0) + (a.type === "Trailer" ? 2 : 0);
          const scoreB = (b.official ? 4 : 0) + (b.type === "Trailer" ? 2 : 0);
          return scoreB - scoreA;
        }),
    [item?.videos],
  );

  if (!item) return null;

  const isSeries =
    item.media_type === "tv" ||
    item.type === "tv" ||
    Boolean(item.seasons && item.seasons.length > 0) ||
    Boolean(item.seasons_count && item.seasons_count > 0);
  const seasons: Season[] = item.seasons || [];
  const currentSeason =
    seasons.find((season) => season.season_number === selectedSeasonNumber) || seasons[0];
  const year = (item.release_date || item.first_air_date || "").slice(0, 4);
  const directors = (item.crew || [])
    .filter((person) => person.job === "Director" || person.job === "Creator")
    .map((person) => person.name);
  const writers = (item.crew || [])
    .filter((person) => ["Writer", "Screenplay", "Story"].includes(person.job))
    .map((person) => person.name);

  const openTrailer = (video: MediaVideo) => {
    setActiveTrailer(video);
    trailerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const playTitle = () => {
    if (isSeries) {
      const firstEpisode = currentSeason?.episodes?.[0]?.episode_number ?? 1;
      onPlay(item, currentSeason?.season_number ?? 1, firstEpisode);
    } else {
      onPlay(item);
    }
  };

  const metadata = [
    { label: "Original title", value: item.original_title || item.title },
    { label: "Release date", value: formatDate(item.release_date) },
    { label: "Runtime", value: formatRuntime(item.runtime) },
    { label: "Status", value: item.status || "Not available" },
    { label: "Original language", value: item.original_language?.toUpperCase() || "Not available" },
    { label: "Content rating", value: item.certification || "Not rated" },
    { label: "Budget", value: formatMoney(item.budget) },
    { label: "Revenue", value: formatMoney(item.revenue) },
    ...(item.production_countries?.length
      ? [{ label: "Production countries", value: item.production_countries.join(", ") }]
      : []),
    ...(item.spoken_languages?.length
      ? [{ label: "Spoken languages", value: item.spoken_languages.join(", ") }]
      : []),
    ...(item.production_companies?.length
      ? [{ label: "Production companies", value: item.production_companies.join(", ") }]
      : []),
    ...(item.networks?.length
      ? [{ label: "Networks", value: item.networks.join(", ") }]
      : []),
  ];

  return (
    <div className="fixed inset-0 z-[80] h-[100dvh] overflow-y-auto overscroll-contain bg-[#05070b] text-white">
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-white/10 bg-[#05070b]/80 px-4 backdrop-blur-xl sm:h-16 sm:px-8">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-white/80 transition hover:bg-white/10 hover:text-white"
          aria-label="Back to catalogue"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back</span>
        </button>
        <div className="text-xs font-semibold tracking-[0.18em] text-white/45 sm:text-sm">
          ART TV <span className="px-1.5 text-white/20">/</span> DETAILS
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full p-2 text-2xl leading-none text-white/60 transition hover:bg-white/10 hover:text-white"
          aria-label="Close details"
          title="Close details"
        >
          ×
        </button>
      </header>

      <main>
        <section className="relative isolate flex min-h-[720px] items-center overflow-hidden pb-16 pt-10 sm:min-h-[760px] sm:pt-14">
          <div className="absolute inset-0 -z-20 bg-[#080c13]">
            <img
              src={item.backdrop_path || item.poster_path}
              alt=""
              className="h-full w-full object-cover object-center opacity-70"
              loading="eager"
              decoding="async"
            />
          </div>
          <div className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(3,6,11,0.96)_0%,rgba(3,6,11,0.78)_38%,rgba(3,6,11,0.3)_72%,rgba(3,6,11,0.1)_100%)]" />
          <div className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,#05070b_0%,rgba(5,7,11,0.88)_8%,rgba(5,7,11,0.08)_55%,rgba(5,7,11,0.18)_100%)]" />

          <div className="mx-auto grid w-full max-w-[1440px] grid-cols-1 items-center gap-8 px-5 sm:px-8 md:grid-cols-[240px_minmax(0,1fr)] md:gap-12 lg:grid-cols-[290px_minmax(0,1fr)] lg:gap-16">
            <div className="mx-auto w-[154px] shrink-0 overflow-hidden rounded-xl border border-white/15 bg-white/5 shadow-[0_25px_80px_rgba(0,0,0,0.5)] sm:w-[190px] md:w-full">
              <img
                src={item.poster_path}
                alt={item.title + " poster"}
                className="block aspect-[2/3] w-full object-cover"
                loading="eager"
                decoding="async"
              />
            </div>

            <div className="max-w-3xl">
              <div className="mb-4 flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-white/70">
                <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1">
                  {isSeries ? "TV Series" : "Movie"}
                </span>
                {item.certification && (
                  <span className="rounded border border-white/30 px-2 py-1">
                    {item.certification}
                  </span>
                )}
                {year && <span>{year}</span>}
                {item.runtime ? <span>{formatRuntime(item.runtime)}</span> : null}
              </div>

              <h1 className="max-w-4xl text-4xl font-bold leading-[1.02] tracking-[-0.045em] text-white sm:text-5xl lg:text-6xl">
                {item.title}
                {year && <span className="ml-2 text-white/55">({year})</span>}
              </h1>

              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-white/75">
                {item.vote_average > 0 && (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
                    <Star className="h-4 w-4 fill-current" />
                    {item.vote_average.toFixed(1)}
                    <span className="font-normal text-white/45">/ 10</span>
                  </span>
                )}
                {item.release_date && <span>{formatDate(item.release_date)}</span>}
                {item.genres.slice(0, 4).map((genre) => (
                  <span
                    key={genre}
                    className="rounded-full border border-white/15 bg-black/20 px-2.5 py-1 text-xs text-white/80"
                  >
                    {genre}
                  </span>
                ))}
              </div>

              {item.tagline && (
                <p className="mt-6 text-base italic text-white/75 sm:text-lg">
                  “{item.tagline}”
                </p>
              )}
              <p className="mt-4 max-w-2xl text-sm leading-7 text-white/80 sm:text-base">
                {item.overview}
              </p>

              {(directors.length > 0 || writers.length > 0) && (
                <div className="mt-5 flex flex-wrap gap-x-8 gap-y-2 text-xs text-white/60">
                  {directors.length > 0 && (
                    <p>
                      <span className="text-white/40">Directed by </span>
                      <span className="text-white/85">{directors.slice(0, 2).join(", ")}</span>
                    </p>
                  )}
                  {writers.length > 0 && (
                    <p>
                      <span className="text-white/40">Written by </span>
                      <span className="text-white/85">{writers.slice(0, 2).join(", ")}</span>
                    </p>
                  )}
                </div>
              )}

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={playTitle}
                  className="inline-flex min-h-12 items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-black transition hover:bg-zinc-200"
                >
                  <Play className="h-4 w-4 fill-current" />
                  {isSeries ? "Play episode" : "Play movie"}
                </button>
                {trailers[0] && (
                  <button
                    type="button"
                    onClick={() => openTrailer(trailers[0])}
                    className="inline-flex min-h-12 items-center gap-2 rounded-full border border-white/25 bg-white/10 px-6 py-3 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"
                  >
                    <Clapperboard className="h-4 w-4" />
                    Watch trailer
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onToggleWatchlist(item.id, item)}
                  className="inline-flex min-h-12 items-center gap-2 rounded-full border border-white/20 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"
                >
                  {isWatchlisted ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <Bookmark className="h-4 w-4" />
                  )}
                  {isWatchlisted ? "In Watchlist" : "Add to Watchlist"}
                </button>
              </div>
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-[1440px] space-y-16 px-5 pb-24 pt-10 sm:px-8 sm:pt-14">
          <section ref={trailerRef} className="scroll-mt-24">
            <div className="mb-5 flex items-end justify-between gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-sky-300">
                  Preview
                </p>
                <h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
                  Trailer
                </h2>
              </div>
              {trailers.length > 1 && (
                <span className="text-xs text-white/45">{trailers.length} videos</span>
              )}
            </div>
            {activeTrailer ? (
              <div className="relative aspect-video overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl">
                <iframe
                  title={activeTrailer.name || item.title + " trailer"}
                  src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(activeTrailer.key)}?autoplay=1&rel=0`}
                  className="absolute inset-0 h-full w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              </div>
            ) : trailers[0] ? (
              <button
                type="button"
                onClick={() => setActiveTrailer(trailers[0])}
                className="group relative block aspect-video w-full overflow-hidden rounded-2xl border border-white/10 bg-[#111820] text-left"
              >
                <img
                  src={`https://img.youtube.com/vi/${trailers[0].key}/hqdefault.jpg`}
                  alt={trailers[0].name || item.title + " trailer"}
                  className="h-full w-full object-cover opacity-80 transition duration-500 group-hover:scale-[1.02] group-hover:opacity-100"
                  loading="lazy"
                />
                <span className="absolute inset-0 flex items-center justify-center bg-black/20">
                  <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-black shadow-xl transition group-hover:scale-110">
                    <Play className="ml-1 h-6 w-6 fill-current" />
                  </span>
                </span>
                <span className="absolute bottom-5 left-5 text-sm font-semibold text-white">
                  {trailers[0].name || item.title + " trailer"}
                </span>
              </button>
            ) : (
              <div className="flex aspect-video items-center justify-center rounded-2xl border border-white/10 bg-[#0c1118] text-center text-sm text-white/45">
                No trailer is currently listed for this title on TMDB.
              </div>
            )}
            {trailers.length > 1 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {trailers.slice(0, 6).map((video) => (
                  <button
                    key={video.id}
                    type="button"
                    onClick={() => setActiveTrailer(video)}
                    className={
                      "rounded-full border px-4 py-2 text-xs font-medium transition " +
                      (activeTrailer?.id === video.id
                        ? "border-sky-400 bg-sky-400/15 text-sky-200"
                        : "border-white/10 bg-white/5 text-white/65 hover:bg-white/10")
                    }
                  >
                    {video.type}: {video.name}
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="grid gap-10 lg:grid-cols-[minmax(0,1.7fr)_minmax(280px,0.8fr)]">
            <div className="space-y-10">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-sky-300">
                  Story
                </p>
                <h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
                  Overview
                </h2>
                <p className="mt-4 max-w-4xl text-sm leading-7 text-white/70 sm:text-base">
                  {item.overview || "No synopsis is available on TMDB."}
                </p>
              </div>

              {item.cast && item.cast.length > 0 && (
                <div>
                  <div className="mb-5">
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-sky-300">
                      Cast
                    </p>
                    <h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
                      Top billed cast
                    </h2>
                  </div>
                  <div className="flex gap-4 overflow-x-auto pb-3">
                    {item.cast.slice(0, 16).map((person) => (
                      <div
                        key={person.id}
                        className="w-[132px] shrink-0 overflow-hidden rounded-xl border border-white/10 bg-white/[0.04]"
                      >
                        {person.profile_path ? (
                          <img
                            src={person.profile_path}
                            alt={person.name}
                            className="aspect-[2/3] w-full object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <div className="flex aspect-[2/3] items-center justify-center bg-white/5 text-3xl text-white/20">
                            {person.name.slice(0, 1)}
                          </div>
                        )}
                        <div className="p-3">
                          <p className="line-clamp-2 text-sm font-semibold text-white">
                            {person.name}
                          </p>
                          {person.character && (
                            <p className="mt-1 line-clamp-2 text-xs text-white/45">
                              {person.character}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {isSeries && seasons.length > 0 && (
                <div>
                  <div className="mb-4 flex items-center gap-2">
                    <Tv className="h-5 w-5 text-sky-300" />
                    <h2 className="text-2xl font-bold tracking-tight">Seasons & episodes</h2>
                  </div>
                  {seasons.length > 1 && (
                    <div className="mb-4 flex gap-2 overflow-x-auto">
                      {seasons.map((season) => (
                        <button
                          key={season.season_number}
                          type="button"
                          onClick={() => setSelectedSeasonNumber(season.season_number)}
                          className={
                            "shrink-0 rounded-full px-4 py-2 text-xs font-semibold " +
                            (selectedSeasonNumber === season.season_number
                              ? "bg-white text-black"
                              : "border border-white/15 bg-white/5 text-white/70")
                          }
                        >
                          {season.name || `Season ${season.season_number}`}
                        </button>
                      ))}
                    </div>
                  )}
                  {currentSeason?.episodes && currentSeason.episodes.length > 0 && (
                    <div className="space-y-2">
                      {currentSeason.episodes.map((episode) => (
                        <button
                          key={episode.episode_number}
                          type="button"
                          onClick={() =>
                            onPlay(item, currentSeason.season_number, episode.episode_number)
                          }
                          className="flex w-full items-center gap-4 rounded-xl border border-white/10 bg-white/[0.035] p-3 text-left transition hover:bg-white/[0.08]"
                        >
                          <Play className="h-4 w-4 shrink-0 text-sky-300" />
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold">
                              {episode.episode_number}. {episode.name}
                            </span>
                            {episode.overview && (
                              <span className="mt-1 block line-clamp-2 text-xs text-white/45">
                                {episode.overview}
                              </span>
                            )}
                          </span>
                          {episode.runtime && (
                            <span className="shrink-0 text-xs text-white/45">
                              {episode.runtime} min
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <aside className="space-y-6">
              <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-5">
                <div className="mb-4 flex items-center gap-2">
                  <Clapperboard className="h-4 w-4 text-sky-300" />
                  <h2 className="text-sm font-bold">TMDB details</h2>
                </div>
                <dl className="space-y-4 text-sm">
                  {metadata.map((entry) => (
                    <div key={entry.label}>
                      <dt className="text-xs text-white/40">{entry.label}</dt>
                      <dd className="mt-1 font-medium text-white/85">{entry.value}</dd>
                    </div>
                  ))}
                  {item.vote_average > 0 && (
                    <div>
                      <dt className="text-xs text-white/40">TMDB rating</dt>
                      <dd className="mt-1 inline-flex items-center gap-1.5 font-semibold text-amber-300">
                        <Star className="h-3.5 w-3.5 fill-current" />
                        {item.vote_average.toFixed(1)} / 10
                        <span className="font-normal text-white/35">
                          ({(item.vote_count || 0).toLocaleString()} votes)
                        </span>
                      </dd>
                    </div>
                  )}
                  {isSeries && item.seasons_count && (
                    <div>
                      <dt className="text-xs text-white/40">Seasons</dt>
                      <dd className="mt-1 font-medium text-white/85">{item.seasons_count}</dd>
                    </div>
                  )}
                </dl>
                {item.homepage && (
                  <a
                    href={item.homepage}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-sky-300 hover:text-sky-200"
                  >
                    Official website <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
                {item.imdb_id && (
                  <a
                    href={`https://www.imdb.com/title/${item.imdb_id}/`}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 flex items-center gap-2 text-xs font-semibold text-white/55 hover:text-white"
                  >
                    Open on IMDb <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>

              {directors.length > 0 && (
                <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-5">
                  <h2 className="mb-3 text-sm font-bold">Director / Creator</h2>
                  <p className="text-sm leading-6 text-white/70">{directors.join(", ")}</p>
                </div>
              )}
              {writers.length > 0 && (
                <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-5">
                  <h2 className="mb-3 text-sm font-bold">Writers</h2>
                  <p className="text-sm leading-6 text-white/70">{writers.join(", ")}</p>
                </div>
              )}
              {item.keywords && item.keywords.length > 0 && (
                <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-5">
                  <h2 className="mb-3 text-sm font-bold">Keywords</h2>
                  <div className="flex flex-wrap gap-2">
                    {item.keywords.slice(0, 18).map((keyword) => (
                      <span
                        key={keyword}
                        className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] text-white/60"
                      >
                        {keyword}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </aside>
          </section>

          <footer className="border-t border-white/10 pt-6 text-xs text-white/35">
            Movie and television metadata, artwork and ratings provided by TMDB.
          </footer>
        </div>
      </main>
    </div>
  );
};
