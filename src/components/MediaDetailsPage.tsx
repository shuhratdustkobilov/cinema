import { useEffect, useMemo, useRef, useState, type FC } from "react";
import {
  ArrowLeft,
  Bookmark,
  CalendarDays,
  Check,
  Clapperboard,
  Clock3,
  Play,
  Star,
  Tv,
  Globe2,
  Clapperboard,
} from "lucide-react";
import type { MediaItem, MediaVideo } from "../types/media.ts";
import { getRelatedMedia } from "../services/tmdbApi.ts";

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

function formatMoney(value?: number): string | null {
  if (!value || value <= 0) return null;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

export const MediaDetailsPage: FC<MediaDetailsPageProps> = ({
  item,
  onClose,
  onPlay,
  onSelectItem,
  isWatchlisted,
  onToggleWatchlist,
}) => {
  const [activeTrailer, setActiveTrailer] = useState<MediaVideo | null>(null);
  const [relatedItems, setRelatedItems] = useState<MediaItem[]>([]);
  const trailerRef = useRef<HTMLElement>(null);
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
  const budget = formatMoney(item.budget);
  const revenue = formatMoney(item.revenue);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
    setActiveTrailer(null);
    let active = true;
    setRelatedItems([]);
    getRelatedMedia(
      item.id,
      item.media_type || (isSeries ? "tv" : "movie"),
      item.type,
    ).then((results) => {
      if (active) setRelatedItems(results.filter((related) => related.id !== item.id).slice(0, 12));
    });
    return () => {
      active = false;
    };
  }, [item.id, item.media_type, item.type, isSeries]);

  const play = () => {
    if (isSeries) onPlay(item, 1, 1);
    else onPlay(item);
  };

  const watchTrailer = (video: MediaVideo) => {
    setActiveTrailer(video);
    trailerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="w-full bg-white text-[#1d1d1f]">
      {/* Cinematic title hero: only this area uses a dark image overlay. */}
      <section className="relative isolate mx-auto flex h-[min(66vw,760px)] min-h-[430px] max-h-[760px] w-[90%] max-w-[1760px] items-end overflow-hidden rounded-xl bg-[#111820] sm:min-h-[520px]">
        <div className="absolute inset-0 -z-30 bg-[#111820]">
          {item.backdrop_path && (
            <img
              src={item.backdrop_path}
              alt=""
              className="h-full w-full object-cover object-center"
              loading="eager"
              decoding="async"
            />
          )}
        </div>
        <div className="absolute inset-0 -z-20 bg-gradient-to-r from-black/75 via-black/35 to-black/5" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/80 via-black/10 to-black/15" />
        <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between px-5 py-5 sm:px-10">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-black/35 px-4 py-2 text-sm font-medium text-white/90 backdrop-blur-md transition hover:bg-black/55"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to catalogue
          </button>
          <span className="text-xs font-semibold tracking-[0.22em] text-white/75">ART TV</span>
        </div>

        <div className="mx-auto flex w-full max-w-[1600px] items-end justify-start px-5 pb-7 pt-24 sm:px-8 sm:pb-8 lg:px-8">
          <div className="w-full max-w-[370px]">
            <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold text-white/90">
              <span className="rounded-full border border-white/30 bg-black/30 px-2 py-0.5 uppercase tracking-wider backdrop-blur">
                {isSeries ? <Tv className="mr-1 inline h-3.5 w-3.5" /> : null}
                {item.type === "anime"
                  ? isSeries ? "Anime Series" : "Anime Film"
                  : isSeries ? "TV Series" : "Movie"}
              </span>
              {item.certification && (
                <span className="rounded border border-white/45 bg-black/20 px-2 py-1">
                  {item.certification}
                </span>
              )}
              {year && <span>{year}</span>}
              {runtime && (
                <span className="inline-flex items-center gap-1.5">
                  <Clock3 className="h-3.5 w-3.5" /> {runtime}
                </span>
              )}
              {item.vote_average > 0 && (
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <Star className="h-3.5 w-3.5 fill-current" />
                  {item.vote_average.toFixed(1)}
                </span>
              )}
            </div>

            {item.logo_path ? (
              <img
                src={item.logo_path}
                alt={item.title}
                className="mb-2 max-h-[76px] max-w-[340px] object-contain object-left drop-shadow-2xl"
                loading="eager"
              />
            ) : (
              <h1 className="mb-2 max-w-[350px] text-3xl font-black leading-[0.98] tracking-[-0.045em] text-white drop-shadow-2xl">
                {item.title}
              </h1>
            )}

            <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[11px] text-white/90">
              {item.genres.filter((genre) => genre !== "Anime").slice(0, 4).map((genre) => (
                <span key={genre}>{genre}</span>
              ))}
              {releaseDate && (
                <span className="inline-flex items-center gap-1.5 text-white/75">
                  <CalendarDays className="h-3.5 w-3.5" /> {releaseDate}
                </span>
              )}
              {item.vote_count ? (
                <span className="text-white/65">· {item.vote_count.toLocaleString()} ratings</span>
              ) : null}
            </div>

            {item.tagline && (
              <p className="mb-1 text-xs font-medium italic text-white/90">
                “{item.tagline}”
              </p>
            )}
            <p className="max-w-[360px] line-clamp-3 text-xs leading-[1.15rem] text-white/90">
              {item.overview}
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={play}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white px-3 py-2 text-[11px] font-bold text-black shadow-lg transition hover:scale-[1.02] hover:bg-zinc-100"
              >
                <Play className="h-4 w-4 fill-current" />
                {isSeries ? "Watch episode" : "Watch now"}
              </button>
              {videos[0] && (
                <button
                  type="button"
                  onClick={() => watchTrailer(videos[0])}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-white/45 bg-black/20 px-3 py-2 text-[11px] font-semibold text-white backdrop-blur transition hover:bg-black/40"
                >
                  <Clapperboard className="h-3.5 w-3.5" />
                  Trailer
                </button>
              )}
              <button
                type="button"
                onClick={() => onToggleWatchlist(item.id, item)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-white/40 bg-black/20 px-3 py-2 text-[11px] font-semibold text-white transition hover:bg-black/40"
              >
                {isWatchlisted ? <Check className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
                {isWatchlisted ? "In Watchlist" : "Watchlist"}
              </button>
            </div>
          </div>

        </div>
      </section>

      <div className="mx-auto max-w-[1600px] space-y-12 px-5 pb-20 pt-8 sm:px-10 lg:px-16">
        {/* Single primary trailer */}
        <section ref={trailerRef} className="scroll-mt-24">
          <h2 className="mb-4 text-xl font-bold tracking-tight text-[#1d1d1f] sm:text-2xl">
            Trailer
          </h2>
          {activeTrailer ? (
            <div className="aspect-video max-w-[760px] overflow-hidden rounded-xl bg-black">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(activeTrailer.key)}?autoplay=1&rel=0`}
                title={`${item.title} — ${activeTrailer.name}`}
                className="h-full w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            </div>
          ) : primaryTrailer ? (
            <button
              type="button"
              onClick={() => setActiveTrailer(primaryTrailer)}
              className="group relative block aspect-video w-full max-w-[760px] overflow-hidden rounded-xl bg-[#e9edf1] text-left shadow-sm"
              aria-label={`Play the main trailer for ${item.title}`}
            >
              <img
                src={getYoutubeThumbnail(primaryTrailer)}
                alt={primaryTrailer.name}
                loading="lazy"
                className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
              />
              <span className="absolute inset-0 flex items-center justify-center bg-black/10">
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-black shadow-lg transition group-hover:scale-110">
                  <Play className="ml-1 h-5 w-5 fill-current" />
                </span>
              </span>
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-5 pb-4 pt-12 text-sm font-semibold text-white">
                {primaryTrailer.name}
              </span>
            </button>
          ) : (
            <p className="max-w-[760px] rounded-lg bg-[#f5f5f7] px-4 py-5 text-sm text-[#6e6e73]">
              TMDB’da hozircha treyler videosi kiritilmagan.
            </p>
          )}
        </section>

        {/* Related titles, from TMDB recommendations */}
        {relatedItems.length > 0 && (
          <section>
            <h2 className="mb-4 text-xl font-bold tracking-tight text-[#1d1d1f] sm:text-2xl">Related</h2>
            <div className="flex gap-3 overflow-x-auto pb-3 scrollbar-none">
              {relatedItems.map((related) => (
                <button
                  key={`${related.media_type || related.type}-${related.id}`}
                  type="button"
                  onClick={() => onSelectItem(related)}
                  className="group w-[116px] shrink-0 overflow-hidden rounded-lg text-left sm:w-[140px]"
                >
                  <div className="relative overflow-hidden rounded-lg bg-[#eef0f2] shadow-sm">
                    <img
                      src={related.poster_path}
                      alt={related.title}
                      loading="lazy"
                      className="aspect-[2/3] w-full object-cover transition duration-500 group-hover:scale-[1.04]"
                    />
                    <span className="absolute right-2 top-2 rounded bg-black/75 px-1.5 py-1 text-[10px] font-semibold text-white">
                      ★ {related.vote_average.toFixed(1)}
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs font-semibold text-[#252529]">{related.title}</p>
                  <p className="mt-1 text-[11px] text-[#77777d]">{(related.release_date || "").slice(0, 4)}</p>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Detailed title information belongs below Trailer and Related. */}
        <section className="grid gap-7 border-t border-[#e5e5ea] pt-8 lg:grid-cols-[190px_minmax(0,1fr)_240px] lg:gap-8">
          <div className="mx-auto w-[170px] shrink-0 overflow-hidden rounded-lg border border-[#e5e5ea] bg-white shadow-sm sm:w-[190px] lg:mx-0">
            <img
              src={item.poster_path}
              alt={`${item.title} poster`}
              loading="lazy"
              className="aspect-[2/3] w-full object-cover"
            />
            <button
              type="button"
              onClick={play}
              className="flex w-full items-center justify-center gap-2 bg-[#062b49] px-3 py-3 text-white transition hover:bg-[#0a3d65]"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-white/10 text-[9px] font-black">
                ART
              </span>
              <span className="flex-1 text-left">
                <span className="block text-[10px] font-medium text-white/65">Now Streaming</span>
                <span className="block text-xs font-semibold">Watch Now</span>
              </span>
              <Play className="h-3.5 w-3.5 fill-current" />
            </button>
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <h2 className="text-2xl font-bold leading-tight tracking-tight text-[#171719]">
                {item.title}
              </h2>
              {year && <span className="text-lg text-[#66666b]">({year})</span>}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-[#55555b]">
              {item.certification && (
                <span className="rounded border border-[#b9b9bf] px-1.5 py-0.5 font-semibold">
                  {item.certification}
                </span>
              )}
              {releaseDate && <span>{releaseDate}</span>}
              {item.genres.filter((genre) => genre !== "Anime").length > 0 && (
                <span>{item.genres.filter((genre) => genre !== "Anime").join(", ")}</span>
              )}
              {runtime && <span>{runtime}</span>}
            </div>

            {item.vote_average > 0 && (
              <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#eff7f2] px-3 py-1.5 text-xs font-semibold text-[#16613e]">
                <Star className="h-3.5 w-3.5 fill-current" />
                TMDB score {item.vote_average.toFixed(1)} / 10
                {item.vote_count ? (
                  <span className="font-normal text-[#668171]">
                    · {item.vote_count.toLocaleString()} votes
                  </span>
                ) : null}
              </div>
            )}

            {item.tagline && (
              <p className="mt-5 text-sm italic text-[#66666b]">“{item.tagline}”</p>
            )}

            <div className="mt-4">
              <h3 className="text-sm font-bold text-[#202024]">Overview</h3>
              <p className="mt-1.5 text-sm leading-6 text-[#44444a]">
                {item.overview || "No synopsis is available on TMDB."}
              </p>
            </div>

            {(item.crew?.length || 0) > 0 && (
              <div className="mt-5 flex flex-wrap gap-x-8 gap-y-3 border-t border-[#e5e5ea] pt-4">
                {item.crew
                  .filter((person) =>
                    ["Director", "Creator", "Writer", "Screenplay", "Story"].includes(person.job),
                  )
                  .slice(0, 8)
                  .map((person, index) => (
                    <div key={`${person.id}-${person.job}-${index}`}>
                      <p className="text-xs font-semibold text-[#252529]">{person.name}</p>
                      <p className="mt-1 text-[11px] text-[#77777d]">{person.job}</p>
                    </div>
                  ))}
              </div>
            )}
          </div>

          <aside className="space-y-4 border-t border-[#e5e5ea] pt-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-1">
            <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-[#252529]">
              <Clapperboard className="h-4 w-4 text-[#007aff]" />
              TMDB Information
            </div>
            {item.status && (
              <div>
                <p className="text-xs text-[#77777d]">Status</p>
                <p className="mt-0.5 text-sm text-[#252529]">{item.status}</p>
              </div>
            )}
            {item.original_language && (
              <div>
                <p className="text-xs text-[#77777d]">Original Language</p>
                <p className="mt-0.5 text-sm uppercase text-[#252529]">{item.original_language}</p>
              </div>
            )}
            {budget && (
              <div>
                <p className="text-xs text-[#77777d]">Budget</p>
                <p className="mt-0.5 text-sm text-[#252529]">{budget}</p>
              </div>
            )}
            {revenue && (
              <div>
                <p className="text-xs text-[#77777d]">Revenue</p>
                <p className="mt-0.5 text-sm text-[#252529]">{revenue}</p>
              </div>
            )}
            {item.production_companies && item.production_companies.length > 0 && (
              <div>
                <p className="text-xs text-[#77777d]">Production Companies</p>
                <p className="mt-0.5 text-sm leading-5 text-[#252529]">
                  {item.production_companies.join(" · ")}
                </p>
              </div>
            )}
            {item.production_countries && item.production_countries.length > 0 && (
              <div>
                <p className="text-xs text-[#77777d]">Countries</p>
                <p className="mt-0.5 text-sm leading-5 text-[#252529]">
                  {item.production_countries.join(" · ")}
                </p>
              </div>
            )}
            {item.homepage && (
              <a
                href={item.homepage}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 pt-1 text-xs font-semibold text-[#007aff] hover:text-[#0066cc]"
              >
                <Globe2 className="h-3.5 w-3.5" />
                Official Website
              </a>
            )}
          </aside>
        </section>

        {item.cast && item.cast.length > 0 && (
          <section className="border-t border-[#e5e5ea] pt-7">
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
          </section>
        )}


      </div>
    </div>
  );
};
