import { TitleLogo } from "./TitleLogo.tsx";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { fetchCatalogArtwork, readCachedArtwork } from "../services/tmdbImages.ts";
import { createPortal } from "react-dom";
import { Star, Play, Bookmark, Check, LockKeyhole, Plus } from "lucide-react";
import type { MediaItem } from "../types/media.ts";
import { accountStorageKey, isAccountResolved } from "../services/accountAuth.ts";
import { buildMediaPath } from "../utils/slug.ts";

// Reveal decoded posters together on a short, shared frame window.
let activePreviewOwner: object | null = null;
const previewImages = new Map<string, HTMLImageElement>();
function warmPreview(src: string) {
  if (previewImages.has(src)) return;
  const image = new Image();
  image.decoding = "async";
  image.fetchPriority = "low";
  previewImages.set(src, image);
  image.onerror = () => previewImages.delete(src);
  image.src = src;
  void image.decode().catch(() => {});
  if (previewImages.size > 160) {
    const oldest = previewImages.keys().next().value;
    if (oldest !== undefined) previewImages.delete(oldest);
  }
}
const pendingReveals = new Set<() => void>();
let revealTimer: ReturnType<typeof setTimeout> | undefined;
function queueReveal(callback: () => void) {
  pendingReveals.add(callback);
  if (revealTimer !== undefined) return;
  revealTimer = setTimeout(() => {
    revealTimer = undefined;
    const batch = [...pendingReveals];
    pendingReveals.clear();
    requestAnimationFrame(() => batch.forEach(reveal => reveal()));
  }, 24);
}

interface MediaCardProps {
  item: MediaItem;
  onClick: (item: MediaItem) => void;
  onPlay: (item: MediaItem) => void;
  isWatchlisted: boolean;
  onToggleWatchlist: (id: number, item?: MediaItem) => void;
  variant?: "landscape" | "poster" | "editorial";
  rank?: number;
  topMoviesStyle?: boolean;
  mubiCatalog?: boolean;
  mubiPoster?: boolean;
}

export const MediaCard: React.FC<MediaCardProps> = ({
  item,
  onClick,
  onPlay,
  isWatchlisted,
  onToggleWatchlist,
  variant = "landscape",
  rank,
  topMoviesStyle = false,
  mubiCatalog = false,
  mubiPoster = false,
}) => {
  const [signedIn, setSignedIn] = useState<boolean | null>(() => isAccountResolved() ? accountStorageKey("watch") !== null : null);
  useEffect(() => {
    const refresh = () => setSignedIn(isAccountResolved() ? accountStorageKey("watch") !== null : null);
    window.addEventListener("shuhart:library-scope-changed", refresh);
    refresh();
    return () => window.removeEventListener("shuhart:library-scope-changed", refresh);
  }, []);
  const watchIcon = signedIn === null ? <span className="h-4 w-4" aria-hidden="true" /> : signedIn ? <Play className="h-4 w-4 fill-current" aria-hidden="true" /> : <LockKeyhole className="h-4 w-4" aria-hidden="true" />;
  const mediaHref = buildMediaPath(item.type, item.id, item.title);
  const releaseYear = item.release_date?.slice(0, 4) || item.year || "";
  const altText = `${item.title}${releaseYear ? ` (${releaseYear})` : ""}`;

  const [selectedArtwork, setSelectedArtwork] = useState<{poster?: string; artwork?: string}>(() => readCachedArtwork(item) || {});
  const [readyImage, setReadyImage] = useState("");
  const primaryImageRef = useRef<HTMLImageElement>(null);
  const posterSrc = selectedArtwork.poster || item.poster_path;
  const customBackdrop = variant === "landscape" && (item.type === "tv" || item.media_type === "tv") ? ({1398: "https://image.tmdb.org/t/p/original/3ltpFyIfAtGjRMRJdECFoQQCfzx.jpg", 46648: "https://image.tmdb.org/t/p/original/bPLRjO2pcBx0WL73WUPzuNzQ3YN.jpg", 87108: "https://image.tmdb.org/t/p/original/900tHlUYUkp7Ol04XFSoAaEIXcT.jpg", 1920: "https://image.tmdb.org/t/p/original/j5w04XEuFv85N3RIovXBJIHxjSb.jpg", 1396: "https://image.tmdb.org/t/p/original/tsRy63Mu5cu8etL1X7ZLyf7UP1M.jpg", 60059: "https://image.tmdb.org/t/p/original/fIRHZDTnKe0qSZIQ2AwBluCGfxH.jpg", 19885: "https://image.tmdb.org/t/p/original/fr3ygArSBZnUkpJjypL2oYkgxze.jpg", 1399: "https://image.tmdb.org/t/p/original/zZqpAXxVSBtxV9qPBcscfXBcL2w.jpg", 1438: "https://image.tmdb.org/t/p/original/aQTtua5pG490fMfeKgtYg5B853e.jpg", 1405: "https://image.tmdb.org/t/p/original/wHfvEWFmOKdAA9T11VaFxW8DH9t.jpg"} as Record<number, string>)[Number(item.id)] : undefined;
  const backdropSrc = customBackdrop || (mubiCatalog ? item.backdrop_path || selectedArtwork.artwork : selectedArtwork.artwork || item.backdrop_path);
  useEffect(() => {
    const image = primaryImageRef.current;
    if (image?.complete && image.naturalWidth) setReadyImage(image.currentSrc || image.src);
  }, [item.id, posterSrc, backdropSrc]);
  useEffect(() => {
    setSelectedArtwork(readCachedArtwork(item) || {});
    const el = anchorRef.current;
    if (!el) return;
    let active = true;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      setVisible(true);
      const refreshArtwork = () => fetchCatalogArtwork(item).then(async result => {
        if (!active) return;
        const candidate = variant === "landscape" ? (mubiCatalog && item.backdrop_path ? undefined : result.artwork || result.poster) : result.poster;
        const original = variant === "landscape" ? item.backdrop_path || item.poster_path : item.poster_path;
        if (candidate && candidate !== original) {
          const image = new Image();
          image.fetchPriority = "low";
          const widths = variant === "landscape" && (result.artwork || item.backdrop_path) ? [300,780,1280] : [500,780];
          if (candidate.startsWith("https://image.tmdb.org/t/p/")) {
            image.sizes = variant === "landscape" ? "(max-width: 640px) 65vw, 340px" : mubiPoster ? "(max-width: 640px) 50vw, 13vw" : variant === "editorial" ? "(max-width: 640px) 50vw, 310px" : "(max-width: 640px) 50vw, 190px";
            image.srcset = widths.map(w => candidate.replace(/\/t\/p\/[^/]+\//, "/t/p/w" + w + "/") + " " + w + "w").join(", ");
          }
          image.src = candidate;
          try { await image.decode(); } catch { return; }
        }
        if (active) queueReveal(() => { if (active) setSelectedArtwork({poster: result.poster, artwork: result.artwork}); });
      });
      const primary = primaryImageRef.current;
      if (primary && !primary.complete) {
        const refresh = () => { if (active) void refreshArtwork(); };
        primary.addEventListener("load", refresh, { once: true });
        primary.addEventListener("error", refresh, { once: true });
      } else if (active) void refreshArtwork();
    }, {rootMargin: "900px 1000px"});
    observer.observe(el);
    return () => { active = false; observer.disconnect(); };
  }, [item.id, item.type, item.media_type, variant, item.poster_path, item.backdrop_path]);
  
  const previewSource = customBackdrop || item.backdrop_path || backdropSrc || posterSrc;
  const previewSrc = previewSource?.replace(/(https:\/\/image\.tmdb\.org\/t\/p\/)[^/]+\//, "$1w780/");
  useEffect(() => {
    const el = anchorRef.current;
    if (!el || !previewSrc) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        warmPreview(previewSrc);
        observer.disconnect();
      }
    }, { rootMargin: "600px 800px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, [previewSrc]);
  const previewOwner = useRef({});
  const [closing, setClosing] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [visible, setVisible] = useState(false);


  const anchorRef = useRef<HTMLAnchorElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [preview, setPreview] = useState<{ left: number; top: number; width: number } | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const [kpRating, setKpRating] = useState<{rating:number;votes:number|null}|null>(null);
  const [imdbRating, setImdbRating] = useState<{rating:number;votes:number|null}|null>(null);
  const [rtRating, setRtRating] = useState<{critics:number|null;audience:number|null;letterboxd?:number|null;metacritic?:number|null}|null>(null);
  useEffect(() => {
    setRtRating(null);
    setKpRating(null);
    setImdbRating(null);
    if (!preview || !signedIn) return;
    const controller = new AbortController();
    const type = item.type === "tv" || item.media_type === "tv" ? "tv" : "movie";
    fetch("/api/kinopoisk-rating"+"?id="+encodeURIComponent(String(item.id))+"&type="+type,{credentials:"same-origin",signal:controller.signal}).then(r=>r.ok?r.json():null).then(data=>{if(!controller.signal.aborted && typeof data?.rating==="number" && data.rating>0 && data.rating<=10) setKpRating({rating:data.rating,votes:Number.isSafeInteger(data.votes) && data.votes>=0 ? data.votes : null});}).catch(()=>{});
    fetch("/api/rt-rating?id=" + encodeURIComponent(String(item.id)) + "&type=" + type, {credentials:"same-origin",signal:controller.signal,cache:"no-store"})
      .then(async response => response.ok ? await response.json() : null)
      .then(data => { if (!controller.signal.aborted && data?.source === "MDBList") setRtRating(data);; if (!controller.signal.aborted && data?.source === "MDBList" && Number.isFinite(data.rating)) setImdbRating({rating:data.rating,votes:Number.isFinite(data.votes)?data.votes:null}); })
      .catch(() => {});
    return () => controller.abort();
  }, [preview,signedIn,item.id,item.type,item.media_type]);
  useLayoutEffect(() => {
    if (!preview) return;
    const panel = previewRef.current;
    const anchor = anchorRef.current;
    if (!panel || !anchor) return;
    const center = () => {
      const rect = anchor.getBoundingClientRect();
      const naturalHeight = panel.scrollHeight;
      if (variant === "landscape" && rect.top + (rect.height + naturalHeight) / 2 > window.innerHeight - 12) {
        setPreview(null);
        return;
      }
      const preferredTop = variant === "landscape" ? rect.top + (rect.height - naturalHeight) / 2 : rect.top - rect.height * 0.045;
      const top = Math.max(12, Math.min(preferredTop, window.innerHeight - naturalHeight - 12));
      const left = Math.max(12, Math.min(rect.left + (rect.width - panel.offsetWidth) / 2, window.innerWidth - panel.offsetWidth - 12));
      panel.style.top = `${top}px`;
      panel.style.minHeight = variant === "landscape" ? "0px" : `${Math.min(rect.height * 1.15, Math.max(1, window.innerHeight - top - 12))}px`;
      panel.style.maxHeight = `${Math.max(1, window.innerHeight - top - 12)}px`;
      panel.style.left = `${left}px`;
      panel.style.transformOrigin = variant === "landscape" ? "50% 50%" : "50% 0%";
    };
    center();
    const observer = new ResizeObserver(center);
    observer.observe(panel);
    return () => observer.disconnect();
  }, [preview, variant]);
  const clearTimer = () => { if (timer.current !== null) clearTimeout(timer.current); timer.current = null; };
  const close = () => { clearTimer(); setClosing(false); setPreview(null); setExpanded(false); };
  const leave = () => { clearTimer(); timer.current = setTimeout(() => { setExpanded(false); setPreview(null); setClosing(false); }, 100); };
  const announcePreview = () => { activePreviewOwner = previewOwner.current; window.dispatchEvent(new CustomEvent("art:preview-open", { detail: previewOwner.current })); };
  useEffect(() => {
    const dismissOther = (event: Event) => {
      if ((event as CustomEvent).detail === previewOwner.current) return;
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = null;
      setPreview(null); setExpanded(false); setClosing(false);
    };
    window.addEventListener("art:preview-open", dismissOther);
    return () => window.removeEventListener("art:preview-open", dismissOther);
  }, []);
  const enter = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (!event.currentTarget.matches(":hover")) return;
    clearTimer(); setClosing(false);
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    {
      const rect = anchorRef.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(variant === "landscape" ? Math.max(272, rect.width * 1.08) : rect.width * 1.52, window.innerWidth - 24);
      const open = () => {
        if (!anchorRef.current?.matches(":hover")) return;
        if (variant === "landscape") {
          const image = previewSrc ? previewImages.get(previewSrc) : undefined;
          const ratio = image?.naturalWidth && image.naturalHeight ? image.naturalHeight / image.naturalWidth : 9 / 16;
          const estimatedHeight = width * ratio + 48;
          if (rect.top + (rect.height + estimatedHeight) / 2 > window.innerHeight - 12) return;
        }
        announcePreview();
        setPreview({ width, left: Math.max(12, Math.min(rect.left + (rect.width - width) / 2, window.innerWidth - width - 12)), top: Math.max(12, rect.top) });
      };
      open();
    }
  };
  useEffect(() => () => { if (timer.current !== null) clearTimeout(timer.current); }, []);
  useEffect(() => {
    if (!preview && !expanded) return;
    const rail = anchorRef.current?.closest("[data-catalog-rail]");
    rail?.setAttribute("data-preview-open", "true");
    rail?.dispatchEvent(new Event("catalog-preview"));
    const dismiss = () => { setPreview(null); setExpanded(false); };
    const outside = (event: PointerEvent) => { const target = event.target; if (target instanceof Element && !anchorRef.current?.contains(target) && !target.closest("[data-media-preview]")) dismiss(); };
    if (variant !== "landscape") document.addEventListener("pointerdown", outside);
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") dismiss(); };
    window.addEventListener("resize", dismiss);
    window.addEventListener("scroll", dismiss, { passive: true });
    window.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", outside); rail?.removeAttribute("data-preview-open"); rail?.dispatchEvent(new Event("catalog-preview")); window.removeEventListener("resize", dismiss); window.removeEventListener("scroll", dismiss); window.removeEventListener("keydown", key); };
  }, [preview, expanded, variant]);

  return (
    <>
    <style>{`@keyframes catalog-preview-enter { from { opacity: .65; transform: scale(.88); } to { opacity: 1; transform: scale(1); } } .catalog-preview-exit { animation: catalog-preview-enter 120ms ease-in reverse both; pointer-events: none; } .catalog-preview-enter { animation: catalog-preview-enter 160ms cubic-bezier(.2,.75,.25,1) both; } @media (prefers-reduced-motion: reduce) { .catalog-preview-enter, .catalog-preview-exit { animation: none; } }`}</style>
    <a data-expanded-poster={expanded ? "true" : undefined} ref={anchorRef} onMouseEnter={enter} onMouseLeave={leave}
      href={mediaHref}
      aria-label={altText}
      onClick={(e) => {
        // Allow ctrl/cmd click to open in new tab
        if (!e.ctrlKey && !e.metaKey && !e.shiftKey) {
          e.preventDefault();
          if (variant !== "landscape" && !window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
            if (preview) return;
            const rect = anchorRef.current?.getBoundingClientRect();
            if (!rect) return;
            clearTimer(); setClosing(false);
            const width = Math.min(rect.width * 1.52, window.innerWidth - 24);
            announcePreview();
      setPreview({ width, left: Math.max(12, Math.min(rect.left + (rect.width - width) / 2, window.innerWidth - width - 12)), top: Math.max(12, rect.top) });
          } else onClick(item);
        }
      }}
      className="group relative flex flex-col rounded-xl overflow-hidden cursor-pointer transition-[transform,box-shadow,border-color] duration-300 ease-out no-underline text-inherit hover:z-30 focus-within:z-30 hover:shadow-2xl focus-within:shadow-2xl"
      style={{
        background: mubiPoster ? "#333333" : "var(--color-surface)",
        opacity: variant !== "landscape" && preview ? 0 : 1,
        borderRadius: mubiCatalog ? 0 : mubiPoster ? 6 : undefined,
        border: mubiPoster ? "none" : mubiCatalog ? "none" : variant === "landscape" ? "1px solid rgba(0,0,0,0.08)" : "none",
      }}

    >
      {variant !== "landscape" && (
        <div aria-hidden={!expanded} inert={!expanded} className={`absolute inset-0 z-30 overflow-hidden bg-black text-white transition-opacity duration-150 motion-reduce:transition-none ${expanded ? "opacity-100" : "opacity-0 pointer-events-none"}`}>
          {(expanded || closing) && <img decoding="async" src={backdropSrc || posterSrc} alt={altText} className="absolute inset-0 h-full w-full object-cover" />}
          <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/25 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 space-y-2 bg-gradient-to-t from-black/80 to-transparent p-4">
            <h3 className="text-xl font-bold line-clamp-2">{expanded || closing ? <TitleLogo item={item} className="max-h-12 max-w-full" /> : item.title}</h3>
            <div className="flex items-center gap-2">
              <button type="button" onClick={e => { e.preventDefault(); e.stopPropagation(); close(); onPlay(item); }} style={signedIn === false ? { backgroundColor: "#b68a25", color: "#ffffff", opacity: 1, transition: "none" } : undefined} className={signedIn === false ? "inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-full bg-[#b68a25] px-2 text-[12px] font-bold text-white hover:bg-[#b68a25] focus-visible:ring-2 focus-visible:ring-white" : "inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-full bg-[#071b87] px-2 text-[12px] font-medium text-white hover:bg-[#102ca5] focus-visible:ring-2 focus-visible:ring-white"}>{watchIcon} {signedIn === false ? "WATCH NOW" : "WATCH"}</button>
              <button type="button" aria-label="Watchlist" onClick={e => { e.preventDefault(); e.stopPropagation(); onToggleWatchlist(item.id,item); }} className="rounded-full bg-white/25 p-2">{isWatchlisted ? <Check size={18}/> : <Bookmark size={18}/>}</button>
            </div>
            <p className="text-xs text-white/90">★ {item.vote_average.toFixed(1)} · {releaseYear} · {item.genres?.[0]}</p>
          </div>
        </div>
      )}
      {/* Artwork */}
      <div
        className={`relative w-full overflow-hidden ${variant !== "landscape" ? "aspect-[2/3]" : "aspect-video"}`}
        style={{ background: mubiPoster ? "#333333" : "#F5F5F7", ...(mubiPoster ? { flex: "1 1 0", minHeight: 0 } : {}) }}
      >
        {(() => {
          const imageSrc =
            variant === "landscape"
              ? backdropSrc || posterSrc
              : posterSrc;
          return imageSrc ? (
            <img
              ref={primaryImageRef}
              src={imageSrc}
              onLoad={event => {
                const image = event.currentTarget;
                void image.decode().catch(() => {}).then(() => queueReveal(() => {
                  if (primaryImageRef.current === image && image.complete && image.naturalWidth) setReadyImage(imageSrc);
                }));
              }}
              srcSet={imageSrc.startsWith("https://image.tmdb.org/t/p/") ? (variant === "landscape" && backdropSrc ? [300,780,1280] : [500,780]).map(w => imageSrc.replace(/\/t\/p\/[^/]+\//, "/t/p/w" + w + "/") + " " + w + "w").join(", ") : undefined}
              sizes={variant === "landscape" ? "(max-width: 640px) 65vw, 340px" : variant === "editorial" ? "(max-width: 640px) 50vw, 310px" : "(max-width: 640px) 50vw, 190px"}
              onError={
                variant === "landscape"
                  ? (event) => {
                      const image = event.currentTarget;
                      if (
                        posterSrc &&
                        image.dataset.posterFallback !== "true"
                      ) {
                        image.dataset.posterFallback = "true";
                        image.removeAttribute("srcset");
                        image.src = posterSrc;
                      }
                    }
                  : undefined
              }
              alt={altText}
              fetchPriority={mubiCatalog ? "high" : "auto"}
              loading={mubiCatalog || visible ? "eager" : "lazy"}
              decoding="async"
              width={variant !== "landscape" ? 500 : 1280}
              height={variant !== "landscape" ? 750 : 720}
              style={{opacity: mubiCatalog || readyImage ? 1 : 0, transition: mubiCatalog ? "none" : "opacity 80ms ease-out"}}
              className={`h-full w-full object-center ${mubiPoster ? "absolute inset-0 block" : ""} ${variant === "landscape" ? "object-cover transition-transform duration-500 ease-out group-hover:scale-105" : "object-cover"}`}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#f5f5f7] to-[#e8e8ed] px-4 text-center text-sm font-semibold text-[#6e6e73]">
              {item.title}
            </div>
          );
        })()}


        {variant === "poster" && rank !== undefined && (
          <span
            className={`absolute left-3 top-2 z-10 font-display leading-none text-white ${topMoviesStyle ? "text-[40px] font-bold" : "text-[38px] font-extrabold"}`}
            style={{ textShadow: "0 2px 10px rgba(0,0,0,0.65)" }}
          >
            {rank}
          </span>
        )}

        {topMoviesStyle && <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[5] flex h-[48%] flex-col items-center justify-end gap-1 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-3 pb-6 text-center text-white"><TitleLogo item={item} className="max-h-12 max-w-full" />{item.genres?.[0] && <span className="text-[13px] font-medium text-white/75">{item.genres[0]}</span>}</div>}
        {mubiCatalog && <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/85 via-black/35 to-transparent px-4 pb-3 pt-12 text-white"><h3 className="text-base lg:text-xl font-semibold uppercase leading-tight line-clamp-2">{item.title}</h3><p className="text-[11px] lg:text-xs font-semibold uppercase leading-tight">{[item.crew?.find(person => person.job === "Director")?.name, item.production_countries?.[0], releaseYear].filter(Boolean).join(" ")}</p></div>}
        {!topMoviesStyle && !mubiCatalog && !mubiPoster && <span
          className="absolute right-2 top-2 z-10 flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold text-amber-400"
          style={{
            background: "rgba(0,0,0,0.80)",
            backdropFilter: "blur(6px)",
            border: "1px solid rgba(255,255,255,0.08)",
          }}
        >
          <Star className="h-2.5 w-2.5 fill-amber-400" aria-hidden="true" />
          {item.vote_average.toFixed(1)}
        </span>}


        {/* Hover / focus overlay with play + watchlist */}
        {variant === "landscape" && <div
          className={`absolute inset-0 z-20 flex items-center justify-center gap-2.5 opacity-0 transition-opacity duration-300 group-focus-within:opacity-100`}
          style={{
            background: "linear-gradient(to top, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.45) 50%, transparent 100%)",
          }}
        >
          <button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onPlay(item);
            }}
            style={signedIn === false ? { backgroundColor: "#b68a25", color: "#ffffff", opacity: 1, transition: "none" } : undefined} className={signedIn === false ? "inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-full bg-[#b68a25] px-2 text-[12px] font-bold text-white hover:bg-[#b68a25] focus-visible:ring-2 focus-visible:ring-white" : "inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-full bg-[#071b87] px-4 text-[13px] font-medium text-white hover:bg-[#102ca5] focus-visible:ring-2 focus-visible:ring-white"}
            title="Watch"
            aria-label={`Watch ${item.title}`}
          >
            {watchIcon} {signedIn === false ? "WATCH NOW" : "WATCH"}
          </button>

          <button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onToggleWatchlist(item.id, item);
            }}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950"
            style={{
              background: isWatchlisted ? "rgba(0,168,225,0.20)" : "rgba(0,0,0,0.75)",
              backdropFilter: "blur(6px)",
              borderColor: isWatchlisted ? "var(--color-accent)" : "rgba(255,255,255,0.15)",
              color: isWatchlisted ? "#7dd3fc" : "#d4d4d8",
            }}
            title={isWatchlisted ? "Remove from Watchlist" : "Add to Watchlist"}
            aria-label={isWatchlisted ? `Remove ${item.title} from Watchlist` : `Add ${item.title} to Watchlist`}
          >
            {isWatchlisted ? (
              <Check className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Bookmark className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>}
      </div>

    </a>
    {preview && activePreviewOwner === previewOwner.current && createPortal(
      <div ref={previewRef} data-media-preview onMouseEnter={() => { clearTimer(); setClosing(false); }} onMouseLeave={leave}
        className={`fixed z-[60] flex flex-col overflow-hidden rounded-md bg-white text-[#252525] shadow-2xl ${closing ? "catalog-preview-exit" : "catalog-preview-enter"}`}
        style={{ ...preview, maxHeight: "calc(100dvh - 24px)", overflowY: variant === "landscape" ? "hidden" : "auto" }}>
        <a href={mediaHref} onClick={e => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); close(); onClick(item); } }} className="relative block shrink-0 overflow-hidden bg-zinc-900">
          <img src={previewSrc} loading="eager" decoding="async" fetchPriority="high" alt={altText} className="block w-full h-auto object-contain" style={{ width: "100%", height: "auto", aspectRatio: variant === "landscape" ? undefined : "16 / 9", objectFit: variant === "landscape" ? "contain" : "cover", transform: "none" }} />
          {<div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3 pt-8 text-white"><h3 className="text-base font-semibold uppercase leading-tight">{item.title}</h3><p className="text-xs">{[item.crew?.find(person => person.job === "Director")?.name, item.production_countries?.[0], releaseYear].filter(Boolean).join(" ")}</p></div>}
        </a>
        <div className={variant === "landscape" ? "shrink-0 px-3 py-1.5" : "flex-1 space-y-2 p-3"}>
          <div className={`flex flex-nowrap items-center justify-start gap-1`}>
            <button type="button" onClick={() => { close(); onPlay(item); }} style={signedIn === false ? { backgroundColor: "#b68a25", color: "#ffffff", opacity: 1, transition: "none" } : undefined} className={signedIn === false ? "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#b68a25] px-[10px] text-[12px] font-bold text-white hover:bg-[#b68a25] focus-visible:ring-2 focus-visible:ring-white" : "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#071b87] px-2 text-[12px] font-medium text-white hover:bg-[#102ca5] focus-visible:ring-2 focus-visible:ring-white"}>{watchIcon} {signedIn === false ? "WATCH NOW" : "WATCH"}</button>
            <button type="button" aria-label={isWatchlisted ? "Remove from Watchlist" : "Add to Watchlist"} onClick={() => onToggleWatchlist(item.id, item)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-zinc-700 hover:bg-zinc-100">{isWatchlisted ? <Check size={16}/> : <Plus size={16}/>}</button>
            {variant === "landscape" && imdbRating && <div className="ml-1 flex shrink-0 items-center gap-0.5 rounded-full bg-transparent px-1 py-1 text-black" title="IMDb rating and votes">
              <Star size={12} fill="#f5c518" stroke="#f5c518" aria-hidden="true"/>
                <span className="inline-flex items-center gap-1 whitespace-nowrap text-[12px] font-normal">{imdbRating.rating.toFixed(1)} {imdbRating.votes != null && <span>({new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:1}).format(imdbRating.votes)})</span>}</span>
            </div>}
            {variant === "landscape" && rtRating && rtRating.critics !== null && <span className="ml-1 inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap text-[11px] font-medium text-black" title="Rotten Tomatoes Tomatometer">{rtRating.critics >= 60 ? "🍅" : "✳️"} {rtRating.critics}%</span>}
            {variant === "landscape" && rtRating?.letterboxd != null && <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap" title="Letterboxd rating"><span aria-hidden="true" className="inline-flex gap-[1px]"><span className="h-2 w-2 rounded-full bg-[#ff8000]"/><span className="h-2 w-2 rounded-full bg-[#00e054]"/><span className="h-2 w-2 rounded-full bg-[#40bcf4]"/></span>{rtRating.letterboxd.toFixed(1)}/5</span>}
            {variant === "landscape" && rtRating?.metacritic != null && <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap" title="Metacritic"><span className="rounded-sm px-1 py-0.5 text-[10px] font-bold leading-none" style={{backgroundColor:rtRating.metacritic>=61?"#66cc33":rtRating.metacritic>=40?"#ffcc33":"#ff0000",color:"#111"}}>{rtRating.metacritic}</span><span>Metacritic</span></span>}
            {variant === "landscape" && kpRating != null && <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap" title="Kinopoisk"><span className="font-bold text-[#ff6600]">КП</span>{kpRating.rating.toFixed(1)} {kpRating.votes != null && <span className="font-normal">({new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:1}).format(kpRating.votes)})</span>}</span>}
          </div>
          {variant !== "landscape" && <div className={`flex flex-wrap items-center gap-2 text-xs text-zinc-600 `}>
            <span className="text-amber-400">★ {item.vote_average.toFixed(1)}</span>
            {releaseYear && <span>{releaseYear}</span>}
            {item.runtime ? <span>{Math.floor(item.runtime / 60)}h {item.runtime % 60}m</span> : null}
            {item.certification && <span>{item.certification}</span>}
            {item.genres?.[0] && <span>{item.genres[0]}</span>}
            {imdbRating && <div className="flex shrink-0 items-center gap-0.5 rounded-full bg-transparent px-1 py-1 text-black" title="IMDb rating and votes">
              <Star size={12} fill="#f5c518" stroke="#f5c518" aria-hidden="true"/>
                <span className="inline-flex items-center gap-1 whitespace-nowrap text-[12px] font-normal">{imdbRating.rating.toFixed(1)} {imdbRating.votes != null && <span>({new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:1}).format(imdbRating.votes)})</span>}</span>
            </div>}
            {rtRating && rtRating.critics !== null && <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap text-[11px] font-medium text-black" title="Rotten Tomatoes Tomatometer">{rtRating.critics >= 60 ? "🍅" : "✳️"} {rtRating.critics}%</span>}
            {rtRating?.letterboxd != null && <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap" title="Letterboxd rating"><span aria-hidden="true" className="inline-flex gap-[1px]"><span className="h-2 w-2 rounded-full bg-[#ff8000]"/><span className="h-2 w-2 rounded-full bg-[#00e054]"/><span className="h-2 w-2 rounded-full bg-[#40bcf4]"/></span>{rtRating.letterboxd.toFixed(1)}/5</span>}
            {rtRating?.metacritic != null && <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap" title="Metacritic"><span className="rounded-sm px-1 py-0.5 text-[10px] font-bold leading-none" style={{backgroundColor:rtRating.metacritic>=61?"#66cc33":rtRating.metacritic>=40?"#ffcc33":"#ff0000",color:"#111"}}>{rtRating.metacritic}</span><span>Metacritic</span></span>}
            {kpRating != null && <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap" title="Kinopoisk"><span className="font-bold text-[#ff6600]">КП</span>{kpRating.rating.toFixed(1)} {kpRating.votes != null && <span className="font-normal">({new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:1}).format(kpRating.votes)})</span>}</span>}
          </div>}
          {variant !== "landscape" && item.overview && <p className="line-clamp-5 text-[13px] leading-relaxed text-zinc-700">{item.overview}</p>}
        </div>
      </div>, document.body
    )}
    </>
  );
};
