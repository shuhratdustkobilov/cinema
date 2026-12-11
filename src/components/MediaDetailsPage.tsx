import { useEffect, useMemo, useRef, useState, type FC } from "react";
import {
  ArrowLeft,
  Bookmark,
  CalendarDays,
  Check,
  Clapperboard,
  Clock3,
  ExternalLink,
  Globe2,
  Play,
  Star,
  Tag,
  Tv,
} from "lucide-react";
import type { MediaItem, MediaVideo } from "../types/media.ts";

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
  return hours && remaining ? `${hours}h ${remaining}m` : hours ? `${hours}h` : `${remaining}m`;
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

function getYoutubeThumbnail(video: MediaVideo): string {
  return `https://img.youtube.com/vi/${encodeURIComponent(video.key)}/hqdefault.jpg`;
}

export const MediaDetailsPage: FC<MediaDetailsPageProps> = ({
  item,
  onClose,
  onPlay,
  isWatchlisted,
  onToggleWatchlist,
}) => {
  const [activeTrailer, setActiveTrailer] = useState<MediaVideo | null>(null);
  const trailerRef = useRef<HTMLElement>(null);
  const isSeries = item.media_type === "tv" || item.type === "tv";
  const videos = useMemo(
    () =>
      (item.videos || [])
        .filter((video) => video.site === "YouTube" && video.key)
        .sort((a, b) => {
          const scoreA = (a.official ? 4 : 0) + (a.type === "Trailer" ? 3 : a.type === "Teaser" ? 1 : 0);
          const scoreB = (b.official ? 4 : 0) + (b.type === "Trailer" ? 3 : b.type === "Teaser" ? 1 : 0);
          return scoreB - scoreA;
        }),
    [item.videos],
  );
  const primaryTrailer = videos[0];
  const runtime = formatRuntime(item.runtime);
  const releaseDate = displayDate(item.release_date);
  const year = item.release_date?.slice(0, 4) || item.year;
  const budget = formatMoney(item.budget);
  const revenue = formatMoney(item.revenue);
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

  const watchTrailer = (video: MediaVideo) => {
    setActiveTrailer(video);
    trailerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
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
    <div className="w-full bg-[#05070b] text-white">
      {/* Full-width Apple TV-style cinematic hero: no poster column. */}
      <section className="relative isolate flex min-h-[650px] h-[min(76vw,790px)] max-h-[790px] w-full items-end overflow-hidden bg-[#030609] sm:min-h-[690px]">
        <div className="absolute inset-0 -z-30 bg-[#030609]">
          <img
            src={item.backdrop_path || ""}
            alt=""
            className="h-full w-full object-cover object-center"
            loading="eager"
            decoding="async"
          />
        </div>
        <div className="absolute inset-0 -z-20 bg-gradient-to-r from-black/95 via-black/65 to-black/10" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#05070b] via-black/10 to-black/30" />
        <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between px-5 py-5 sm:px-10">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/35 px-4 py-2 text-sm font-medium text-white/85 backdrop-blur-md transition hover:bg-white/15 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to catalogue
          </button>
          <span className="text-xs font-semibold tracking-[0.22em] text-white/60">ART TV</span>
        </div>

        <div className="mx-auto flex w-full max-w-[1600px] items-end justify-between gap-10 px-5 pb-14 pt-28 sm:px-10 sm:pb-16 lg:px-16">
          <div className="max-w-[680px]">
            <div className="mb-5 flex flex-wrap items-center gap-2 text-xs font-semibold text-white/75">
              <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 uppercase tracking-wider">
                {isSeries ? <Tv className="mr-1 inline h-3.5 w-3.5" /> : null}
                {item.type === "anime" ? (isSeries ? "Anime Series" : "Anime Film") : isSeries ? "TV Series" : "Movie"}
              </span>
              {item.certification && (
                <span className="rounded border border-white/35 px-2 py-1">{item.certification}</span>
              )}
              {year && <span>{year}</span>}
              {runtime && (
                <span className="inline-flex items-center gap-1.5">
                  <Clock3 className="h-3.5 w-3.5" />
                  {runtime}
                </span>
              )}
              {item.vote_average > 0 && (
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <Star className="h-3.5 w-3.5 fill-current" />
                  {item.vote_average.toFixed(1)} / 10
                </span>
              )}
            </div>

            {item.logo_path ? (
              <img
                src={item.logo_path}
                alt={item.title}
                className="mb-5 max-h-[150px] max-w-[min(78vw,430px)] object-contain object-left"
                loading="eager"
              />
            ) : (
              <h1 className="mb-5 max-w-3xl text-4xl font-black leading-[0.98] tracking-[-0.045em] text-white drop-shadow-2xl sm:text-5xl lg:text-6xl">
                {item.title}
              </h1>
            )}

            <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-white/80">
              {item.genres.filter((genre) => genre !== "Anime").slice(0, 4).map((genre) => (
                <span key={genre} className="rounded-full bg-white/10 px-3 py-1 backdrop-blur-sm">
                  {genre}
                </span>
              ))}
              {releaseDate && (
                <span className="inline-flex items-center gap-1.5 text-white/65">
                  <CalendarDays className="h-3.5 w-3.5" />
                  {releaseDate}
                </span>
              )}
              {item.vote_count ? (
                <span className="text-white/50">{item.vote_count.toLocaleString()} TMDB ratings</span>
              ) : null}
            </div>

            {item.tagline && (
              <p className="mb-3 text-sm font-medium italic text-white/80 sm:text-base">
                “{item.tagline}”
              </p>
            )}
            <p className="max-w-[620px] text-sm leading-6 text-white/80 sm:text-base sm:leading-7">
              {item.overview}
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={play}
                className="inline-flex min-h-12 items-center gap-2.5 rounded-full bg-white px-7 py-3 text-sm font-bold text-black shadow-lg shadow-black/30 transition hover:scale-[1.02] hover:bg-zinc-200 active:scale-[0.98]"
              >
                <Play className="h-4 w-4 fill-current" />
                {isSeries ? "Watch episode" : "Watch now"}
              </button>
              {primaryTrailer && (
                <button
                  type="button"
                  onClick={() => watchTrailer(primaryTrailer)}
                  className="inline-flex min-h-12 items-center gap-2.5 rounded-full border border-white/30 bg-white/10 px-6 py-3 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"
                >
                  <Clapperboard className="h-4 w-4" />
                  Watch trailer
                </button>
              )}
              <button
                type="button"
                onClick={() => onToggleWatchlist(item.id, item)}
                className="inline-flex min-h-12 items-center gap-2 rounded-full border border-white/25 bg-black/25 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/15"
              >
                {isWatchlisted ? <Check className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
                {isWatchlisted ? "In Watchlist" : "Add to Watchlist"}
              </button>
            </div>
          </div>

          {(directors.length > 0 || (item.cast?.length || 0) > 0) && (
            <div className="hidden max-w-[300px] shrink-0 pb-2 text-right text-xs leading-6 text-white/75 xl:block">
              {item.cast && item.cast.length > 0 && (
                <p>
                  <span className="text-white/45">Starring </span>
                  {item.cast.slice(0, 3).map((person) => person.name).join(", ")}
                </p>
              )}
              {directors.length > 0 && (
                <p>
                  <span className="text-white/45">Director </span>
                  {directors.slice(0, 2).join(", ")}
                </p>
              )}
              {writers.length > 0 && (
                <p>
                  <span className="text-white/45">Written by </span>
                  {writers.slice(0, 2).join(", ")}
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      <div className="mx-auto max-w-[1600px] space-y-16 px-5 pb-24 pt-10 sm:px-10 lg:px-16">
        {/* Apple TV-style trailer rail */}
        <section ref={trailerRef} className="scroll-mt-24">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-sky-300">Preview</p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Trailers</h2>
            </div>
            {videos.length > 0 && (
              <span className="text-xs text-white/45">{videos.length} videos from TMDB</span>
            )}
          </div>

          {activeTrailer && (
            <div className="mb-6 aspect-video overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(activeTrailer.key)}?autoplay=1&rel=0`}
                title={`${item.title} — ${activeTrailer.name}`}
                className="h-full w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            </div>
          )}

          {videos.length > 0 ? (
            <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-none">
              {videos.slice(0, 10).map((video) => (
                <button
                  key={video.id}
                  type="button"
                  onClick={() => setActiveTrailer(video)}
                  className={
                    "group relative w-[260px] shrink-0 overflow-hidden rounded-xl border text-left transition sm:w-[320px] " +
                    (activeTrailer?.id === video.id
                      ? "border-sky-300"
                      : "border-white/10 hover:border-white/30")
                  }
                >
                  <div className="relative aspect-video bg-[#111820]">
                    <img
                      src={getYoutubeThumbnail(video)}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
                    />
                    <span className="absolute inset-0 flex items-center justify-center bg-black/15">
                      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-black shadow-xl transition group-hover:scale-110">
                        <Play className="ml-0.5 h-5 w-5 fill-current" />
                      </span>
                    </span>
                  </div>
                  <div className="bg-[#0c1118] p-3">
                    <p className="line-clamp-1 text-sm font-semibold text-white">{video.name}</p>
                    <p className="mt-1 text-xs text-white/45">
                      {video.official ? "Official · " : ""}{video.type}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-white/10 bg-[#0c1118] px-5 py-8 text-sm text-white/45">
              TMDB’da hozircha treyler videosi kiritilmagan.
            </div>
          )}
        </section>

        {/* Synopsis and top-billed cast */}
        <section className="grid gap-12 lg:grid-cols-[minmax(0,1.4fr)_minmax(300px,0.8fr)]">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-sky-300">Story</p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">About {item.title}</h2>
            <p className="mt-4 max-w-4xl text-sm leading-7 text-white/70 sm:text-base">
              {item.overview || "No synopsis is available on TMDB."}
            </p>
            {item.cast && item.cast.length > 0 && (
              <div className="mt-10">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-sky-300">People</p>
                <h3 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">Starring</h3>
                <div className="mt-5 flex gap-4 overflow-x-auto pb-4 scrollbar-none">
                  {item.cast.slice(0, 16).map((person) => (
                    <div key={person.id} className="w-[132px] shrink-0 overflow-hidden rounded-xl border border-white/10 bg-[#0c1118]">
                      {person.profile_path ? (
                        <img src={person.profile_path} alt={person.name} loading="lazy" className="aspect-[2/3] w-full object-cover object-top" />
                      ) : (
                        <div className="flex aspect-[2/3] items-center justify-center bg-white/[0.04] text-3xl font-semibold text-white/35">
                          {person.name.charAt(0)}
                        </div>
                      )}
                      <div className="p-3">
                        <p className="line-clamp-2 text-sm font-semibold text-white">{person.name}</p>
                        {person.character && <p className="mt-1 line-clamp-2 text-xs text-white/45">{person.character}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {item.crew && item.crew.length > 0 && (
              <div className="mt-7 grid grid-cols-2 gap-5 sm:grid-cols-3">
                {item.crew.map((person, index) => (
                  <div key={`${person.id}-${person.job}-${index}`}>
                    <p className="text-sm font-semibold text-white/85">{person.name}</p>
                    <p className="mt-1 text-xs text-white/40">{person.job}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <aside className="space-y-6">
            <div className="rounded-2xl border border-white/10 bg-[#0b1017] p-5 sm:p-6">
              <div className="mb-5 flex items-center gap-2 text-sm font-semibold text-white">
                <Clapperboard className="h-4 w-4 text-sky-300" />
                TMDB information
              </div>
              <dl className="grid grid-cols-2 gap-x-5 gap-y-5 text-sm">
                {metadata.map((entry) => (
                  <div key={entry.label}>
                    <dt className="text-xs text-white/40">{entry.label}</dt>
                    <dd className="mt-1 break-words font-medium text-white/85">{entry.value}</dd>
                  </div>
                ))}
                <div>
                  <dt className="text-xs text-white/40">TMDB rating</dt>
                  <dd className="mt-1 inline-flex items-center gap-1.5 font-semibold text-amber-300">
                    <Star className="h-3.5 w-3.5 fill-current" />
                    {item.vote_average.toFixed(1)} / 10
                    <span className="font-normal text-white/35">({(item.vote_count || 0).toLocaleString()})</span>
                  </dd>
                </div>
              </dl>
              {item.homepage && (
                <a href={item.homepage} target="_blank" rel="noreferrer" className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-sky-300 hover:text-sky-200">
                  Official website <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#0b1017] p-5 sm:p-6">
              <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
                <Globe2 className="h-4 w-4 text-sky-300" />
                Production & languages
              </div>
              <div className="space-y-4 text-sm">
                {item.production_companies && item.production_companies.length > 0 && (
                  <div><p className="text-xs text-white/40">Production companies</p><p className="mt-1 text-white/80">{item.production_companies.join(" · ")}</p></div>
                )}
                {item.production_countries && item.production_countries.length > 0 && (
                  <div><p className="text-xs text-white/40">Countries</p><p className="mt-1 text-white/80">{item.production_countries.join(" · ")}</p></div>
                )}
                {item.spoken_languages && item.spoken_languages.length > 0 && (
                  <div><p className="text-xs text-white/40">Spoken languages</p><p className="mt-1 text-white/80">{item.spoken_languages.join(" · ")}</p></div>
                )}
                {item.networks && item.networks.length > 0 && (
                  <div><p className="text-xs text-white/40">Networks</p><p className="mt-1 text-white/80">{item.networks.join(" · ")}</p></div>
                )}
                {!item.production_companies?.length && !item.production_countries?.length && !item.spoken_languages?.length && !item.networks?.length && (
                  <p className="text-sm text-white/45">No production details are listed on TMDB yet.</p>
                )}
              </div>
            </div>

            {item.keywords && item.keywords.length > 0 && (
              <div className="rounded-2xl border border-white/10 bg-[#0b1017] p-5 sm:p-6">
                <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
                  <Tag className="h-4 w-4 text-sky-300" /> Keywords
                </div>
                <div className="flex flex-wrap gap-2">
                  {item.keywords.slice(0, 24).map((keyword) => (
                    <span key={keyword} className="rounded-md border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-white/65">
                      {keyword}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {item.imdb_id && (
              <a href={`https://www.imdb.com/title/${item.imdb_id}/`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-xs font-semibold text-white/55 hover:text-white">
                IMDb <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </aside>
        </section>

        {/* Full metadata footer */}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-6 text-xs text-white/35">
          <span>TMDB ID: {item.id}</span>
          <a
            href={`https://www.themoviedb.org/${isSeries ? "tv" : "movie"}/${item.id}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-sky-300 transition hover:text-sky-200"
          >
            View on TMDB <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </footer>
      </div>
    </div>
  );
};
