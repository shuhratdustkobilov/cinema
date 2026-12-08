import { useEffect, useMemo, useRef, useState, type FC } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type { MediaItem } from "../types/media.ts";
import { getPCloudSource } from "../data/pcloudSources.ts";

interface VideoPlayerModalProps {
  item: MediaItem;
  season?: number;
  episode?: number;
  onClose: () => void;
  onNavigateEpisode?: (season: number, episode: number) => void;
}

const MOVI_SCRIPT_ID = "shuhart-movi-player-v041";
const MOVI_SCRIPT_URL =
  "https://cdn.jsdelivr.net/npm/movi-player@0.4.1/dist/element.js";

// Public API exposed by the MoviPlayer custom element.
type MoviPlayerElement = HTMLElement & {
  muted: boolean;
  volume: number;
  play: () => Promise<void>;
  getAudioLangs?: () => Array<{ lang: string; label?: string; active?: boolean }>;
  selectAudioLang?: (lang: string) => boolean;
};

let moviPlayerLoadPromise: Promise<void> | null = null;

function loadMoviPlayer(): Promise<void> {
  if (customElements.get("movi-player")) return Promise.resolve();
  if (moviPlayerLoadPromise) return moviPlayerLoadPromise;

  moviPlayerLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.getElementById(
      MOVI_SCRIPT_ID,
    ) as HTMLScriptElement | null;

    const onReady = () => {
      customElements
        .whenDefined("movi-player")
        .then(() => resolve())
        .catch(reject);
    };

    if (existing) {
      existing.addEventListener("load", onReady, { once: true });
      existing.addEventListener(
        "error",
        () => reject(new Error("MoviPlayer could not be loaded from its CDN.")),
        { once: true },
      );
      // A previous component may already have finished loading the module.
      if (customElements.get("movi-player")) resolve();
      return;
    }

    const script = document.createElement("script");
    script.id = MOVI_SCRIPT_ID;
    script.type = "module";
    script.src = MOVI_SCRIPT_URL;
    script.onload = onReady;
    script.onerror = () =>
      reject(new Error("MoviPlayer could not be loaded from its CDN."));
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    moviPlayerLoadPromise = null;
    throw error;
  });

  return moviPlayerLoadPromise;
}

function toPCloudProxyUrl(directUrl: string): string {
  // The Pages Function streams the pCloud file while forwarding HTTP Range
  // requests. This makes the source same-origin for MoviPlayer and avoids
  // pCloud's cross-origin CORS restrictions without changing the player UI.
  const proxyUrl = new URL("/pcloud", window.location.origin);
  proxyUrl.searchParams.set("url", directUrl);
  return proxyUrl.toString();
}

function getPosterUrl(path?: string): string | undefined {
  if (!path) return undefined;
  if (/^https?:\/\//i.test(path)) return path;
  return `https://image.tmdb.org/t/p/w1280${path.startsWith("/") ? path : `/${path}`}`;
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

  const isSeries =
    item.media_type === "tv" ||
    item.type === "tv" ||
    Boolean(item.seasons?.length) ||
    Boolean(item.seasons_count);
  const currentSeason = isSeries ? (season ?? 1) : undefined;
  const currentEpisode = isSeries ? (episode ?? 1) : undefined;

  const pcloudSource = useMemo(
    () => getPCloudSource(item, currentSeason, currentEpisode),
    [item, currentSeason, currentEpisode],
  );

  const playerSource = useMemo(
    () => (pcloudSource ? toPCloudProxyUrl(pcloudSource.url) : null),
    [pcloudSource],
  );

  const poster = getPosterUrl(item.backdrop_path || item.poster_path);
  const seasonEpisodes = isSeries
    ? item.seasons?.find((entry) => entry.season_number === currentSeason)?.episodes ?? []
    : [];
  const currentEpisodeIndex = seasonEpisodes.findIndex(
    (entry) => entry.episode_number === currentEpisode,
  );
  const previousEpisode = currentEpisodeIndex > 0
    ? seasonEpisodes[currentEpisodeIndex - 1]
    : undefined;
  const nextEpisode = currentEpisodeIndex >= 0 && currentEpisodeIndex < seasonEpisodes.length - 1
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
    playerHostRef.current?.replaceChildren();

    if (!playerSource) return;

    loadMoviPlayer()
      .then(() => {
        if (cancelled || !playerHostRef.current) return;

        const player = document.createElement("movi-player") as MoviPlayerElement;
        player.setAttribute("src", playerSource);
        player.setAttribute("controls", "");
        player.setAttribute("theme", "dark");
        player.setAttribute("themecolor", "#8b5cf6 #c084fc");
        player.setAttribute("title", item.title);
        player.setAttribute("titlemode", "fullscreen");
        player.setAttribute("showtitle", "");
        player.setAttribute("objectfit", "contain");
        player.setAttribute("fallback", "native");
        player.setAttribute("resume", "");
        player.setAttribute("resumekey", `shuhart-${item.id}-${currentSeason ?? 0}-${currentEpisode ?? 0}`);
        player.setAttribute("persist", "speed audiolang");
        player.setAttribute("persistkey", "shuhart-pcloud-audiofix-v1");
        player.setAttribute("subtitlepicker", "");
        player.setAttribute("ambientmode", "");
        player.setAttribute("fastseek", "");
        player.setAttribute("preload", "metadata");

        if (poster) player.setAttribute("poster", poster);

        // Audio fix: clear a muted state, restore a sensible audible level,
        // and select the active/default audio language once tracks are ready.
        const prepareAudio = () => {
          player.muted = false;
          if (!Number.isFinite(player.volume) || player.volume <= 0.05) {
            player.volume = 0.85;
          }
          const audioLanguages = player.getAudioLangs?.() ?? [];
          const selectedLanguage =
            audioLanguages.find((track) => track.active) ?? audioLanguages[0];
          if (selectedLanguage?.lang) {
            player.selectAudioLang?.(selectedLanguage.lang);
          }
        };

        player.addEventListener("loadeddata", prepareAudio, { once: true });
        // Browsers may suspend audio until the viewer interacts with the player.
        const unlockAudio = () => {
          player.muted = false;
          if (!Number.isFinite(player.volume) || player.volume <= 0.05) {
            player.volume = 0.85;
          }
          void player.play().catch(() => undefined);
        };
        player.addEventListener("pointerdown", unlockAudio, { once: true });
        player.addEventListener("keydown", unlockAudio, { once: true });

        // External subtitle URLs can also be stored with each pCloud source.
        for (const subtitle of pcloudSource?.subtitles ?? []) {
          const track = document.createElement("track");
          track.kind = "subtitles";
          track.label = subtitle.label;
          track.srclang = subtitle.language;
          track.src = toPCloudProxyUrl(subtitle.url);
          player.appendChild(track);
        }

        player.style.display = "block";
        player.style.width = "100%";
        player.style.height = "100%";
        player.style.minHeight = "240px";
        playerHostRef.current.replaceChildren(player);
        setPlayerReady(true);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setPlayerError(
          error instanceof Error
            ? error.message
            : "MoviPlayer failed to initialise.",
        );
      });

    return () => {
      cancelled = true;
      playerHostRef.current?.replaceChildren();
    };
  }, [
    playerSource,
    pcloudSource,
    item.id,
    item.title,
    poster,
    currentSeason,
    currentEpisode,
  ]);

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
            <h2 className="truncate text-sm font-semibold sm:text-base">
              {item.title}
            </h2>
            {isSeries && (
              <p className="text-xs text-violet-300">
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

      <main className="relative flex min-h-0 flex-1 items-center justify-center bg-black p-2 sm:p-4">
        {!pcloudSource && (
          <div className="mx-auto max-w-lg px-6 text-center">
            <p className="mb-2 text-lg font-semibold">pCloud source not added</p>
            <p className="text-sm leading-6 text-zinc-400">
              A pCloud Public Folder Direct Link has not been assigned to this
              title yet. Add its link to <code>src/data/pcloudSources.ts</code>
              to make it playable here.
            </p>
          </div>
        )}

        {pcloudSource && playerError && (
          <div className="mx-auto max-w-lg px-6 text-center">
            <p className="mb-2 text-lg font-semibold">MoviPlayer unavailable</p>
            <p className="text-sm leading-6 text-zinc-400">{playerError}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 rounded-lg bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500"
            >
              Reload page
            </button>
          </div>
        )}

        {pcloudSource && !playerError && (
          <div className="h-full w-full max-w-[1800px] overflow-hidden rounded-xl bg-black">
            {!playerReady && (
              <div className="flex h-full min-h-[240px] items-center justify-center text-sm text-zinc-400">
                Loading MoviPlayer…
              </div>
            )}
            <div ref={playerHostRef} className="h-full w-full" />
          </div>
        )}
      </main>
    </div>
  );
};
