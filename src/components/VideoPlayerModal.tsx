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

interface VideoJsError {
  code?: number;
  message?: string;
}

interface VideoJsPlayer {
  ready(callback: () => void): void;
  on(event: string, callback: () => void): void;
  src(source: { src: string; type: string }): void;
  load(): void;
  error(): VideoJsError | null;
  dispose(): void;
  isDisposed(): boolean;
}

type VideoJsFactory = (
  element: Element,
  options: Record<string, unknown>,
) => VideoJsPlayer;

declare global {
  interface Window {
    videojs?: VideoJsFactory;
  }
}

const VIDEOJS_VERSION = "8.24.1";
let videoJsLoadPromise: Promise<VideoJsFactory> | null = null;

function loadVideoJs(): Promise<VideoJsFactory> {
  if (window.videojs) return Promise.resolve(window.videojs);

  if (!videoJsLoadPromise) {
    videoJsLoadPromise = new Promise<VideoJsFactory>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = `https://vjs.zencdn.net/${VIDEOJS_VERSION}/video.min.js`;
      script.async = true;
      script.dataset.videojs = VIDEOJS_VERSION;
      script.onload = () => {
        if (window.videojs) {
          resolve(window.videojs);
        } else {
          reject(new Error("Video.js loaded, but its player API was not found."));
        }
      };
      script.onerror = () => {
        script.remove();
        reject(new Error("Could not load the Video.js library from its CDN."));
      };
      document.head.appendChild(script);
    }).catch((error: unknown) => {
      videoJsLoadPromise = null;
      throw error;
    });
  }

  return videoJsLoadPromise;
}

const PCLOUD_FALLBACKS: Record<string, string> = {
  "movie:693134":
    "https://filedn.eu/lGxlm8dyiEOBTlplyDHTnef/Dune_%20Part%20Two.mp4",
};

function getPCloudDirectUrl(item: MediaItem): string | null {
  const mediaType = item.media_type ?? (item.type === "tv" ? "tv" : "movie");
  const sourceKey = `${mediaType}:${item.id}`;
  return item.video_url?.trim() || PCLOUD_FALLBACKS[sourceKey] || null;
}

function getPosterUrl(path?: string): string | undefined {
  if (!path) return undefined;
  if (/^https?:\/\//i.test(path)) return path;
  return `https://image.tmdb.org/t/p/w1280${path.startsWith("/") ? path : `/${path}`}`;
}

function getPlaybackError(error: VideoJsError | null): string {
  switch (error?.code) {
    case 1:
      return "Playback was stopped.";
    case 2:
      return "The video could not be downloaded from pCloud. Check the Direct Link or network connection.";
    case 3:
      return "The browser could not decode this video. The file may use an unsupported audio or video codec.";
    case 4:
      return "The pCloud link or video format is not supported by this browser.";
    default:
      return error?.message || "Video.js could not play this source. Try again.";
  }
}

export const VideoPlayerModal: FC<VideoPlayerModalProps> = ({
  item,
  season,
  episode,
  onClose,
  onNavigateEpisode,
}) => {
  const playerHostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<VideoJsPlayer | null>(null);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [playerReady, setPlayerReady] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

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
    let cancelled = false;
    setPlayerError(null);
    setPlayerReady(false);

    const mountPlayer = async () => {
      if (!videoUrl || !playerHostRef.current) return;

      const videojs = await loadVideoJs();
      if (cancelled || !playerHostRef.current) return;

      const videoElement = document.createElement("video-js");
      videoElement.classList.add("vjs-big-play-centered", "shuhart-video-js");
      videoElement.setAttribute("playsinline", "true");
      playerHostRef.current.replaceChildren(videoElement);

      for (const [index, subtitle] of (item.subtitles ?? []).entries()) {
        const track = document.createElement("track");
        track.kind = "subtitles";
        track.label = subtitle.label;
        track.srclang = subtitle.language;
        track.src = subtitle.url;
        if (index === 0) track.default = true;
        videoElement.appendChild(track);
      }

      const player = videojs(videoElement, {
        controls: true,
        autoplay: false,
        preload: "metadata",
        fluid: true,
        responsive: true,
        aspectRatio: "16:9",
        poster,
        playbackRates: [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2],
        controlBar: {
          volumePanel: { inline: false },
          playbackRateMenuButton: true,
          pictureInPictureToggle: true,
          currentTimeDisplay: true,
          timeDivider: true,
          durationDisplay: true,
          remainingTimeDisplay: true,
          progressControl: true,
          fullscreenToggle: true,
        },
        sources: [{ src: videoUrl, type: "video/mp4" }],
      });

      playerRef.current = player;

      player.ready(() => {
        if (!cancelled) setPlayerReady(true);
      });

      player.on("loadeddata", () => {
        if (!cancelled) {
          setPlayerReady(true);
          setPlayerError(null);
        }
      });

      player.on("canplay", () => {
        if (!cancelled) setPlayerReady(true);
      });

      player.on("error", () => {
        if (cancelled) return;
        setPlayerReady(false);
        setPlayerError(getPlaybackError(player.error()));
      });
    };

    mountPlayer().catch((error: unknown) => {
      if (!cancelled) {
        setPlayerError(
          error instanceof Error ? error.message : "Video.js failed to initialise.",
        );
      }
    });

    return () => {
      cancelled = true;
      const player = playerRef.current;
      if (player && !player.isDisposed()) player.dispose();
      playerRef.current = null;
      playerHostRef.current?.replaceChildren();
    };
  }, [videoUrl, item.id, item.subtitles, poster, retryCount]);

  const handleRetry = () => {
    setPlayerError(null);
    setPlayerReady(false);
    setRetryCount((count) => count + 1);
  };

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
              onClick={() =>
                onNavigateEpisode(currentSeason, previousEpisode.episode_number)
              }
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
              onClick={() =>
                onNavigateEpisode(currentSeason, nextEpisode.episode_number)
              }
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
              Add the pCloud Public Folder Direct Link to{" "}
              <code>src/data/library.ts</code> in this title&apos;s{" "}
              <code>video_url</code> field.
            </p>
          </div>
        ) : (
          <div className="relative flex h-full w-full max-w-[1800px] items-center justify-center overflow-hidden bg-black">
            <div
              ref={playerHostRef}
              className="h-full w-full"
              aria-label={`${item.title} video player`}
            />
            {!playerReady && !playerError && (
              <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/35 text-sm text-zinc-300">
                Loading Video.js player…
              </div>
            )}
            {playerError && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/90 px-6 text-center">
                <div className="max-w-lg">
                  <p className="mb-2 text-lg font-semibold">Playback error</p>
                  <p className="text-sm leading-6 text-zinc-400">{playerError}</p>
                  <button
                    type="button"
                    onClick={handleRetry}
                    className="mt-5 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-500"
                  >
                    Retry
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
