import { PrivateMovies } from "./components/PrivateMovies.tsx";
import { loadFranchise } from "./services/franchise.ts";
import { useEffect, useState, useMemo, useCallback, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Navbar, type NavCategory } from "./components/Navbar.tsx";
import { HeroBanner } from "./components/HeroBanner.tsx";
import { MediaRow } from "./components/MediaRow.tsx";
import { saveWatchHistory } from "./services/watchHistory.ts";
import { hasPrivateLibrary, getCurrentAccount, accountStorageKey } from "./services/accountAuth.ts";
import { MediaGrid } from "./components/MediaGrid.tsx";
import { ContinueWatchingPage } from "./components/ContinueWatchingPage.tsx";
import { MediaDetailsPage } from "./components/MediaDetailsPage.tsx";
import { VideoPlayerModal } from "./components/VideoPlayerModal.tsx";
import type { MediaItem, MediaType } from "./types/media.ts";
import {
  fetchShelf,
  readCachedShelf,
  readCachedCustomShelves,
  getMediaDetails,
  getMediaList,
  searchTitleScore,
  getWatchlistIds,
  getTmdbCustomShelves,
  toggleWatchlist,
  readCachedHomeHero,
  fetchHomeHero,
  type TmdbCustomShelfData,
} from "./services/tmdbApi.ts";
import { Film, Tv, Sparkles, Bookmark, LockKeyhole, Plus, Check } from "lucide-react";
import { useSEO } from "./hooks/useSEO.ts";
import { buildMediaPath, buildWatchPath } from "./utils/slug.ts";

interface ActivePlayerState {
  item: MediaItem;
  season?: number;
  episode?: number;
}

function getCategoryPath(cat: NavCategory): string {
  switch (cat) {
    case "browse": return "/search";
    case "movie":
      return "/movies";
    case "tv":
      return "/tv";
    case "anime":
      return "/anime";
    case "watchlist":
      return "/watchlist";
    case "continue":
      return "/continue-watching";
    default:
      return "/";
  }
}

function ShawshankFeature({ onPlay, onToggle, saved, light }: { onPlay: (item: MediaItem) => void; onToggle: (id: number, item: MediaItem) => void; saved: boolean; light: boolean }) {
  const [item, setItem] = useState<MediaItem | null>(null);
  const [imdbRating, setImdbRating] = useState<{rating:number;votes:number}|null>(null);
  const [rtCritics, setRtCritics] = useState<number|null>(null);
  useEffect(() => {
    setRtCritics(null);
    if (light) return;
    const controller = new AbortController();
    fetch("/api/rt-rating?id=278&type=movie", {credentials:"same-origin",signal:controller.signal,cache:"no-store"})
      .then(async response => response.ok ? await response.json() : null)
      .then(data => { if (!controller.signal.aborted && data?.source === "MDBList" && typeof data.critics === "number" && Number.isFinite(data.critics)) setRtCritics(data.critics); })
      .catch(() => {});
    return () => controller.abort();
  }, [light]);
  useEffect(() => {
    setImdbRating(null);
    if (light) return;
    const controller = new AbortController();
    fetch("/api/imdb-rating?id=278&type=movie", {credentials:"same-origin",signal:controller.signal,cache:"no-store"})
      .then(async response => response.ok ? await response.json() : null)
      .then(data => { if (!controller.signal.aborted && data?.source === "IMDb" && Number.isFinite(data.rating) && Number.isFinite(data.votes)) setImdbRating({rating:data.rating,votes:data.votes}); })
      .catch(() => {});
    return () => controller.abort();
  }, [light]);

  useEffect(() => {
    let active = true;
    void getMediaDetails(278, "movie").then(result => { if (active) setItem(result); }).catch(() => {});
    return () => { active = false; };
  }, []);
  const artworkRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [playing, setPlaying] = useState(false);
  const trailer = "https://filedn.eu/lGxlm8dyiEOBTlplyDHTnef/The%20Shawshank%20Redemption.mp4";
  const [videoReady, setVideoReady] = useState(false);
  useEffect(() => {
    const el = artworkRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting && entry.intersectionRatio >= 0.6), {threshold: 0.6});
    observer.observe(el);
    return () => observer.disconnect();
  }, [item]);
  useEffect(() => {
    setPlaying(false);
    setVideoReady(false);
    if (!inView || !trailer) return;
    const timer = window.setTimeout(() => setPlaying(true), 2000);
    return () => window.clearTimeout(timer);
  }, [inView, trailer]);
  if (!item) return null;
  return (
    <section className="mx-auto my-8 grid items-center gap-8 md:grid-cols-[1.15fr_1fr] md:gap-12" style={{width: "var(--catalog-width)", maxWidth: "calc(100vw - 32px)", color: light ? "#1d1d1f" : "#fff"}}>
      <div ref={artworkRef} className="relative aspect-video overflow-hidden rounded-md bg-black">
        <img src="https://image.tmdb.org/t/p/original/2YYOTdAI7vN4Iid3ckvtfr4NhTE.jpg" alt={item.title} className="h-full w-full object-cover" loading="lazy" />
        {playing && inView && <video src={trailer} autoPlay muted playsInline preload="auto" disablePictureInPicture disableRemotePlayback
          aria-label={`${item.title} trailer`} className="pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity duration-500"
          style={{opacity: videoReady ? 1 : 0}}
          onPlaying={() => setVideoReady(true)}
          onEnded={() => { setVideoReady(false); setPlaying(false); }}
          onError={() => { setVideoReady(false); setPlaying(false); }} />}
      </div>
      <div className="flex flex-col gap-4 md:self-stretch">
        <h2 className="text-3xl font-semibold leading-tight">The Shawshank<br />Redemption</h2>
        <p className="text-sm opacity-80">★ {item.vote_average.toFixed(1)} · {item.release_date?.slice(0,4)}{item.runtime ? ` · ${Math.floor(item.runtime / 60)}h ${item.runtime % 60}m` : ""}{item.certification ? ` · ${item.certification}` : ""}{rtCritics !== null && <span className="ml-2 inline-flex items-center gap-1 whitespace-nowrap" title="Rotten Tomatoes Tomatometer">{rtCritics >= 60 ? "🍅" : "✳️"} {rtCritics}%</span>}</p>
        <p className="text-sm leading-relaxed opacity-80 md:mt-8 md:max-w-[90%]">{item.overview}</p>
        <div className="flex flex-wrap items-center gap-3 md:mt-auto">
          <button type="button" onClick={() => onPlay(item)} className="inline-flex min-h-12 items-center justify-center gap-3 rounded-full px-8 py-3 text-[13px] font-bold uppercase tracking-wide" style={{background: light ? "#b68a25" : "#fff", color: light ? "#fff" : "#000"}}>{light ? <LockKeyhole className="h-4 w-4" /> : <svg viewBox="0 0 16 16" className="h-4 w-4" fill="currentColor"><path d="M2 1l13 7-13 7z"/></svg>}{light ? "WATCH NOW" : "WATCH"}</button>
          <button type="button" onClick={() => onToggle(item.id, item)} aria-label={saved ? "Remove from watchlist" : "Add to watchlist"} className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-[#303338] text-white">{saved ? <Check className="h-7 w-7" /> : <Plus className="h-7 w-7" />}</button>
          {!light && imdbRating && <div className="flex shrink-0 items-center gap-1 text-white" title="IMDb rating and votes">
            <span className="rounded-sm bg-[#f5c518] px-1 text-xs font-black text-black">IMDb</span>
            <span className="text-lg leading-none text-[#f5c518]" aria-hidden="true">★</span>
            <span className="flex flex-col leading-none"><span className="whitespace-nowrap text-sm font-bold">{imdbRating.rating.toFixed(1)}<span className="font-normal">/10</span></span><span className="mt-0.5 text-center text-[10px]">{new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:1}).format(imdbRating.votes)}</span></span>
          </div>}
        </div>
      </div>
    </section>
  );
}

export function App() {
  const location = useLocation();
  const navigate = useNavigate();

  const [currentCategory, setCurrentCategory] = useState<NavCategory>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [selectedGenre, setSelectedGenre] = useState("All");
  useEffect(()=>{const genre=new URLSearchParams(location.search).get("genre");if(genre) setSelectedGenre(genre);},[location.search]);
  const [gridResult, setGridResult] = useState<{key: string; items: MediaItem[]}>({key: "", items: []});
  const publicGridCache = useRef(new Map<string, {items: MediaItem[]; expires: number}>());
  const gridKey = JSON.stringify([currentCategory, debouncedQuery, selectedGenre]);
  const publicGrid = ["all", "movie", "tv", "anime", "browse"].includes(currentCategory);
  const cachedGrid = publicGrid ? publicGridCache.current.get(gridKey) : undefined;
  const mediaList = gridResult.key === gridKey ? gridResult.items : cachedGrid && cachedGrid.expires > Date.now() ? cachedGrid.items : [];
  const pageRef = useRef<HTMLDivElement>(null);
  const [detailRouteError, setDetailRouteError] = useState<string | null>(null);
  const [detailRetry, setDetailRetry] = useState(0);
  const [guestHomeAccount, setGuestHomeAccount] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    let revision = 0;
    const refresh = () => {
      const request = ++revision;
      void getCurrentAccount().then(account => {
        if (active && request === revision) setGuestHomeAccount(Boolean(account));
      }).catch(() => {});
    };
    const signedIn = () => { revision++; setGuestHomeAccount(true); };
    const signedOut = () => { revision++; setGuestHomeAccount(false); };
    refresh();
    window.addEventListener("shuhart:account-updated", signedIn);
    window.addEventListener("shuhart:account-logged-out", signedOut);
    return () => {
      active = false;
      window.removeEventListener("shuhart:account-updated", signedIn);
      window.removeEventListener("shuhart:account-logged-out", signedOut);
    };
  }, []);
  const [topMoviesList, setTopMoviesList] = useState<MediaItem[]>(() => readCachedShelf("trending","movie").filter(item => ![419430, 496243, 694, 769, 78, 103, 28, 238, 62].includes(item.id)).sort((a,b) => b.vote_average - a.vote_average).slice(0,10));
  const [topTvList, setTopTvList] = useState<MediaItem[]>([]);
  const [topAnimeList, setTopAnimeList] = useState<MediaItem[]>(() => [...readCachedShelf("trending","anime")].sort((a,b) => b.vote_average - a.vote_average).slice(0,10));
  const [moviesList, setMoviesList] = useState<MediaItem[]>(() => readCachedShelf("popular","movie"));
  const [curatedPopularMovies, setCuratedPopularMovies] = useState<MediaItem[]>([]);
  const [tvList, setTvList] = useState<MediaItem[]>(() => readCachedShelf("popular","tv"));
  const [animeList, setAnimeList] = useState<MediaItem[]>(() => readCachedShelf("popular","anime"));
  const sciFiList = useMemo(() => [...moviesList, ...tvList].filter(item => item.genres.some(genre => /sci-fi|science fiction|fantasy|supernatural/i.test(genre))), [moviesList, tvList]);
  const [nowShowingHero, setNowShowingHero] = useState<MediaItem[]>([]);
  const [heroItems, setHeroItems] = useState<MediaItem[]>(readCachedHomeHero);
  const [customShelves, setCustomShelves] = useState<TmdbCustomShelfData[]>(readCachedCustomShelves);
  const [privateLibrary, setPrivateLibrary] = useState(hasPrivateLibrary);
  const [addingMovie, setAddingMovie] = useState(false);
  const [watchlistIds, setWatchlistIds] = useState<number[]>(getWatchlistIds);
  const [detailModalItem, setDetailModalItem] = useState<MediaItem | null>(
    null,
  );
  const [activePlayer, setActivePlayer] = useState<ActivePlayerState | null>(
    null,
  );


  useEffect(() => {
    const refresh = () => {
      setWatchlistIds(getWatchlistIds());
      setPrivateLibrary(hasPrivateLibrary());
      setAddingMovie(false);
    };
    window.addEventListener("shuhart:library-scope-changed", refresh);
    void getCurrentAccount().then(refresh);
    return () => window.removeEventListener("shuhart:library-scope-changed", refresh);
  }, []);

  // ── Debounce search input (350ms) to avoid request spam on keystrokes ──────
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // ── Load category/search media grid ────────────────────────────────────────
  useEffect(() => {
    let isMounted = true;
    getMediaList({
      category: currentCategory === "continue" ? "watchlist" : currentCategory === "browse" || debouncedQuery ? "all" : currentCategory,
      query: debouncedQuery,
      genre: debouncedQuery ? "All" : selectedGenre,
    }).then((items) => {
      if (!isMounted) return;
      if (publicGrid) {
        if (publicGridCache.current.size >= 40) publicGridCache.current.delete(publicGridCache.current.keys().next().value!);
        publicGridCache.current.set(gridKey, {items, expires: Date.now() + 60000});
      }
      setGridResult({key: gridKey, items});
    }).catch(error => {
      console.error("[SHUHART] Catalog loading failed:", error);
    });
    return () => {
      isMounted = false;
    };
  }, [currentCategory, debouncedQuery, selectedGenre, watchlistIds, gridKey, publicGrid]);

  // Load all homepage shelves from live TMDB discovery endpoints.
  useEffect(() => {
    let active = true;
    const load = (type: "trending" | "popular", category: "all" | "movie" | "tv" | "anime", apply: (items: MediaItem[]) => void) => {
      void fetchShelf(type, category, 20).then(items => { if (active) apply(items); }).catch(error => console.error("[SHUHART] Shelf loading failed:", error));
    };
    void fetchHomeHero().then(items => { if (active && items.length) setHeroItems(items); }).catch(error => console.error("[SHUHART] Home hero loading failed:", error));
    load("trending", "movie", items => setTopMoviesList(items.filter(item => ![419430, 496243, 694, 769, 78, 103, 28, 238, 62].includes(item.id)).sort((a,b) => b.vote_average - a.vote_average).slice(0,10)));
    void Promise.allSettled([1920, 1398, 1396, 1438, 1399, 60059, 19885, 87108, 1405, 46648].map(id => getMediaDetails(id, "tv"))).then(results => { if (active) setTopTvList(results.flatMap(result => result.status === "fulfilled" && result.value ? [result.value] : [])); });
    load("trending", "anime", items => setTopAnimeList([...items].sort((a,b) => b.vote_average - a.vote_average).slice(0,10)));
    load("popular", "movie", setMoviesList);
    const featuredMovies = [{id: 15, backdrop: "https://image.tmdb.org/t/p/original/9Y85oA1y6toL2OACXdaC6iTl7eQ.jpg"}, {id: 426, backdrop: "https://image.tmdb.org/t/p/original/rtVwkTqllcmyY4TVOycgVBHppWf.jpg"}, {id: 120, backdrop: "https://image.tmdb.org/t/p/original/2u7zbn8EudG6kLlBzUYqP8RyFU4.jpg"}, {id: 603, backdrop: "https://image.tmdb.org/t/p/original/gWKuriZ4IUTwFoKoa39wl8c9LRk.jpg"}, {id: 155, backdrop: "https://image.tmdb.org/t/p/original/q7VUv626hH855EkZP5aJCBYeK8Q.jpg"}];
    void Promise.allSettled(featuredMovies.map(async ({id, backdrop}) => { const item = await getMediaDetails(id, "movie"); return item ? {...item, backdrop_path: backdrop} : null; })).then(results => { if (active) setNowShowingHero(results.flatMap(result => result.status === "fulfilled" && result.value ? [result.value] : [])); });
    void Promise.allSettled([13, 424, 238, 122, 550, 101, 680, 120, 155, 240, 603, 280].map(id => getMediaDetails(id, "movie"))).then(results => { if (active) setCuratedPopularMovies(results.flatMap(result => result.status === "fulfilled" && result.value ? [result.value] : [])); });
    load("popular", "tv", setTvList);
    load("popular", "anime", setAnimeList);
    return () => {
      active = false;
    };
  }, []);

  // Load configured TMDB Custom Lists as independent homepage shelves.
  useEffect(() => {
    let active = true;
    getTmdbCustomShelves()
      .then((shelves) => {
        if (active) setCustomShelves(shelves);
      })
      .catch((error) => {
        console.error("[SHUHART] Could not load TMDB Custom Lists:", error);
      });
    return () => {
      active = false;
    };
  }, []);

  // ── Update hero when category changes ──────────────────────────────────────
  const categoryHeroItems = useMemo(() => {
    if (currentCategory === "anime")
      return animeList.filter((item) => item.backdrop_path).slice(0, 8);
    if (currentCategory === "tv")
      return tvList.filter((item) => item.backdrop_path).slice(0, 8);
    if (currentCategory === "movie")
      return nowShowingHero.filter(item => !(item.type === "movie" && Number(item.id) === 426));
    return heroItems.filter(item => !(item.type === "movie" && Number(item.id) === 389));
  }, [currentCategory, animeList, tvList, nowShowingHero, heroItems]);

  const currentGenres = useMemo(() => {
    if (currentCategory === "movie") {
      return ["Action", "Adventure", "Animation", "Comedy", "Crime", "Drama", "Family", "Fantasy", "Horror", "Mystery", "Romance", "Sci-Fi", "Thriller", "War", "Western"];
    }
    if (currentCategory === "tv") {
      return ["Action & Adventure", "Animation", "Comedy", "Crime", "Documentary", "Drama", "Family", "Kids", "Mystery", "Sci-Fi & Fantasy", "War & Politics", "Western"];
    }
    if (currentCategory === "anime") {
      return ["Action", "Adventure", "Animation", "Comedy", "Drama", "Fantasy", "Romance", "Sci-Fi"];
    }
    return [];
  }, [currentCategory]);

  const customShelfKeys = useMemo(
    () => new Set(customShelves.filter(shelf => shelf.key !== "topTv").map((shelf) => shelf.key)),
    [customShelves],
  );

  const activePlayerRef = useRef(activePlayer);
  const detailModalItemRef = useRef(detailModalItem);

  useEffect(() => {
    activePlayerRef.current = activePlayer;
  }, [activePlayer]);

  useEffect(() => {
    detailModalItemRef.current = detailModalItem;
  }, [detailModalItem]);

  // Search every catalogue currently displayed by the site, even when a remote shelf fails.
  const dropdownCatalogue = useMemo(() => {
    const unique = new Map<string, MediaItem>();
    for (const item of [...nowShowingHero,...heroItems,...curatedPopularMovies,...topMoviesList,...topTvList,...topAnimeList,...moviesList,...tvList,...animeList,...customShelves.flatMap(shelf=>shelf.items)]) {
      const key=(item.media_type || (item.type==="anime"?"tv":item.type))+":"+item.id;
      if(!unique.has(key)) unique.set(key,item);
    }
    return Array.from(unique.values());
  },[nowShowingHero,heroItems,curatedPopularMovies,topMoviesList,topTvList,topAnimeList,moviesList,tvList,animeList,customShelves]);
  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const unique = new Map<string, MediaItem>();
    const remote = debouncedQuery === searchQuery.trim() ? mediaList : [];
    for (const item of [...remote, ...heroItems, ...nowShowingHero, ...curatedPopularMovies, ...topMoviesList, ...topTvList, ...topAnimeList, ...moviesList, ...tvList, ...animeList, ...customShelves.flatMap(shelf => shelf.items)]) {
      if (searchTitleScore(item, searchQuery) > 0) {
        const key = (item.media_type || (item.type === "anime" ? "tv" : item.type)) + ":" + item.id;
        if (!unique.has(key)) unique.set(key, item);
      }
    }
    return [...unique.values()].sort((a,b) => searchTitleScore(b, searchQuery) - searchTitleScore(a, searchQuery));
  }, [searchQuery, debouncedQuery, mediaList, heroItems, nowShowingHero, curatedPopularMovies, topMoviesList, topTvList, topAnimeList, moviesList, tvList, animeList, customShelves]);

  // Search the current TMDB result sets for a quick metadata hint.
  const findKnownItem = useCallback(
    (id: number, type: MediaType): MediaItem | undefined => {
      return [
        ...mediaList,
        ...topMoviesList,
        ...topTvList,
        ...topAnimeList,
        ...animeList,
        ...moviesList,
        ...tvList,
        ...sciFiList,
        ...heroItems,
        ...customShelves.flatMap((shelf) => shelf.items),
      ].find((item) => item.id === id && item.type === type);
    },
    [mediaList, topMoviesList, topTvList, topAnimeList, animeList, moviesList, tvList, sciFiList, heroItems, customShelves],
  );

  useEffect(() => {
    const handleAccountLoggedOut = () => {
      setActivePlayer(null);
      setDetailModalItem(null);
      if (
        location.pathname.startsWith("/watch/") ||
        location.pathname === "/watchlist" ||
        location.pathname === "/continue-watching"
      ) {
        navigate("/", { replace: true });
      }
    };

    window.addEventListener("shuhart:account-logged-out", handleAccountLoggedOut);
    return () => window.removeEventListener("shuhart:account-logged-out", handleAccountLoggedOut);
  }, [location.pathname, navigate]);

  // ── URL Synchronization & Deep Linking ─────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    const path = location.pathname;

    const resolveRoute = async () => {
      const watchMatch = path.match(
        /^\/watch\/(movie|tv|anime)\/(\d+)(?:\/(\d+)\/(\d+))?(?:\/([a-z0-9-]+))?$/,
      );
      if (watchMatch) {
        const currentAccount = await getCurrentAccount();
        if (cancelled) return;
        if (!currentAccount) {
          setActivePlayer(null);
          window.dispatchEvent(
            new CustomEvent("shuhart:open-sign-in", { detail: { nextPath: path } }),
          );
          return;
        }

        const type = watchMatch[1] as MediaType;
        const id = Number(watchMatch[2]);
        const rawSeason = watchMatch[3] ? Number(watchMatch[3]) : undefined;
        const rawEpisode = watchMatch[4] ? Number(watchMatch[4]) : undefined;
        const known = findKnownItem(id, type);
        const requestedMediaType =
          known?.media_type || (type === "tv" ? "tv" : type === "movie" ? "movie" : undefined);

        const current = activePlayerRef.current;
        if (current?.item.id === id && current.item.type === type) {
          const isSeries =
            current.item.media_type === "tv" ||
            current.item.type === "tv" ||
            Boolean(current.item.seasons_count);
          const season = isSeries ? (rawSeason ?? 1) : undefined;
          const episode = isSeries ? (rawEpisode ?? 1) : undefined;
          if (current.season === season && current.episode === episode) return;
        }

        const item =
          (await getMediaDetails(id, type, requestedMediaType, detailRetry > 0)) || known;
        if (cancelled) return;
        if (!item) {
          setActivePlayer(null);
          navigate("/", { replace: true });
          return;
        }
        const isSeries =
          item.media_type === "tv" ||
          item.type === "tv" ||
          Boolean(item.seasons_count) ||
          Boolean(item.seasons?.length);
        const resolvedSeason = isSeries ? (rawSeason ?? 1) : undefined;
        const resolvedEpisode = isSeries ? (rawEpisode ?? 1) : undefined;
        saveWatchHistory(item, resolvedSeason, resolvedEpisode);
        setDetailModalItem(null);
        setActivePlayer({
          item,
          season: resolvedSeason,
          episode: resolvedEpisode,
        });
        return;
      }

      const detailMatch = path.match(
        /^\/(movie|tv|anime)\/(\d+)(?:\/([a-z0-9-]+))?$/,
      );
      if (detailMatch) {
        const type = detailMatch[1] as MediaType;
        const id = Number(detailMatch[2]);
        setDetailRouteError(null);
        setActivePlayer(null);
        if (
          detailModalItemRef.current?.id === id &&
          detailModalItemRef.current.type === type
        ) {
          return;
        }
        const known = findKnownItem(id, type);
        const requestedMediaType =
          known?.media_type || (type === "tv" ? "tv" : type === "movie" ? "movie" : undefined);
        if (requestedMediaType) void loadFranchise(id, requestedMediaType);
        const item =
          (await getMediaDetails(id, type, requestedMediaType)) || known;
        if (cancelled) return;
        if (item && item.id === id && item.type === type) {
          setDetailModalItem(item);
        } else {
          setDetailModalItem(null);
          setDetailRouteError(path);
        }
        return;
      }

      setActivePlayer(null);
      setDetailModalItem(null);

      if (path === "/search") {
        setCurrentCategory("browse");
      } else if (path === "/movies" || path === "/movie") {
        setCurrentCategory("movie");
      } else if (path === "/tv") {
        setCurrentCategory("tv");
      } else if (path === "/anime") {
        setCurrentCategory("anime");
      } else if (path === "/watchlist" || path === "/continue-watching") {
        const currentAccount = await getCurrentAccount();
        if (cancelled) return;
        if (!currentAccount) {
          navigate("/", { replace: true });
          window.dispatchEvent(new CustomEvent("shuhart:open-sign-in"));
          return;
        }
        setCurrentCategory(path === "/watchlist" ? "watchlist" : "continue");
      } else if (path === "/") {
        setCurrentCategory("all");
      }
    };

    void resolveRoute();
    return () => {
      cancelled = true;
    };
  }, [location.pathname, findKnownItem, navigate, detailRetry]);

  // ── Dynamic SEO & Rich Snippet Injection ──────────────────────────────────
  const seoConfig = useMemo(() => {
    if (activePlayer) {
      const { item, season, episode } = activePlayer;
      const releaseYear = item.release_date?.slice(0, 4) || item.year;
      const episodeTag =
        season && episode ? ` (Season ${season}, Episode ${episode})` : "";
      return {
        title: `Streaming ${item.title}${episodeTag}`,
        description: `Watch ${item.title}${releaseYear ? ` (${releaseYear})` : ""} online in full HD on Vi-Play. Adaptive bitrate streaming and multi-language subtitles.`,
        canonicalPath: buildWatchPath(
          item.type,
          item.id,
          season,
          episode,
          item.title,
        ),
        ogImage: item.backdrop_path || item.poster_path,
        ogType: (item.type === "movie"
          ? "video.movie"
          : "video.tv_show") as any,
        schema: {
          "@context": "https://schema.org",
          "@type": item.type === "movie" ? "Movie" : "TVSeries",
          name: item.title,
          description: item.overview,
          image: item.poster_path || item.backdrop_path,
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: item.vote_average,
            bestRating: "10",
            ratingCount: item.vote_count || 100,
          },
        },
      };
    }

    if (detailModalItem) {
      const item = detailModalItem;
      const releaseYear = item.release_date?.slice(0, 4) || item.year;
      return {
        title: `Watch ${item.title}${releaseYear ? ` (${releaseYear})` : ""} Online in HD`,
        description:
          item.overview ||
          `Stream ${item.title} online with Vi-Play. High definition playback with adaptive bitrate and subtitles.`,
        canonicalPath: buildMediaPath(item.type, item.id, item.title),
        ogImage: item.poster_path || item.backdrop_path,
        ogType: (item.type === "movie"
          ? "video.movie"
          : "video.tv_show") as any,
        schema: {
          "@context": "https://schema.org",
          "@type": item.type === "movie" ? "Movie" : "TVSeries",
          name: item.title,
          description: item.overview,
          image: item.poster_path || item.backdrop_path,
          datePublished: item.release_date,
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: item.vote_average,
            bestRating: "10",
            ratingCount: item.vote_count || 100,
          },
        },
      };
    }

    if (searchQuery.trim()) {
      return {
        title: `Search: "${searchQuery}"`,
        description: `Search results for "${searchQuery}" on Vi-Play streaming platform.`,
        canonicalPath: `/?search=${encodeURIComponent(searchQuery.trim())}`,
      };
    }

    switch (currentCategory) {
      case "browse": return { title: "Browse", description: "Browse the SHUHART catalogue.", canonicalPath: "/search" };
      case "movie":
        return {
          title: "Watch Free Movies Online in HD",
          description:
            "Explore top-rated and trending movies on Vi-Play. Stream in 1080p and 4K with adaptive bitrate and multi-language subtitles.",
          canonicalPath: "/movies",
        };
      case "tv":
        return {
          title: "Watch TV Shows & Series Online in HD",
          description:
            "Binge full seasons and trending episodes of your favorite television series on Vi-Play.",
          canonicalPath: "/tv",
        };
      case "anime":
        return {
          title: "Watch Anime Series & Movies Online in HD",
          description:
            "Stream popular Japanese anime series and feature films with original audio and multi-language subtitles on Vi-Play.",
          canonicalPath: "/anime",
        };
      case "watchlist":
        return {
          title: "My Saved Watchlist",
          description:
            "Access your personal bookmarked collection of movies, television series, and anime on Vi-Play.",
          canonicalPath: "/watchlist",
        };
      case "continue":
        return {
          title: "Continue Watching",
          description: "Resume movies, series, and anime you recently watched on SHUHART.",
          canonicalPath: "/continue-watching",
        };
      default:
        return {
          title: "TV",
          description:
            "Vi-Play is a modern edge-powered media streaming platform for Movies, TV Shows, and Anime. Stream in high definition with adaptive bitrate and multi-language subtitles.",
          canonicalPath: "/",
        };
    }
  }, [activePlayer, detailModalItem, searchQuery, currentCategory]);

  useSEO({
    ...seoConfig,
    tabTitle: activePlayer?.item.title || detailModalItem?.title ||
      (searchQuery.trim() ? `Search: ${searchQuery.trim()}` :
        ({ all: "Home", movie: "Cinema", tv: "TV Shows", anime: "Anime", browse: "Browse", watchlist: "Watchlist", continue: "Continue Watching" } as Record<string, string>)[currentCategory] || "Cinema"),
  });

  // ── Handlers ───────────────────────────────────────────────────────────────
  const handleToggleWatchlist = (id: number, item?: MediaItem) => {
    if (!accountStorageKey("watchlist")) { window.dispatchEvent(new CustomEvent("shuhart:open-sign-in")); return; }
    const known =
      item ||
      mediaList.find((entry) => entry.id === id) ||
      topMoviesList.find((entry) => entry.id === id) ||
      topTvList.find((entry) => entry.id === id) ||
      topAnimeList.find((entry) => entry.id === id) ||
      moviesList.find((entry) => entry.id === id) ||
      tvList.find((entry) => entry.id === id) ||
      animeList.find((entry) => entry.id === id) ||
      customShelves.flatMap((shelf) => shelf.items).find((entry) => entry.id === id);
    toggleWatchlist(id, known);
    setWatchlistIds(getWatchlistIds());
  };

  const handleSelectCategory = (cat: NavCategory) => {
    setCurrentCategory(cat);
    setSelectedGenre("All");
    setSearchQuery("");
    setDebouncedQuery("");
    navigate(getCategoryPath(cat));
  };

  const handleOpenDetails = (item: MediaItem) => {
    setSearchQuery("");
    const type =
      item.type === "movie" ? "movie" : item.type === "anime" ? "anime" : "tv";
    navigate(buildMediaPath(type, item.id, item.title));
  };

  const handlePlayMedia = (
    item: MediaItem,
    season?: number,
    episode?: number,
  ) => {
    const isSeries =
      item.media_type === "tv" ||
      item.type === "tv" ||
      Boolean(item.seasons && item.seasons.length > 0) ||
      Boolean(item.seasons_count && item.seasons_count > 0);
    const s = isSeries ? (season ?? 1) : undefined;
    const e = isSeries ? (episode ?? 1) : undefined;
    const nextPath = buildWatchPath(item.type, item.id, s, e, item.title);

    void getCurrentAccount().then((currentAccount) => {
      if (currentAccount) {
        saveWatchHistory(item, s, e);
        const player = { item, season: s, episode: e };
        activePlayerRef.current = player;
        setActivePlayer(player);
        setDetailModalItem(null);
        navigate(nextPath);
        return;
      }

      // Use the same in-page username/password form as the navbar.
      window.dispatchEvent(
        new CustomEvent("shuhart:open-sign-in", { detail: { nextPath } }),
      );
    });
  };

  const handleNavigateEpisode = (newSeason: number, newEpisode: number) => {
    if (activePlayer) {
      saveWatchHistory(activePlayer.item, newSeason, newEpisode);
      navigate(
        `/watch/${activePlayer.item.type}/${activePlayer.item.id}/${newSeason}/${newEpisode}`,
      );
    }
  };

  const handleCloseModal = () => {
    setDetailModalItem(null);
    navigate(getCategoryPath(currentCategory), { replace: true });
  };

  const handleClosePlayer = () => {
    setActivePlayer(null);
    navigate(getCategoryPath(currentCategory), { replace: true });
  };

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animation = pageRef.current?.animate([{opacity: 0.88}, {opacity: 1}], {duration: 220, easing: "ease-out"});
    return () => animation?.cancel();
  }, [location.pathname, currentCategory, Boolean(detailModalItem)]);

  const lightGuestHome = categoryHeroItems.length === 0 && guestHomeAccount === false && currentCategory === "all" && location.pathname === "/" && !searchQuery.trim() && !detailModalItem;

  const lightPersonPage = Boolean(detailModalItem && /^\d{1,12}$/.test(new URLSearchParams(location.search).get("person") || ""));
  const lightGuestMovies = guestHomeAccount === false && currentCategory === "movie" && location.pathname === "/movies" && !searchQuery.trim() && !detailModalItem;

  return (
    <div
      className="min-h-screen text-[#e5e9ed] flex flex-col selection:bg-sky-200 selection:text-[#1d1d1f]"
      style={{ background: (lightGuestHome || lightGuestMovies || lightPersonPage) ? "#FFFFFF" : "var(--page-bg, var(--page-background))" }}
    >
      
      {/* Main Glass Navbar */}
      <Navbar
        lightPersonPage={lightPersonPage && !searchQuery.trim()}
        onAddMovie={privateLibrary ? () => setAddingMovie(true) : undefined}
        currentCategory={currentCategory}
        onSelectCategory={handleSelectCategory}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        catalogue={dropdownCatalogue}
        scoreTitle={searchTitleScore}
        onOpenDetails={handleOpenDetails}
      />

      <div ref={pageRef} className="flex flex-1 flex-col">
      {/* Catalogue or full TMDB title page */}
      {!searchQuery.trim() && /^\/(movie|tv|anime)\/\d+(?:\/|$)/.test(location.pathname) && (!detailModalItem || detailModalItem.id !== Number(location.pathname.split("/")[2]) || detailModalItem.type !== location.pathname.split("/")[1]) ? (
        <div className="flex min-h-[55vh] flex-col items-center justify-center gap-4 text-white/80" role="status">
          {detailRouteError === location.pathname ? <><p>Film information is temporarily unavailable.</p><button type="button" className="rounded-lg border border-white/20 px-5 py-2" onClick={() => setDetailRetry(n => n + 1)}>Retry</button></> : <p>Loading film…</p>}
        </div>
      ) : detailModalItem && !searchQuery.trim() ? (
        <MediaDetailsPage
          item={detailModalItem}
          onClose={handleCloseModal}
          onPlay={handlePlayMedia}
          isWatchlisted={watchlistIds.includes(detailModalItem.id)}
          onToggleWatchlist={handleToggleWatchlist}
        />
      ) : (
      <main
        style={currentCategory === "all" || currentCategory === "movie" ? {width:"var(--catalog-width)"} : undefined}
        className={`shuhart-content-shell flex-1 ${
          currentCategory === "watchlist" || currentCategory === "continue" || currentCategory === "browse" || searchQuery.trim()
            ? "pt-6"
            : "pt-0"
        } pb-12`}
      >
        {privateLibrary && (addingMovie || currentCategory === "all" || currentCategory === "movie" || searchQuery.trim()) && (
          <PrivateMovies query={searchQuery} adding={addingMovie} onDismiss={() => setAddingMovie(false)} />
        )}
        {/* ── Search Results ── */}
        {searchQuery.trim() ? (
          <div className="py-6">
            <MediaGrid
              title={`Search Results for "${searchQuery}"`}
              items={searchResults}
              onPlay={handlePlayMedia}
              onSelectItem={handleOpenDetails}
              watchlistIds={watchlistIds}
              onToggleWatchlist={handleToggleWatchlist}
            />
          </div>
        ) : currentCategory === "browse" ? (
          <div className="py-4">
            <MediaGrid title="Browse" items={mediaList} posterDensity="compact"
              onPlay={handlePlayMedia} onSelectItem={handleOpenDetails}
              watchlistIds={watchlistIds} onToggleWatchlist={handleToggleWatchlist} />
          </div>
        ) : currentCategory === "continue" ? (
          <div className="py-8">
            <ContinueWatchingPage
              onPlay={handlePlayMedia}
              onSelectItem={handleOpenDetails}
              onBack={() => handleSelectCategory("all")}
            />
            <div className="mt-10">
              {mediaList.length > 0 ? (
                <MediaGrid
                  title="Watchlist"
                  icon={<Bookmark className="w-5 h-5" />}
                  items={mediaList}
                  onPlay={handlePlayMedia}
                  onSelectItem={handleOpenDetails}
                  watchlistIds={watchlistIds}
                  onToggleWatchlist={handleToggleWatchlist}
                />
              ) : (
                <section>
                  <h2 className="mb-4 text-2xl font-bold text-[#e5e9ed]">Watchlist</h2>
                  <div className="rounded-2xl border border-[#e5e5ea] bg-[#fafafa] p-10 text-center text-[#6e6e73]">
                    Your Watchlist is empty. Save titles to watch later.
                  </div>
                </section>
              )}
            </div>
          </div>
        ) : currentCategory === "watchlist" ? (
          /* ── Watchlist ── */
          <div className="py-6">
            {mediaList.length === 0 ? (
              <div
                className="py-16 flex flex-col items-center justify-center text-center px-4 rounded-2xl max-w-2xl mx-auto my-8"
                style={{
                  background: "#FAFAFA",
                  border: "1px solid #E5E5EA",
                }}
              >
                <div
                  className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4"
                  style={{
                    background: "rgba(0,168,225,0.10)",
                    border: "1px solid rgba(0,168,225,0.20)",
                  }}
                >
                  <Bookmark
                    className="w-8 h-8"
                    style={{ color: "var(--color-accent)" }}
                  />
                </div>
                <h3 className="text-xl sm:text-2xl font-bold text-[#1d1d1f] mb-2">
                  Your Watchlist is empty
                </h3>
                <p className="text-[#6e6e73] text-sm max-w-sm mb-6">
                  Bookmark your favorite movies, series, and anime to build your
                  personal streaming library.
                </p>
                <button
                  onClick={() => handleSelectCategory("all")}
                  className="px-6 py-2.5 rounded-xl font-semibold text-sm transition cursor-pointer text-white"
                  style={{
                    background: "var(--color-accent)",
                    boxShadow: "0 0 16px var(--color-accent-glow)",
                  }}
                >
                  Explore Trending Content
                </button>
              </div>
            ) : (
              <MediaGrid
                title="My Watchlist"
                icon={
                  <Bookmark
                    className="w-5 h-5 fill-current"
                    style={{ color: "var(--color-accent)" }}
                  />
                }
                items={mediaList}
                onPlay={handlePlayMedia}
                onSelectItem={handleOpenDetails}
                watchlistIds={watchlistIds}
                onToggleWatchlist={handleToggleWatchlist}
              />
            )}
          </div>
        ) : (
          /* ── Standard Browsing ── */
          <>
            {/* Hero Carousel */}
            {categoryHeroItems.length > 0 && (
              <HeroBanner
                items={categoryHeroItems}
                tickerItems={currentCategory === "all" || currentCategory === "movie" ? (customShelves.find(shelf => shelf.key === "topMovies")?.items ?? topMoviesList) : undefined}
                onPlay={handlePlayMedia}
                onOpenDetails={handleOpenDetails}
                watchlistIds={watchlistIds}
                onToggleWatchlist={handleToggleWatchlist}
              />
            )}

            {/* Home shelves */}
            {currentCategory === "all" && (
              <div className={`space-y-0 ${lightGuestHome ? "guest-home-shelves" : ""}`}>
                {lightGuestHome && <style>{`.guest-home-shelves h2 { color: #1d1d1f; } .guest-home-shelves [class*="text-[#99aabb]"], .guest-home-shelves [class*="text-[#aabbcc]"] { color: #55555a; } .guest-home-shelves h3[style*="color"] { color: #1d1d1f !important; }`}</style>}
                {customShelves.filter(shelf => shelf.key !== "topTv").map((shelf) => (
                  <div key={shelf.key}>
                  <MediaRow
                  autoScroll={shelf.key === "topMovies"}
                    key={shelf.key}
                    title={shelf.title}
                    items={shelf.items}
                    onPlay={handlePlayMedia}
                    onSelectItem={handleOpenDetails}
                    watchlistIds={watchlistIds}
                    onToggleWatchlist={handleToggleWatchlist}
                    showRank={shelf.showRank}
                    variant={shelf.variant}
                  />
                  
                  </div>
                ))}


                {!customShelfKeys.has("topMovies") && (
                <>
                <MediaRow
                  autoScroll
                  title="Top 10 Movies"
                  showRank={true}
                  items={topMoviesList}
                  onPlay={handlePlayMedia}
                  onSelectItem={handleOpenDetails}
                  watchlistIds={watchlistIds}
                  onToggleWatchlist={handleToggleWatchlist}
                  onSeeAll={() => handleSelectCategory("movie")}
                />
                
                </>
                )}


                <ShawshankFeature onPlay={handlePlayMedia} onToggle={handleToggleWatchlist} saved={watchlistIds.includes(278)} light={lightGuestHome} />
                {!customShelfKeys.has("topTv") && (
                <MediaRow
                  title="Top 10 TV Shows"
                  autoScroll
                  showRank={true}
                  items={topTvList}
                  onPlay={handlePlayMedia}
                  onSelectItem={handleOpenDetails}
                  watchlistIds={watchlistIds}
                  onToggleWatchlist={handleToggleWatchlist}
                  onSeeAll={() => handleSelectCategory("tv")}
                />

                )}

                <MediaRow
                  title="Popular Movies"
                  variant="poster"
                  subtitle="Blockbusters and acclaimed cinema"
                  icon={<Film className="w-5 h-5 text-sky-400" />}
                  items={curatedPopularMovies}
                  onPlay={handlePlayMedia}
                  onSelectItem={handleOpenDetails}
                  watchlistIds={watchlistIds}
                  onToggleWatchlist={handleToggleWatchlist}
                  
                />
              </div>
            )}

            {currentCategory === "movie" && (
              <div className={lightGuestMovies ? "guest-movies-grid" : undefined}>
                {lightGuestMovies && <style>{`.guest-movies-grid h1, .guest-movies-grid h2 { color: #1d1d1f !important; } .guest-movies-grid [class*="text-[#99aabb]"], .guest-movies-grid [class*="text-[#aabbcc]"] { color: #55555a; }`}</style>}
              <MediaGrid
                title="Great Movies Now"
                horizontal
                icon={<Film className="w-5 h-5 text-sky-400" />}
                items={mediaList}
                onPlay={handlePlayMedia}
                onSelectItem={handleOpenDetails}
                watchlistIds={watchlistIds}
                onToggleWatchlist={handleToggleWatchlist}
                genres={currentGenres}
                selectedGenre={selectedGenre}
                onSelectGenre={setSelectedGenre}
                posterDensity="compact"
              />
              </div>
            )}
            {currentCategory === "tv" && (
              <MediaGrid
                title="TV Series"
                icon={<Tv className="w-5 h-5 text-indigo-400" />}
                items={mediaList}
                onPlay={handlePlayMedia}
                onSelectItem={handleOpenDetails}
                watchlistIds={watchlistIds}
                onToggleWatchlist={handleToggleWatchlist}
                genres={currentGenres}
                selectedGenre={selectedGenre}
                onSelectGenre={setSelectedGenre}
              />
            )}
            {currentCategory === "anime" && (
              <MediaGrid
                title="Anime Series & Movies"
                icon={<Sparkles className="w-5 h-5 text-sky-400" />}
                items={mediaList}
                onPlay={handlePlayMedia}
                onSelectItem={handleOpenDetails}
                watchlistIds={watchlistIds}
                onToggleWatchlist={handleToggleWatchlist}
                genres={currentGenres}
                selectedGenre={selectedGenre}
                onSelectGenre={setSelectedGenre}
              />
            )}
          </>
        )}
      </main>
      )}

      </div>
      <footer className="mt-auto bg-transparent text-[#a1a7b5]" style={{background:"transparent",color:lightPersonPage || lightGuestHome || lightGuestMovies ? "#55555a" : "rgba(255,255,255,.65)"}}>
        <div className="mx-auto flex min-h-[56px] flex-wrap items-center justify-between gap-3 py-3 text-[13px]" style={{width:"var(--catalog-width)",maxWidth:"calc(100vw - 32px)",boxSizing:"border-box"}}>
          <span>Copyright © {new Date().getFullYear()}, ART.</span>
          <button type="button" aria-label="Back to top" title="Back to top" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} className={`flex h-10 w-10 items-center justify-center rounded-full backdrop-blur-md transition-colors ${lightPersonPage || lightGuestHome || lightGuestMovies ? "bg-black/10 hover:bg-black/20 text-[#1d1d1f]" : "bg-white/10 hover:bg-white/20 text-white"}`}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m5 15 7-7 7 7" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </div>
      </footer>
      {/* Player Modal */}
      {activePlayer && (
        <VideoPlayerModal
          key={`${activePlayer.item.id}-${activePlayer.season ?? 0}-${activePlayer.episode ?? 0}`}
          item={activePlayer.item}
          season={activePlayer.season}
          episode={activePlayer.episode}
          onClose={handleClosePlayer}
          onNavigateEpisode={handleNavigateEpisode}
        />
      )}

  
    </div>
  );
}

export default App;
