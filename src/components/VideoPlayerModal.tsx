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
  addEventListener(type: string, listener: EventListener): void;
  removeEventListener(type: string, listener: EventListener): void;
  errorTitle?: string;
  errorMessage?: string;
  version?: string;
  build?: string;
}

const MOVI_PLAYER_VERSION = "0.4.1";
const MOVI_PLAYER_SCRIPT =
  `https://cdn.jsdelivr.net/npm/movi-player@${MOVI_PLAYER_VERSION}/dist/element.js`;

let moviPlayerLoadPromise: Promise<void> | null = null;

function loadMoviPlayer(): Promise<void> {
  if (customElements.get("movi-player")) return Promise.resolve();

  if (!moviPlayerLoadPromise) {
    moviPlayerLoadPromise = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.type = "module";
      script.src = MOVI_PLAYER_SCRIPT;

      script.onload = () => {
        if (customElements.get("movi-player")) {
          resolve();
        } else {
          customElements
            .whenDefined("movi-player")
            .then(() => resolve())
            .catch(reject);
        }
      };

      script.onerror = () => {
        script.remove();
        reject(new Error("MoviPlayer CDN yuklanmadi. Internet yoki CDN ulanishini tekshiring."));
      };

      document.head.appendChild(script);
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

function getErrorMessage(event: Event, element: MoviPlayerElement): string {
  const detail = (event as CustomEvent<unknown>).detail;

  if (detail instanceof Error) return detail.message;
  if (typeof detail === "string" && detail.trim()) return detail;
  if (
    detail &&
    typeof detail === "object" &&
    "message" in detail &&
    typeof detail.message === "string"
  ) {
    return detail.message;
  }
  if (element.errorMessage?.trim()) return element.errorMessage;

  return "MoviPlayer videoni ocholmadi. Pleyer xatosi tafsiloti mavjud emas.";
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
    let element: MoviPlayerElement | null = null;
    let activeSource = videoUrl;
    let triedProxyFallback = false;

    setPlayerError(null);
    setPlayerErrorTitle("MoviPlayer xatosi");
    setPlayerReady(false);
    setPlayerNotice(null);

    const mountPlayer = async () => {
      if (!videoUrl || !playerUrl || !playerHostRef.current) return;

      await loadMoviPlayer();
      if (cancelled || !playerHostRef.current) return;

      element = document.createElement("movi-player") as MoviPlayerElement;
      element.style.display = "block";
      element.style.width = "100%";
      element.style.height = "100%";

      // Start with the same pCloud Direct Link that works on moviplayer.com.
      // If cross-origin Range/CORS is rejected, retry through our same-origin
      // Cloudflare proxy. Force FFmpeg WASM for the Dune audio codec test.
      element.setAttribute("controls", "");
      element.setAttribute("sw", "true");
      element.setAttribute("subtitlepicker", "");
      element.setAttribute("noerrorscreen", "");
      element.setAttribute("theme", "dark");
      element.setAttribute("objectfit", "contain");
      element.setAttribute("playsinline", "");
      element.setAttribute("showtitle", "");
      element.setAttribute("src", videoUrl);
      if (poster) element.setAttribute("poster", poster);

      for (const [index, subtitle] of (item.subtitles ?? []).entries()) {
        const track = document.createElement("track");
        track.kind = "subtitles";
        track.label = subtitle.label;
        track.srclang = subtitle.language;
        track.src = subtitle.url;
        if (/\\.srt(?:$|[?#])/i.test(subtitle.url)) {
          track.setAttribute("data-format", "srt");
        }
        if (index === 0) track.default = true;
        element.appendChild(track);
      }

      const markReady: EventListener = () => {
        if (!cancelled) {
          setPlayerReady(true);
          setPlayerError(null);
          setPlayerNotice(null);
        }
      };

      const markError: EventListener = (event) => {
        if (cancelled || !element) return;

        // First try direct source (same as moviplayer.com); only then proxy.
        if (!triedProxyFallback && activeSource === videoUrl && videoUrl !== playerUrl) {
          triedProxyFallback = true;
          activeSource = playerUrl;
          setPlayerReady(false);
          setPlayerNotice("Direct Link ishlamadi. Cloudflare proxy sinab ko‘rilmoqda…");
          element.setAttribute("src", playerUrl);
          return;
        }

        setPlayerReady(false);
        setPlayerNotice(null);
        setPlayerErrorTitle(element.errorTitle || "MoviPlayer xatosi");
        setPlayerError(getErrorMessage(event, element));
      };

      element.addEventListener("loadedmetadata", markReady);
      element.addEventListener("canplay", markReady);
      element.addEventListener("playing", markReady);
      element.addEventListener("error", markError);
      element.addEventListener("errordisplay", markError);

      playerHostRef.current.replaceChildren(element);
    };

    mountPlayer().catch((error: unknown) => {
      if (!cancelled) {
        setPlayerErrorTitle("MoviPlayer yuklanmadi");
        setPlayerError(
          error instanceof Error ? error.message : "MoviPlayer ishga tushmadi.",
        );
      }
    });

    return () => {
      cancelled = true;
      element?.remove();
      playerHostRef.current?.replaceChildren();
    };
  }, [videoUrl, playerUrl, item.id, item.subtitles, poster, retryCount]);

  const handleRetry = () => {
    setPlayerError(null);
    setPlayerErrorTitle("MoviPlayer xatosi");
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
              className="h-full w-full"
              aria-label={`${item.title} MoviPlayer`}
            />
            {!playerReady && !playerError && (
              <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/35 text-sm text-zinc-300">
                {playerNotice || "MoviPlayer yuklanmoqda…"}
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
