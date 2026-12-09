import { useEffect, useMemo, useRef, useState, type FC } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type { MediaItem } from "../types/media.ts";

interface VideoPlayerModalProps {
  item: MediaItem;
  season?: number;
  episode?: number;
  onClose: () => void;
  onNavigateEpisode?: (season: number, episode: number) => void;
}

const LEGACY_PCLOUD_FALLBACKS: Record<string, string> = {
  "movie:693134": "https://filedn.eu/lGxlm8dyiEOBTlplyDHTnef/Dune_%20Part%20Two.mp4",
};

function getPCloudDirectUrl(item: MediaItem): string | null {
  const mediaType = item.media_type ?? (item.type === "tv" ? "tv" : "movie");
  const key = `${mediaType}:${item.id}`;
  return item.video_url?.trim() || LEGACY_PCLOUD_FALLBACKS[key] || null;
}

function getPosterUrl(path?: string): string | undefined {
  if (!path) return undefined;
  if (/^https?:\/\//i.test(path)) return path;
  return `https://image.tmdb.org/t/p/w1280${path.startsWith("/") ? path : `/${path}`}`;
}

function getPlaybackError(video: HTMLVideoElement): string {
  switch (video.error?.code) {
    case MediaError.MEDIA_ERR_ABORTED:
      return "Video playback was stopped.";
    case MediaError.MEDIA_ERR_NETWORK:
      return "The video could not be downloaded from pCloud. Check the Direct Link and try again.";
    case MediaError.MEDIA_ERR_DECODE:
      return "The browser could not decode this video file. Try another browser or a compatible MP4 encode.";
    case MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED:
      return "This pCloud link or video format is not supported by the browser.";
    default:
      return "The video could not be played. Check the pCloud Direct Link.";
  }
}

export const VideoPlayerModal: FC<VideoPlayerModalProps> = ({
  item,
  season,
  episode,
  onClose,
  onNavigateEpisode,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [playerReady, setPlayerReady] = useState(false);

  const isSeries =
    item.media_type === "tv" ||
    item.type === "tv" ||
    Boolean(item.seasons?.length) ||
    Boolean(item.seasons_count);
  const currentSeason = isSeries ? (season ?? 1) : undefined;
  const currentEpisode = isSeries ? (episode ?? 1) : undefined;

  const videoUrl = useMemo(() => getPCloudDirectUrl(item), [item]);
  const poster = getPosterUrl(item.backdrop_path || item.poster_path);
  const seasonEpisodes = isSeries
    ? item.seasons?.find((entry) => entry.season_number === currentSeason)?.episodes ?? []
    : [];
  const currentEpisodeIndex = seasonEpisodes.findIndex(
    (entry) => entry.episode_number === currentEpisode,
  );
  const previousEpisode =
    currentEpisodeIndex > 0 ? seasonEpisodes[currentEpisodeIndex - 1] : undefined;
  const nextEpisode =
    currentEpisodeIndex >= 0 && currentEpisodeIndex < seasonEpisodes.length - 1
      ? seasonEpisodes[currentEpisodeIndex + 1]
      : undefined;

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.fullscreenElement) onClose();
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [onClose]);

  useEffect(() => {
    setPlayerError(null);
    setPlayerReady(false);
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    video.load();
  }, [videoUrl, item.id]);

  return (
    <div className="fixed inset-0 z-[100] flex h-[100dvh] flex-col overflow-hidden bg-black text-white">
      <header className="relative z-10 flex h-16 shrink-0 items-center justify-between border-b border-white/10 bg-[#08090e] px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white transition hover:bg-white/10"
            aria-label="Close player"
            title="Close player (Esc)"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold sm:text-base">{item.title}</h2>
            {isSeries && (
              <p className="text-xs text-sky-300">
                Season {currentSeason} · Episode {currentEpisode}
              </p>
            )}
          </div>
        </div>
        <div className="ml-3 flex shrink-0 items-center gap-2">
          {onNavigateEpisode && previousEpisode && currentSeason !== undefined && (
            <button
              type="button"
              onClick={() => onNavigateEpisode(currentSeason, previousEpisode.episode_number)}
              className="flex h-9 items-center gap-1 rounded-lg border border-white/10 px-2.5 text-xs text-zinc-300 transition hover:bg-white/10"
              title="Previous episode"
            >
              <ChevronLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Previous</span>
            </button>
          )}
          {onNavigateEpisode && nextEpisode && currentSeason !== undefined && (
            <button
              type="button"
              onClick={() => onNavigateEpisode(currentSeason, nextEpisode.episode_number)}
              className="flex h-9 items-center gap-1 rounded-lg border border-white/10 px-2.5 text-xs text-zinc-300 transition hover:bg-white/10"
              title="Next episode"
            >
              <span className="hidden sm:inline">Next</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      <main className="relative flex min-h-0 flex-1 items-center justify-center bg-black p-0 sm:p-4">
        {!videoUrl ? (
          <div className="mx-auto max-w-lg px-6 text-center">
            <p className="mb-2 text-lg font-semibold">pCloud source not added</p>
            <p className="text-sm leading-6 text-zinc-400">
              Add the pCloud Public Folder Direct Link to <code>src/data/library.ts</code>
              in this title&apos;s <code>video_url</code> field.
            </p>
          </div>
        ) : (
          <div className="relative flex h-full w-full max-w-[1800px] items-center justify-center overflow-hidden bg-black">
            {!playerReady && !playerError && (
              <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center text-sm text-zinc-400">
                Loading video…
              </div>
            )}
            {playerError ? (
              <div className="mx-auto max-w-lg px-6 text-center">
                <p className="mb-2 text-lg font-semibold">Playback error</p>
                <p className="text-sm leading-6 text-zinc-400">{playerError}</p>
                <button
                  type="button"
                  onClick={() => {
                    setPlayerError(null);
                    setPlayerReady(false);
                    videoRef.current?.load();
                  }}
                  className="mt-5 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-500"
                >
                  Retry
                </button>
              </div>
            ) : (
              <video
                key={videoUrl}
                ref={videoRef}
                className="h-full w-full object-contain"
                controls
                playsInline
                preload="metadata"
                poster={poster}
                onCanPlay={() => {
                  setPlayerReady(true);
                  setPlayerError(null);
                }}
                onError={(event) => {
                  setPlayerReady(false);
                  setPlayerError(getPlaybackError(event.currentTarget));
                }}
              >
                <source src={videoUrl} type="video/mp4" />
                {(item.subtitles ?? []).map((subtitle) => (
                  <track
                    key={subtitle.url}
                    kind="subtitles"
                    src={subtitle.url}
                    srcLang={subtitle.language}
                    label={subtitle.label}
                  />
                ))}
                Your browser does not support HTML5 video.
              </video>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
