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
    { label: "TMDB rating", value: item.vote_average > 0 ? `${item.vote_average.toFixed(1)} / 10` : undefined },
    { label: "TMDB votes", value: item.vote_count ? item.vote_count.toLocaleString() : undefined },
  ].filter((entry) => Boolean(entry.value));

  return (
    <div className="w-full bg-white text-[#1d1d1f]">
      {/* Cinematic title hero: only this area uses a dark image overlay. */}
      <section className="relative isolate flex h-[min(66vw,760px)] min-h-[430px] max-h-[760px] w-full items-end overflow-hidden bg-[#111820] sm:min-h-[520px]">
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

        <div className="mx-auto flex w-full max-w-[1600px] items-end justify-between gap-10 px-5 pb-10 pt-28 sm:px-10 sm:pb-14 lg:px-16">
          <div className="max-w-[680px]">
            <div className="mb-4 flex flex-wrap items-center gap-2 text-xs font-semibold text-white/85">
              <span className="rounded-full border border-white/30 bg-black/30 px-3 py-1 uppercase tracking-wider backdrop-blur">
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
                className="mb-4 max-h-[118px] max-w-[min(78vw,420px)] object-contain object-left drop-shadow-2xl sm:max-h-[145px]"
                loading="eager"
              />
            ) : (
              <h1 className="mb-4 max-w-3xl text-4xl font-black leading-[0.98] tracking-[-0.045em] text-white drop-shadow-2xl sm:text-5xl lg:text-6xl">
                {item.title}
              </h1>
            )}

            <div className="mb-3 flex flex-wrap items-center gap-2 text-sm text-white/90">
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
              <p className="mb-2 text-sm font-medium italic text-white/90 sm:text-base">
                “{item.tagline}”
              </p>
            )}
            <p className="max-w-[620px] text-sm leading-6 text-white/90 sm:text-base sm:leading-7">
              {item.overview}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={play}
                className="inline-flex min-h-11 items-center gap-2.5 rounded-full bg-white px-6 py-2.5 text-sm font-bold text-black shadow-lg transition hover:scale-[1.02] hover:bg-zinc-100"
              >
                <Play className="h-4 w-4 fill-current" />
                {isSeries ? "Watch episode" : "Watch now"}
              </button>
              {videos[0] && (
                <button
                  type="button"
                  onClick={() => watchTrailer(videos[0])}
                  className="inline-flex min-h-11 items-center gap-2.5 rounded-full border border-white/45 bg-black/20 px-5 py-2.5 text-sm font-semibold text-white backdrop-blur transition hover:bg-black/40"
                >
                  <Clapperboard className="h-4 w-4" />
                  Watch trailer
                </button>
              )}
              <button
                type="button"
                onClick={() => onToggleWatchlist(item.id, item)}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/40 bg-black/20 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-black/40"
              >
                {isWatchlisted ? <Check className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
                {isWatchlisted ? "In Watchlist" : "Add to Watchlist"}
              </button>
            </div>
          </div>

          {(directors.length > 0 || writers.length > 0 || (item.cast?.length || 0) > 0) && (
            <div className="hidden max-w-[300px] shrink-0 pb-2 text-right text-xs leading-6 text-white/90 xl:block">
              {item.cast && item.cast.length > 0 && (
                <p><span className="text-white/65">Starring </span>{item.cast.slice(0, 3).map((person) => person.name).join(", ")}</p>
              )}
              {directors.length > 0 && (
                <p><span className="text-white/65">Director </span>{directors.slice(0, 2).join(", ")}</p>
              )}
              {writers.length > 0 && (
                <p><span className="text-white/65">Written by </span>{writers.slice(0, 2).join(", ")}</p>
              )}
            </div>
          )}
        </div>
      </section>

      <div className="mx-auto max-w-[1600px] space-y-12 px-5 pb-20 pt-8 sm:px-10 lg:px-16">
        {/* Trailer cards */}
        <section ref={trailerRef} className="scroll-mt-24">
          <div className="mb-4 flex items-center justify-between gap-4">
            <h2 className="text-xl font-bold tracking-tight text-[#1d1d1f] sm:text-2xl">Trailers</h2>
            {videos.length > 0 && (
              <span className="text-xs text-[#6e6e73]">{videos.length} TMDB videos</span>
            )}
          </div>
          {activeTrailer && (
            <div className="mb-5 aspect-video overflow-hidden rounded-xl bg-black">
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
            <div className="flex gap-3 overflow-x-auto pb-3 scrollbar-none">
              {videos.slice(0, 8).map((video) => (
                <button
                  key={video.id}
                  type="button"
                  onClick={() => setActiveTrailer(video)}
                  className={
                    "group w-[190px] shrink-0 overflow-hidden rounded-lg border bg-white text-left shadow-sm transition sm:w-[240px] " +
                    (activeTrailer?.id === video.id
                      ? "border-sky-500"
                      : "border-[#e5e5ea] hover:border-[#b9c4d0]")
                  }
                >
                  <div className="relative aspect-video bg-[#e9edf1]">
                    <img
                      src={getYoutubeThumbnail(video)}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
                    />
                    <span className="absolute inset-0 flex items-center justify-center bg-black/10">
                      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-black shadow-lg">
                        <Play className="ml-0.5 h-4 w-4 fill-current" />
                      </span>
                    </span>
                  </div>
                  <div className="p-3">
                    <p className="line-clamp-1 text-sm font-semibold text-[#1d1d1f]">{video.name}</p>
                    <p className="mt-1 text-xs text-[#6e6e73]">
                      {video.official ? "Official · " : ""}{video.type}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <p className="rounded-lg bg-[#f5f5f7] px-4 py-5 text-sm text-[#6e6e73]">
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

        {/* A real ART TV watch action instead of an Apple TV sign-up prompt */}
        <section>
          <h2 className="mb-4 text-xl font-bold tracking-tight text-[#1d1d1f] sm:text-2xl">How to Watch</h2>
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#e5e5ea] bg-[#f5f5f7] p-4 sm:p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-black text-sm font-black text-white">
                ART<span className="text-sky-400">TV</span>
              </div>
              <div>
                <p className="text-sm font-semibold text-[#1d1d1f]">Watch on ART TV</p>
                <p className="mt-1 text-xs text-[#6e6e73]">Open this title in the built-in player</p>
              </div>
            </div>
            <button
              type="button"
              onClick={play}
              className="inline-flex items-center gap-2 rounded-full bg-[#007aff] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0066cc]"
            >
              <Play className="h-4 w-4 fill-current" />
              {isSeries ? "Play episode" : "Play movie"}
            </button>
          </div>
        </section>

        {/* Cast & crew, horizontal portrait strip */}
        {(item.cast?.length || item.crew?.length) ? (
          <section>
            <div className="mb-4 flex items-end justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8a8a91]">People</p>
                <h2 className="mt-1 text-xl font-bold tracking-tight text-[#1d1d1f] sm:text-2xl">Cast & Crew</h2>
              </div>
            </div>
            {item.cast && item.cast.length > 0 && (
              <div className="flex gap-5 overflow-x-auto pb-4 scrollbar-none">
                {item.cast.slice(0, 18).map((person) => (
                  <div key={person.id} className="w-[88px] shrink-0 text-center sm:w-[100px]">
                    {person.profile_path ? (
                      <img
                        src={person.profile_path}
                        alt={person.name}
                        loading="lazy"
                        className="mx-auto h-[76px] w-[76px] rounded-full border border-[#e5e5ea] object-cover object-top shadow-sm sm:h-[88px] sm:w-[88px]"
                      />
                    ) : (
                      <div className="mx-auto flex h-[76px] w-[76px] items-center justify-center rounded-full bg-[#f0f1f3] text-2xl font-semibold text-[#8a8a91] sm:h-[88px] sm:w-[88px]">
                        {person.name.charAt(0)}
                      </div>
                    )}
                    <p className="mt-2 line-clamp-2 text-xs font-semibold text-[#252529]">{person.name}</p>
                    {person.character && <p className="mt-1 line-clamp-2 text-[10px] text-[#77777d]">{person.character}</p>}
                  </div>
                ))}
              </div>
            )}
            {item.crew && item.crew.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-x-8 gap-y-3 border-t border-[#e5e5ea] pt-4">
                {item.crew.slice(0, 10).map((person, index) => (
                  <div key={`${person.id}-${person.job}-${index}`}>
                    <p className="text-xs font-semibold text-[#252529]">{person.name}</p>
                    <p className="mt-1 text-[11px] text-[#77777d]">{person.job}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : null}

        {/* Full TMDB data, on a white Apple TV-like information surface */}
        <section className="border-t border-[#e5e5ea] pt-8">
          <div className="mb-5">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#8a8a91]">The Movie Database</p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-[#1d1d1f] sm:text-2xl">Movie information</h2>
            <p className="mt-1 text-sm text-[#6e6e73]">Film haqidagi ma’lumotlar TMDB bazasidan olinadi.</p>
          </div>
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[#e5e5ea] bg-[#e5e5ea] sm:grid-cols-3 lg:grid-cols-4">
            {metadata.map((entry) => (
              <div key={entry.label} className="min-h-[82px] bg-[#fafafa] p-4">
                <p className="text-xs font-medium text-[#8a8a91]">{entry.label}</p>
                <p className="mt-2 break-words text-sm font-semibold text-[#252529]">{entry.value}</p>
              </div>
            ))}
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-[#e5e5ea] bg-white p-5">
              <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-[#252529]">
                <Globe2 className="h-4 w-4 text-[#007aff]" /> Production & languages
              </div>
              <div className="space-y-3 text-sm">
                {item.production_companies && item.production_companies.length > 0 && (
                  <div><p className="text-xs text-[#8a8a91]">Production companies</p><p className="mt-1 text-[#424245]">{item.production_companies.join(" · ")}</p></div>
                )}
                {item.production_countries && item.production_countries.length > 0 && (
                  <div><p className="text-xs text-[#8a8a91]">Countries</p><p className="mt-1 text-[#424245]">{item.production_countries.join(" · ")}</p></div>
                )}
                {item.spoken_languages && item.spoken_languages.length > 0 && (
                  <div><p className="text-xs text-[#8a8a91]">Spoken languages</p><p className="mt-1 text-[#424245]">{item.spoken_languages.join(" · ")}</p></div>
                )}
                {item.networks && item.networks.length > 0 && (
                  <div><p className="text-xs text-[#8a8a91]">Networks</p><p className="mt-1 text-[#424245]">{item.networks.join(" · ")}</p></div>
                )}
                {!item.production_companies?.length && !item.production_countries?.length && !item.spoken_languages?.length && !item.networks?.length && (
                  <p className="text-sm text-[#77777d]">No production details are listed on TMDB yet.</p>
                )}
              </div>
            </div>

            {item.keywords && item.keywords.length > 0 && (
              <div className="rounded-xl border border-[#e5e5ea] bg-white p-5">
                <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-[#252529]">
                  <Tag className="h-4 w-4 text-[#007aff]" /> Keywords
                </div>
                <div className="flex flex-wrap gap-2">
                  {item.keywords.slice(0, 24).map((keyword) => (
                    <span key={keyword} className="rounded-md border border-[#e5e5ea] bg-[#f5f5f7] px-3 py-1.5 text-xs text-[#59595f]">
                      {keyword}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#e5e5ea] pt-5 text-xs text-[#8a8a91]">
            <span>TMDB ID: {item.id}</span>
            <a
              href={`https://www.themoviedb.org/${isSeries ? "tv" : "movie"}/${item.id}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-[#007aff] transition hover:text-[#0066cc]"
            >
              View on TMDB <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </section>
      </div>
    </div>
  );
};
