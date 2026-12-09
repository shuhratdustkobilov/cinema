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

interface VideoElementError {
  code?: number;
  message?: string;
}

const VIDEOJS_CDN_VERSION = "10.8.0";
const VIDEOJS_CDN_SCRIPT =
  `https://cdn.jsdelivr.net/npm/@videojs/cdn@${VIDEOJS_CDN_VERSION}/video.js`;

let videoJs10LoadPromise: Promise<void> | null = null;

function loadVideoJs10(): Promise<void> {
  if (
    customElements.get("video-player") &&
    customElements.get("video-skin")
  ) {
    return Promise.resolve();
  }

  if (!videoJs10LoadPromise) {
    videoJs10LoadPromise = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.type = "module";
      script.src = VIDEOJS_CDN_SCRIPT;
      script.dataset.videojs10 = VIDEOJS_CDN_VERSION;

      script.onload = () => {
        Promise.all([
          customElements.whenDefined("video-player"),
          customElements.whenDefined("video-skin"),
        ])
          .then(() => resolve())
          .catch(reject);
      };

      script.onerror = () => {
        script.remove();
        reject(
          new Error(
            "Video.js 10 CDN yuklanmadi. Internet yoki jsDelivr ulanishini tekshiring.",
          ),
        );
      };

      document.head.appendChild(script);
    }).catch((error: unknown) => {
      videoJs10LoadPromise = null;
      throw error;
    });
  }

  return videoJs10LoadPromise;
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

function getPCloudProxyUrl(directUrl: string): string {
  const proxy = new URL("/pcloud", window.location.origin);
  proxy.searchParams.set("url", directUrl);
  return proxy.toString();
}

function getPosterUrl(path?: string): string | undefined {
  if (!path) return undefined;
  if (/^https?:\/\//i.test(path)) return path;
  return `https://image.tmdb.org/t/p/w1280${path.startsWith("/") ? path : `/${path}`}`;
}

function getMediaErrorMessage(error: VideoElementError | null): string {
  switch (error?.code) {
    case 1:
      return "Video ijrosi to‘xtatildi.";
    case 2:
      return "pCloud manbasidan videoni yuklab bo‘lmadi. Internet yoki Direct Link’ni tekshiring.";
    case 3:
      return "Brauzer video yoki audio kodekni dekodlay olmadi.";
    case 4:
      return "Video formati yoki pCloud havolasi qo‘llab-quvvatlanmaydi.";
    default:
      return error?.message || "Video.js 10 manbani ijro eta olmadi.";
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
  const [playerNotice, setPlayerNotice] = useState<string | null>(null);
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
    let videoElement: HTMLVideoElement | null = null;
    let triedDirectFallback = false;

    setPlayerError(null);
    setPlayerReady(false);
    setPlayerNotice(null);

    const mountPlayer = async () => {
      if (!playerUrl || !playerHostRef.current) return;

      await loadVideoJs10();
      if (cancelled || !playerHostRef.current) return;

      const playerElement = document.createElement("video-player");
      const skinElement = document.createElement("video-skin");
      videoElement = document.createElement("video");

      playerElement.className = "shuhart-videojs-player";
      if (poster) playerElement.setAttribute("poster", poster);

      skinElement.className = "shuhart-videojs-skin";
      skinElement.style.display = "block";
      skinElement.style.width = "100%";
      skinElement.style.height = "100%";
      skinElement.style.aspectRatio = "16 / 9";
      skinElement.style.setProperty(
        "--media-controls-before-start",
        "visible",
      );

      videoElement.preload = "metadata";
      videoElement.playsInline = true;
      videoElement.setAttribute("aria-label", `${item.title} video`);
      videoElement.style.width = "100%";
      videoElement.style.height = "100%";
      videoElement.style.objectFit = "contain";

      for (const [index, subtitle] of (item.subtitles ?? []).entries()) {
        const track = document.createElement("track");
        track.kind = "subtitles";
        track.label = subtitle.label;
        track.srclang = subtitle.language;
        track.src = subtitle.url;
        if (index === 0) track.default = true;
        videoElement.appendChild(track);
      }

      const markReady = () => {
        if (cancelled) return;
        setPlayerReady(true);
        setPlayerError(null);
        setPlayerNotice(null);
      };

      const handleMediaError = () => {
        if (cancelled || !videoElement) return;

        if (!triedDirectFallback && videoUrl && playerUrl !== videoUrl) {
          triedDirectFallback = true;
          setPlayerReady(false);
          setPlayerNotice(
            "Proxy orqali ijro bo‘lmadi. pCloud Direct Link sinab ko‘rilmoqda…",
          );
          videoElement.src = videoUrl;
          videoElement.load();
          return;
        }

        setPlayerReady(false);
        setPlayerNotice(null);
        setPlayerError(getMediaErrorMessage(videoElement.error));
      };

      videoElement.addEventListener("loadedmetadata", markReady);
      videoElement.addEventListener("canplay", markReady);
      videoElement.addEventListener("playing", markReady);
      videoElement.addEventListener("error", handleMediaError);

      videoElement.src = playerUrl;
      skinElement.appendChild(videoElement);
      playerElement.appendChild(skinElement);
      playerHostRef.current.replaceChildren(playerElement);
    };

    mountPlayer().catch((error: unknown) => {
      if (!cancelled) {
        setPlayerError(
          error instanceof Error
            ? error.message
            : "Video.js 10 player ishga tushmadi.",
        );
      }
    });

    return () => {
      cancelled = true;
      if (videoElement) {
        videoElement.pause();
        videoElement.removeAttribute("src");
        videoElement.load();
      }
      playerHostRef.current?.replaceChildren();
    };
  }, [playerUrl, videoUrl, item.id, item.subtitles, poster, retryCount]);

  const handleRetry = () => {
    setPlayerError(null);
    setPlayerReady(false);
    setPlayerNotice(null);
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
              className="shuhart-videojs-host h-full w-full"
              aria-label={`${item.title} Video.js 10 player`}
            />
            {!playerReady && !playerError && (
              <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/25 text-sm text-zinc-300">
                {playerNotice || "Video.js 10 yuklanmoqda…"}
              </div>
            )}
            {playerError && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/90 px-6 text-center">
                <div className="max-w-lg">
                  <p className="mb-2 text-lg font-semibold">Video.js 10 xatosi</p>
                  <p className="text-sm leading-6 text-zinc-300">{playerError}</p>
                  <button
                    type="button"
                    onClick={handleRetry}
                    className="mt-5 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-500"
                  >
                    Qayta urinish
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
