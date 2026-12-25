import { accountStorageKey } from "../services/accountAuth.ts";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FC,
} from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type { MediaItem } from "../types/media.ts";

// Load the official package only when the viewer opens a title.
// The React entry registers <movi-player> and includes the full embedded WASM build.
const MoviPlayer = lazy(() =>
  import("movi-player/react").then((module) => ({
    default: module.MoviPlayer,
  })),
);
const MoviTrack = lazy(() =>
  import("movi-player/react").then((module) => ({
    default: module.MoviTrack,
  })),
);

interface VideoPlayerModalProps {
  item: MediaItem;
  season?: number;
  episode?: number;
  onClose: () => void;
  onNavigateEpisode?: (season: number, episode: number) => void;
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
  if (path.startsWith("blob:")) return path;
  if (/^https?:\/\//i.test(path)) return path;
  return (
    "https://image.tmdb.org/t/p/w1280" +
    (path.startsWith("/") ? path : "/" + path)
  );
}

function getSubtitleFormat(url: string): "srt" | "vtt" | undefined {
  const path = url.toLowerCase().split(/[?#]/, 1)[0];
  if (path.endsWith(".srt")) return "srt";
  if (path.endsWith(".vtt")) return "vtt";
  return undefined;
}

export const VideoPlayerModal: FC<VideoPlayerModalProps> = ({
  item,
  season,
  episode,
  onClose,
  onNavigateEpisode,
}) => {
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
  // Movi's WASM demuxer fetches media bytes with Range requests. Keep the
  // request same-origin through our pCloud pass-through so browser CORS does
  // not prevent Movi from reading the container and discovering audio tracks.
  const playerUrl = useMemo(
    () => (videoUrl ? getPCloudProxyUrl(videoUrl) : null),
    [videoUrl],
  );
  const [isPlayerLoading, setIsPlayerLoading] = useState(Boolean(videoUrl));

  useEffect(() => {
    setIsPlayerLoading(Boolean(videoUrl));
  }, [videoUrl]);
  const poster = getPosterUrl(item.backdrop_path || item.poster_path);
  const resumeKey =
    (accountStorageKey("shuhart-resume") || "shuhart-guest") + "-" + item.type + "-" +
    item.id +
    (isSeries ? "-s" + currentSeason + "-e" + currentEpisode : "");

  const seasonEpisodes = isSeries
    ? item.seasons?.find((entry) => entry.season_number === currentSeason)
        ?.episodes ?? []
    : [];
  const currentEpisodeIndex = seasonEpisodes.findIndex(
    (entry) => entry.episode_number === currentEpisode,
  );
  const previousEpisode =
    currentEpisodeIndex > 0
      ? seasonEpisodes[currentEpisodeIndex - 1]
      : undefined;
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

  const handlePlayerReady = useCallback(
    (element: unknown) => {
      const host = element as HTMLElement & {
        player?: {
          getAudioLangs?: () => unknown;
          getAudioTracks?: () => unknown;
          getState?: () => unknown;
        } | null;
      };

      const logAudioDiagnostics = (eventName: string) => {
        const core = host.player;
        let audioLanguages: unknown = "Player core not initialized";
        let audioTracks: unknown = "Player core not initialized";

        try {
          audioLanguages = core?.getAudioLangs?.() ?? [];
          audioTracks = core?.getAudioTracks?.() ?? [];
        } catch (error) {
          audioLanguages = String(error);
          audioTracks = String(error);
        }

        if (item.id < 0) return;
        console.info("[SHUHART] MoviPlayer audio diagnostics", {
          event: eventName,
          title: item.title,
          src: host.getAttribute("src"),
          renderer: host.getAttribute("renderer"),
          playerState: core?.getState?.() ?? "unavailable",
          audioLanguages,
          audioTracks,
        });
      };

      logAudioDiagnostics("ready");
      for (const eventName of [
        "loadeddata",
        "canplay",
        "playing",
        "audiotrackchange",
        "error",
      ]) {
        host.addEventListener(eventName, () => {
          if (
            eventName === "loadeddata" ||
            eventName === "canplay" ||
            eventName === "playing" ||
            eventName === "error"
          ) {
            setIsPlayerLoading(false);
          }
          logAudioDiagnostics(eventName);
        });
      }
    },
    [item.id, item.title],
  );

  const handlePlayerError = useCallback(
    (error: unknown) => {
      if (item.id < 0) return;
      console.error("[SHUHART] MoviPlayer runtime error", {
        title: item.title,
        source: playerUrl,
        error,
      });
      setIsPlayerLoading(false);
    },
    [item.id, item.title, playerUrl],
  );

  const handleErrorDisplay = useCallback(
    (info: {
      title: string | null;
      message: string | null;
      canRetry: boolean;
      canTrySoftware: boolean;
    }) => {
      if (item.id < 0) return;
      console.error("[SHUHART] MoviPlayer playback diagnostic", {
        ...info,
        mediaTitle: item.title,
        source: playerUrl,
      });
      setIsPlayerLoading(false);
    },
    [item.id, item.title, playerUrl],
  );

  return (
    <div className="fixed inset-0 z-[100] flex h-[100dvh] flex-col overflow-hidden bg-black text-white">
      <header className="relative z-10 flex h-16 shrink-0 items-center justify-between border-b border-white/10 bg-[#08090e] px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">

          <div className="min-w-0">
            {isSeries && (
              <p className="text-xs text-sky-300">
                Season {currentSeason} · Episode {currentEpisode}
              </p>
            )}
          </div>
        </div>
        <div className="ml-3 flex shrink-0 items-center gap-2">
          {onNavigateEpisode &&
            previousEpisode &&
            currentSeason !== undefined && (
              <button
                type="button"
                onClick={() =>
                  onNavigateEpisode(
                    currentSeason,
                    previousEpisode.episode_number,
                  )
                }
                className="flex h-9 items-center gap-1 rounded-lg border border-white/10 px-2.5 text-xs text-zinc-300 transition hover:bg-white/10"
                title="Previous episode"
              >
                <ChevronLeft className="h-4 w-4" />
                <span className="hidden sm:inline">Previous</span>
              </button>
            )}
          {onNavigateEpisode &&
            nextEpisode &&
            currentSeason !== undefined && (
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
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white transition hover:bg-white/10"
            aria-label="Close player"
            title="Close player (Esc)"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </header>

      <main className="relative flex min-h-0 flex-1 items-center justify-center bg-black p-0 sm:p-4">
        {!playerUrl ? (
          <div className="h-full w-full bg-black" aria-hidden="true" />
        ) : (
          <div className="relative flex h-full w-full max-w-[1800px] items-center justify-center overflow-hidden bg-black">
            <Suspense
              fallback={
                <div
                  className="flex h-full w-full items-center justify-center bg-black"
                  role="status"
                  aria-label="Video yuklanmoqda"
                >
                  <div className="h-10 w-10 animate-spin rounded-full border-[3px] border-white/25 border-t-white" />
                </div>
              }
            >
              <MoviPlayer
                className="shuhart-movi-player"
                src={playerUrl}
                poster={poster}
                title={item.title}
                controls
                renderer="canvas"
                theme="dark"
                themecolor="#00A8E1"

                playsinline
                objectfit="contain"
                preload="metadata"
                fastseek
                thumb="precise"
                stablevolume
                sw="auto"
                subtitlepicker
                resume
                resumekey={resumeKey}
                onReady={handlePlayerReady}
                onError={handlePlayerError}
                onErrorDisplay={handleErrorDisplay}
                style={{
                  display: "block",
                  width: "100%",
                  height: "100%",
                  minHeight: "240px",
                  aspectRatio: "16 / 9",
                  background: "#000",
                }}
              >
                {(item.subtitles ?? []).map((subtitle, index) => (
                  <MoviTrack
                    key={subtitle.url + "-" + index}
                    src={item.id < 0 ? getPCloudProxyUrl(subtitle.url) : subtitle.url}
                    kind="subtitles"
                    label={subtitle.label}
                    srcLang={subtitle.language}
                    format={getSubtitleFormat(subtitle.url)}
                    default={index === 0}
                  />
                ))}
              </MoviPlayer>
            </Suspense>
            {isPlayerLoading && (
              <div
                className="absolute inset-0 z-20 flex items-center justify-center bg-black"
                role="status"
                aria-label="Video yuklanmoqda"
              >
                <div className="h-10 w-10 animate-spin rounded-full border-[3px] border-white/25 border-t-white" />
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
