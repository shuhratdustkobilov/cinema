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

interface PlyrError {
  code?: number;
  message?: string;
}

interface PlyrInstance {
  on(event: string, callback: (event: Event) => void): void;
  destroy(): void;
}

type PlyrConstructor = new (
  target: HTMLMediaElement,
  options?: Record<string, unknown>,
) => PlyrInstance;

declare global {
  interface Window {
    Plyr?: PlyrConstructor;
  }
}

const PLYR_VERSION = "3.8.5";
const PLYR_SCRIPT = "https://cdn.plyr.io/" + PLYR_VERSION + "/plyr.js";

let plyrLoadPromise: Promise<PlyrConstructor> | null = null;

function loadPlyr(): Promise<PlyrConstructor> {
  if (window.Plyr) return Promise.resolve(window.Plyr);

  if (!plyrLoadPromise) {
    plyrLoadPromise = new Promise<PlyrConstructor>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = PLYR_SCRIPT;
      script.async = true;
      script.dataset.shuhartPlyr = "true";
      script.onload = () => {
        if (window.Plyr) resolve(window.Plyr);
        else reject(new Error("Plyr yuklandi, lekin uning API topilmadi."));
      };
      script.onerror = () => {
        script.remove();
        reject(new Error("Plyr CDN yuklanmadi. Internet ulanishini tekshiring."));
      };
      document.head.appendChild(script);
    }).catch((error: unknown) => {
      plyrLoadPromise = null;
      throw error;
    });
  }

  return plyrLoadPromise;
}

const PCLOUD_FALLBACKS: Record<string, string> = {
  "movie:693134":
    "https://filedn.eu/lGxlm8dyiEOBTlplyDHTnef/Dune_%20Part%20Two.mp4",
};

function getPCloudDirectUrl(item: MediaItem): string | null {
  const mediaType = item.media_type ?? (item.type === "tv" ? "tv" : "movie");
  const sourceKey = mediaType + ":" + item.id;
  return item.video_url?.trim() || PCLOUD_FALLBACKS[sourceKey] || null;
}

function getPCloudProxyUrl(directUrl: string): string {
  const proxy = new URL("/pcloud", window.location.origin);
  proxy.searchParams.set("url", directUrl);
  return proxy.toString();
}

function getPosterUrl(path?: string): string | undefined {
  if (!path) return undefined;
  if (/^https?:\/\//i.test(path)) return path;
  return "https://image.tmdb.org/t/p/w1280" + (path.startsWith("/") ? path : "/" + path);
}

function getMediaErrorMessage(error: PlyrError | null): string {
  switch (error?.code) {
    case 1:
      return "Video ijrosi to‘xtatildi.";
    case 2:
      return "pCloud manbasidan videoni olishda tarmoq xatosi yuz berdi.";
    case 3:
      return "Brauzer video yoki audio kodekni dekodlay olmadi. Plyr kodekni o‘zgartirmaydi.";
    case 4:
      return "Video formati yoki pCloud havolasi brauzer tomonidan qo‘llab-quvvatlanmaydi.";
    default:
      return error?.message || "Plyr videoni ijro eta olmadi.";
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

  const videoUrl = useMemo(
    () => getPCloudDirectUrl(item),
    [item.id, item.type, item.media_type, item.video_url],
  );
  const playerUrl = useMemo(
    () => (videoUrl ? getPCloudProxyUrl(videoUrl) : null),
    [videoUrl],
  );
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
    let video: HTMLVideoElement | null = null;
    let player: PlyrInstance | null = null;

    setPlayerError(null);
    setPlayerReady(false);

    const mountPlayer = async () => {
      if (!playerUrl || !playerHostRef.current) return;

      const Plyr = await loadPlyr();
      if (cancelled || !playerHostRef.current) return;

      video = document.createElement("video");
      video.className = "plyr__video-embed";
      video.controls = true;
      video.playsInline = true;
      video.preload = "metadata";
      video.setAttribute("aria-label", item.title + " video");
      if (poster) video.dataset.poster = poster;

      const source = document.createElement("source");
      source.src = playerUrl;
      source.type = "video/mp4";
      video.appendChild(source);

      for (const [index, subtitle] of (item.subtitles ?? []).entries()) {
        const track = document.createElement("track");
        track.kind = "captions";
        track.label = subtitle.label;
        track.srclang = subtitle.language;
        track.src = subtitle.url;
        if (index === 0) track.default = true;
        video.appendChild(track);
      }

      const markReady = () => {
        if (!cancelled) {
          setPlayerReady(true);
          setPlayerError(null);
        }
      };
      const markError = () => {
        if (!cancelled && video) {
          setPlayerReady(false);
          setPlayerError(getMediaErrorMessage(video.error));
        }
      };

      video.addEventListener("loadedmetadata", markReady);
      video.addEventListener("canplay", markReady);
      video.addEventListener("playing", markReady);
      video.addEventListener("error", markError);

      playerHostRef.current.replaceChildren(video);

      player = new Plyr(video, {
        ratio: "16:9",
        title: item.title,
        iconUrl: "https://cdn.plyr.io/" + PLYR_VERSION + "/plyr.svg",
        controls: [
          "play-large",
          "play",
          "progress",
          "current-time",
          "duration",
          "mute",
          "volume",
          "captions",
          "settings",
          "pip",
          "airplay",
          "fullscreen",
        ],
        settings: ["captions", "speed", "loop"],
        speed: {
          selected: 1,
          options: [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2],
        },
        captions: {
          active: false,
          language: "auto",
          update: true,
        },
        tooltips: { controls: true, seek: true },
        keyboard: { focused: true, global: false },
        seekTime: 10,
        clickToPlay: true,
        hideControls: true,
        resetOnEnd: false,
        disableContextMenu: true,
        storage: { enabled: false },
        fullscreen: { enabled: true, fallback: true, iosNative: true },
        i18n: {
          play: "Play",
          pause: "Pause",
          settings: "Settings",
          captions: "Subtitles",
          speed: "Playback speed",
          loop: "Loop",
          quality: "Quality",
          disabled: "Off",
        },
      });

      player.on("ready", markReady);
      player.on("error", markError);
    };

    mountPlayer().catch((error: unknown) => {
      if (!cancelled) {
        setPlayerError(
          error instanceof Error ? error.message : "Plyr player ishga tushmadi.",
        );
      }
    });

    return () => {
      cancelled = true;
      if (video) {
        video.pause();
        video.removeAttribute("src");
        video.querySelectorAll("source, track").forEach((node) => node.remove());
        video.load();
      }
      player?.destroy();
      playerHostRef.current?.replaceChildren();
    };
  }, [playerUrl, item.id, item.title, item.subtitles, poster, retryCount]);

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
            <p className="mb-2 text-lg font-semibold">pCloud manbasi qo‘shilmagan</p>
            <p className="text-sm leading-6 text-zinc-400">
              Filmning pCloud Direct Link manzilini{" "}
              <code>src/data/library.ts</code> faylidagi{" "}
              <code>video_url</code> maydoniga kiriting.
            </p>
          </div>
        ) : (
          <div className="relative flex h-full w-full max-w-[1800px] items-center justify-center overflow-hidden bg-black">
            <div
              ref={playerHostRef}
              className="shuhart-plyr-host h-full w-full"
              aria-label={item.title + " Plyr video player"}
            />
            {!playerReady && !playerError && (
              <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/25 text-sm text-zinc-300">
                Plyr yuklanmoqda…
              </div>
            )}
            {playerError && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/90 px-6 text-center">
                <div className="max-w-lg">
                  <p className="mb-2 text-lg font-semibold">Plyr playback error</p>
                  <p className="text-sm leading-6 text-zinc-300">{playerError}</p>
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
