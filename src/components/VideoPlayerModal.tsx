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

interface MoviPlayerElement extends HTMLElement {
  src: string;
  volume: number;
  currentTime: number;
  duration: number;
  version?: string;
  build?: string;
  errorTitle?: string;
  errorMessage?: string;
  pause(): void;
}

interface MoviPlayerErrorDetail {
  message?: string;
  title?: string;
}

const MOVI_PLAYER_VERSION = "0.4.1";
const MOVI_PLAYER_SCRIPT =
  "https://cdn.jsdelivr.net/npm/movi-player@" +
  MOVI_PLAYER_VERSION +
  "/dist/element.global.js";

let moviPlayerLoadPromise: Promise<void> | null = null;

function loadMoviPlayer(): Promise<void> {
  if (customElements.get("movi-player")) return Promise.resolve();

  if (!moviPlayerLoadPromise) {
    moviPlayerLoadPromise = new Promise<void>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>(
        'script[data-shuhart-movi-player="true"]',
      );
      const script = existing ?? document.createElement("script");

      const finish = () => {
        if (customElements.get("movi-player")) {
          resolve();
        } else {
          reject(
            new Error(
              "MoviPlayer global build yuklandi, ammo <movi-player> elementi ro‘yxatdan o‘tmadi.",
            ),
          );
        }
      };

      script.addEventListener("load", finish, { once: true });
      script.addEventListener(
        "error",
        () => {
          script.remove();
          reject(
            new Error(
              "MoviPlayer element.global.js yuklanmadi. CDN manzili yoki tarmoq ulanishini tekshiring.",
            ),
          );
        },
        { once: true },
      );

      if (!existing) {
        script.src = MOVI_PLAYER_SCRIPT;
        script.async = true;
        script.dataset.shuhartMoviPlayer = "true";
        document.head.appendChild(script);
      } else if (customElements.get("movi-player")) {
        finish();
      }
    }).catch((error: unknown) => {
      moviPlayerLoadPromise = null;
      throw error;
    });
  }

  return moviPlayerLoadPromise;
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

function getMoviPlayerError(
  event: Event,
  element: MoviPlayerElement,
): { title: string; message: string } {
  const detail = (event as CustomEvent<MoviPlayerErrorDetail | string>).detail;

  if (typeof detail === "string" && detail.trim()) {
    return { title: "MoviPlayer xatosi", message: detail };
  }

  if (detail && typeof detail === "object") {
    return {
      title: detail.title || element.errorTitle || "MoviPlayer xatosi",
      message:
        detail.message ||
        element.errorMessage ||
        "MoviPlayer videoni ocholmadi.",
    };
  }

  return {
    title: element.errorTitle || "MoviPlayer xatosi",
    message:
      element.errorMessage ||
      "Video ochilmadi. pCloud Range javobi va brauzer konsolini tekshirish kerak.",
  };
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
  const [playerErrorTitle, setPlayerErrorTitle] = useState("MoviPlayer xatosi");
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
    let element: MoviPlayerElement | null = null;

    setPlayerError(null);
    setPlayerErrorTitle("MoviPlayer xatosi");
    setPlayerReady(false);

    const mountPlayer = async () => {
      if (!playerUrl || !playerHostRef.current) return;

      await loadMoviPlayer();
      if (cancelled || !playerHostRef.current) return;

      element = document.createElement("movi-player") as MoviPlayerElement;
      element.style.display = "block";
      element.style.width = "100%";
      element.style.height = "100%";

      // Use MoviPlayer's own WebCodecs / FFmpeg-WASM engine and full built-in UI.
      // Never set fallback="native": it would hand unsupported audio codecs
      // back to the browser's native <video> decoder.
      element.setAttribute("controls", "");
      element.setAttribute("sw", "auto");
      element.setAttribute("showtitle", "");
      element.setAttribute("theme", "dark");
      element.setAttribute("themecolor", "#00A8E1");
      element.setAttribute("title", item.title);
      element.setAttribute("playsinline", "");
      element.setAttribute("objectfit", "contain");
      element.setAttribute("preload", "metadata");
      element.setAttribute("subtitlepicker", "");
      element.setAttribute("resume", "");
      element.setAttribute(
        "resumekey",
        "shuhart-" +
          item.id +
          (isSeries ? "-s" + currentSeason + "-e" + currentEpisode : ""),
      );

      if (poster) element.setAttribute("poster", poster);

      for (const [index, subtitle] of (item.subtitles ?? []).entries()) {
        const track = document.createElement("track");
        track.kind = "subtitles";
        track.label = subtitle.label;
        track.srclang = subtitle.language;
        track.src = subtitle.url;
        if (index === 0) track.default = true;
        element.appendChild(track);
      }

      const markReady: EventListener = () => {
        if (!cancelled) {
          setPlayerReady(true);
          setPlayerError(null);
        }
      };

      const markError: EventListener = (event) => {
        if (cancelled || !element) return;
        const error = getMoviPlayerError(event, element);
        setPlayerErrorTitle(error.title);
        setPlayerError(error.message);
        setPlayerReady(false);
      };

      element.addEventListener("loadedmetadata", markReady);
      element.addEventListener("loadeddata", markReady);
      element.addEventListener("canplay", markReady);
      element.addEventListener("playing", markReady);
      element.addEventListener("error", markError);
      element.addEventListener("errordisplay", markError);

      // Append the fully configured player before assigning src so its
      // source, subtitle tracks and WASM URL are all ready on first load.
      playerHostRef.current.replaceChildren(element);
      element.setAttribute("src", playerUrl);
    };

    mountPlayer().catch((error: unknown) => {
      if (!cancelled) {
        setPlayerErrorTitle("MoviPlayer yuklanmadi");
        setPlayerError(
          error instanceof Error
            ? error.message
            : "MoviPlayer ishga tushmadi.",
        );
      }
    });

    return () => {
      cancelled = true;
      if (element) {
        try {
          element.pause();
          element.removeAttribute("src");
        } catch {
          // The custom element may still be disconnecting.
        }
        element.remove();
      }
      playerHostRef.current?.replaceChildren();
    };
  }, [
    playerUrl,
    item.id,
    item.title,
    item.subtitles,
    poster,
    isSeries,
    currentSeason,
    currentEpisode,
    retryCount,
  ]);

  const handleRetry = () => {
    setPlayerError(null);
    setPlayerErrorTitle("MoviPlayer xatosi");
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
              className="shuhart-movi-host h-full w-full"
              aria-label={item.title + " MoviPlayer video player"}
            />
            {!playerReady && !playerError && (
              <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/25 text-sm text-zinc-300">
                MoviPlayer yuklanmoqda…
              </div>
            )}
            {playerError && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/90 px-6 text-center">
                <div className="max-w-lg">
                  <p className="mb-2 text-lg font-semibold">{playerErrorTitle}</p>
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
