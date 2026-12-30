import { useRef, useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { ChevronRight, X } from "lucide-react";
import type { MediaItem } from "../types/media.ts";
import { MediaCard } from "./MediaCard.tsx";

const homePoster = (item: MediaItem) => Number(item.id) === 389 && item.type !== "tv" && item.media_type !== "tv" ? "https://image.tmdb.org/t/p/original/w4bTBXcqXc2TUyS5Fc4h67uWbPn.jpg" : undefined;

interface MediaRowProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  items: MediaItem[];
  onPlay: (item: MediaItem) => void;
  onSelectItem: (item: MediaItem) => void;
  watchlistIds: number[];
  onToggleWatchlist: (id: number, item?: MediaItem) => void;
  showRank?: boolean;
  variant?: "landscape" | "poster" | "editorial";
  onSeeAll?: () => void;
  autoScroll?: boolean;
  heroRail?: boolean;
}

export const MediaRow: React.FC<MediaRowProps> = ({
  title,
  subtitle,
  icon,
  items,
  onPlay,
  onSelectItem,
  watchlistIds,
  onToggleWatchlist,
  showRank = false,
  variant = showRank ? "poster" : "landscape",
  onSeeAll,
  autoScroll = false,
  heroRail = false,
}) => {
  const isTopMovies = title.trim().toLowerCase() === "top 10 movies";
  const isTopTv = title === "Top 10 TV Shows";
  const mubiPoster = !isTopMovies && !isTopTv && variant !== "landscape";
  const ranked = showRank || isTopMovies;
  const cardVariant = isTopMovies || isTopTv ? "landscape" : variant;
  const [topTvOpen, setTopTvOpen] = useState(false);
  useEffect(() => {
    if (!topTvOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setTopTvOpen(false); };
    window.addEventListener("keydown", close);
    return () => { document.body.style.overflow = previous; window.removeEventListener("keydown", close); };
  }, [topTvOpen]);
  const rowRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const animationRef = useRef<Animation | null>(null);
  const [loopEnabled, setLoopEnabled] = useState(false);
  useEffect(() => {
    const el = rowRef.current;
    if (!el || (!isTopMovies && (!autoScroll || (variant === "landscape" && !isTopTv)))) { setLoopEnabled(false); return; }
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const measure = () => {
      const last = trackRef.current?.children[items.length - 1] as HTMLElement | undefined;
      const first = trackRef.current?.children[0] as HTMLElement | undefined;
      setLoopEnabled(!motion.matches && !!last && !!first &&
        last.offsetLeft + last.offsetWidth - first.offsetLeft > el.clientWidth);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    motion.addEventListener("change", measure);
    return () => { observer.disconnect(); motion.removeEventListener("change", measure); };
  }, [autoScroll, items, variant, isTopMovies, isTopTv]);
  useEffect(() => {
    const el = rowRef.current;
    const track = trackRef.current;
    if (!el || !track || !loopEnabled) return;
    let animation: Animation | null = null;
    let visible = false;
    const sync = () => {
      if (!animation) return;
      if (el.hasAttribute("data-preview-open") || !visible || document.hidden || el.matches(":hover") || el.contains(document.activeElement)) animation.pause();
      else animation.play();
    };
    const measure = () => {
      const first = track.children[0] as HTMLElement | undefined;
      const copy = track.children[items.length] as HTMLElement | undefined;
      if (!first || !copy) return;
      const distance = copy.offsetLeft - first.offsetLeft;
      if (distance <= 0) return;
      if (el.hasAttribute("data-preview-open")) return;
      if (animation && Number(animation.effect?.getTiming().duration) === distance / 35 * 1000) return;
      const previous = Number(animation?.currentTime ?? 0);
      animation?.cancel();
      animation = track.animate(
        [{ transform: "translate3d(0,0,0)" }, { transform: `translate3d(-${distance}px,0,0)` }],
        { duration: distance / 35 * 1000, iterations: Infinity, easing: "linear" }
      );
      animation.currentTime = previous || (isTopMovies ? el.clientWidth * 0.1 / 35 * 1000 : 0);
      animationRef.current = animation;
      sync();
    };
    const observer = new IntersectionObserver(entries => { visible = entries[0]?.isIntersecting ?? false; sync(); });
    observer.observe(el);
    const resize = new ResizeObserver(measure);
    resize.observe(track);
    measure();
    for (const event of ["mouseenter", "mouseleave", "focusin", "focusout", "catalog-preview"]) el.addEventListener(event, sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      animation?.cancel();
      animationRef.current = null;
      observer.disconnect();
      resize.disconnect();
      for (const event of ["mouseenter", "mouseleave", "focusin", "focusout", "catalog-preview"]) el.removeEventListener(event, sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [loopEnabled, items.length, isTopMovies]);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const checkScroll = () => {
    if (!rowRef.current) return;
    const { scrollLeft, scrollWidth, clientWidth } = rowRef.current;
    setCanScrollLeft(scrollLeft > 10);
    setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 10);
  };

  useEffect(() => {
    const el = rowRef.current;
    if (isTopMovies && el) el.scrollLeft = 0;
    checkScroll();
    if (el) {
      el.addEventListener("scroll", checkScroll, { passive: true });
      window.addEventListener("resize", checkScroll);
    }
    return () => {
      if (el) el.removeEventListener("scroll", checkScroll);
      window.removeEventListener("resize", checkScroll);
    };
  }, [items, isTopMovies]);

  const scroll = (direction: "left" | "right") => {
    if (!rowRef.current) return;
    if (loopEnabled && animationRef.current) {
      const animation = animationRef.current;
      const duration = Number(animation.effect?.getTiming().duration ?? 0);
      if (duration > 0) animation.currentTime = ((Number(animation.currentTime ?? 0) + (direction === "left" ? -1 : 1) * rowRef.current.clientWidth * 0.75 / 35 * 1000) % duration + duration) % duration;
      return;
    }
    const amount =
      direction === "left"
        ? -rowRef.current.clientWidth * 0.75
        : rowRef.current.clientWidth * 0.75;
    rowRef.current.scrollBy({ left: amount, behavior: "smooth" });
  };

  if (items.length === 0) return null;
 
  if (title === "Popular Movies") return (
    <section className="popular-movies-grid mx-auto mb-8 pb-5" style={{width:"min(var(--catalog-width), calc(100vw - 32px))"}}>
      <style>{`
        .popular-movies-grid .popular-layout { display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); gap:32px 18px; }
        .popular-movies-grid .popular-intro { grid-column:span 2; }
        .popular-movies-grid .popular-art { aspect-ratio:2/3; display:flex; flex-direction:column; position:relative; }
        .popular-movies-grid .popular-art > a { flex:1; min-height:0; height:100%; border-radius:6px !important; overflow:hidden; }
        @media(max-width:900px){ .popular-movies-grid .popular-layout {grid-template-columns:repeat(4,minmax(0,1fr)); gap:20px 12px;} }
        @media(max-width:540px){ .popular-movies-grid .popular-layout {grid-template-columns:repeat(2,minmax(0,1fr));} }
      `}</style>
      <div className="popular-layout">
        <div className="popular-intro flex flex-col items-center justify-center text-center">
          
          <h2 className="art-editorial-heading text-2xl font-semibold leading-tight sm:text-3xl">Popular Movies<br/>to Watch Now</h2>
          {onSeeAll && <button type="button" onClick={onSeeAll} className="mt-6 flex items-center gap-1 border-t border-current/20 pt-2 text-left text-xs opacity-75">VIEW ALL <ChevronRight size={14}/></button>}
        </div>
        {items.slice(0,12).map(item => (
          <div key={`${item.type}-${item.id}`} className="relative min-w-0 hover:z-30 focus-within:z-30">
            <div className="popular-art">
              <MediaCard item={item} posterOverride={homePoster(item)} onPlay={onPlay} onClick={onSelectItem} isWatchlisted={watchlistIds.includes(item.id)} onToggleWatchlist={onToggleWatchlist} variant="poster" mubiPoster />
            </div>
          </div>
        ))}
      </div>
    </section>
  );


  return (
    <section className="mb-5 border-b border-white/[0.06] pb-5 animate-slideUp" style={{ width: "min(var(--catalog-width), calc(100vw - 32px))", marginInline: "calc((100% - min(var(--catalog-width), calc(100vw - 32px))) / 2)" }}>
      <style>{`
        [data-catalog-rail] .poster-expand-slot { width: var(--poster-width); transition: width 160ms cubic-bezier(.2,.75,.25,1); }
        [data-catalog-rail] .poster-expand-slot:has([data-expanded-poster="true"]) { width: calc(var(--poster-width) * var(--poster-expand-ratio)); }
        [data-catalog-rail] .poster-expand-slot a { height: calc(var(--poster-width) * var(--poster-height-ratio)); }
        @media (prefers-reduced-motion: reduce) { [data-catalog-rail] .poster-expand-slot { transition: none; } }
      `}</style>
      {isTopTv && topTvOpen && createPortal(
        <div role="dialog" aria-modal="true" aria-label="Top 10 TV Shows" className="fixed inset-0 z-[9999] overflow-y-auto bg-[#101010] text-white">
          <div className="pointer-events-none fixed inset-0 opacity-30 blur-[90px] scale-110" style={{backgroundImage: `url("${items[0]?.backdrop_path || items[0]?.poster_path}")`, backgroundSize:"cover", backgroundPosition:"center"}} />
          <div className="relative mx-auto max-w-[1200px] px-5 py-8 sm:px-8">
            <button autoFocus type="button" aria-label="Close Top 10 TV Shows" onClick={() => setTopTvOpen(false)} className="mb-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"><X size={22}/></button>
            <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5 lg:gap-x-6">
              {items.slice(0,10).map((item,index) => (
                <button type="button" key={item.id} onClick={() => { setTopTvOpen(false); onSelectItem(item); }} className="relative aspect-[2/3] art-portrait-frame overflow-hidden bg-zinc-800 text-left focus-visible:outline focus-visible:outline-2">
                  <img src={item.poster_path || item.backdrop_path} alt={item.title} className="absolute inset-0 h-full w-full object-cover" />
                  <span className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-black/20"/>
                  <span className="absolute left-1 top-0 text-5xl font-bold leading-none text-white drop-shadow-lg sm:text-6xl">{index+1}</span>
                  <span className="absolute inset-x-3 bottom-3 text-white"><span className="block text-[14px] font-medium leading-tight">{item.title}</span><span className="block text-[13px] font-normal opacity-80">{item.genres?.[0]}</span></span>
                </button>
              ))}
            </div>
          </div>
        </div>, document.body)}
      {/* Row Header */}
      {!isTopMovies && <div className="flex items-center justify-between gap-4 mb-2">
        <div className="flex items-baseline gap-3">
          <div className="flex items-center gap-2.5">
            {/* Red left-accent bar */}
            {!ranked && (
              <div
                className="w-1 h-6 rounded-full flex-shrink-0"
                style={{ background: "var(--color-accent)" }}
              />
            )}
            {icon && <div className="text-[#99aabb] shrink-0">{icon}</div>}
            <h2 className={`art-editorial-heading text-[21px] sm:text-[22px] font-bold tracking-[-0.035em] text-[#e5e9ed]`}>
              {title}
            </h2>
            {ranked && (onSeeAll || isTopTv) && (
              <button
                onClick={isTopTv ? () => setTopTvOpen(true) : onSeeAll}
                className="group/btn -ml-1 flex items-center text-[#86868b] transition-colors hover:text-[#e5e9ed]"
                aria-label={`See all ${title}`}
              >
                <ChevronRight className="h-5 w-5 transition-transform group-hover/btn:translate-x-0.5" aria-hidden="true" />
              </button>
            )}
          </div>
          {subtitle && (
            <span className="hidden sm:inline-block text-xs font-medium text-[#99aabb]">
              {subtitle}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          {onSeeAll && !ranked && (
            <button
              onClick={onSeeAll}
              className="flex items-center gap-1.5 text-xs font-semibold transition-colors group/btn cursor-pointer"
              style={{ color: "var(--color-accent)" }}
            >
              <ChevronRight className="h-5 w-5 text-[#86868b] transition-transform group-hover/btn:translate-x-0.5" aria-hidden="true" />
            </button>
          )}


        </div>
      </div>}

      {/* Apple TV-style side navigation */}
      <div className="group/rail relative" style={isTopMovies ? { width: "100%", marginInline: "0" } : undefined}>
        <div
          ref={rowRef}
          data-catalog-rail
          style={autoScroll || isTopMovies || mubiPoster ? { containerType: "inline-size" } : undefined}
          className={`pb-1 pt-1 scrollbar-none ${loopEnabled ? "overflow-hidden" : "overflow-x-auto snap-x snap-mandatory"}`}
        >
        <div ref={trackRef} className={`relative flex w-max items-stretch ${isTopTv ? "gap-3" : heroRail ? "gap-4" : isTopMovies ? "gap-4" : mubiPoster ? "gap-[10px]" : ranked ? "gap-3 sm:gap-4" : "gap-4 sm:gap-5"}`} style={isTopMovies ? { paddingInline: heroRail ? "0" : loopEnabled ? "0" : "10vw", willChange: loopEnabled ? "transform" : undefined } : loopEnabled ? { willChange: "transform" } : undefined}>
        {(loopEnabled ? [...items, ...items] : items).map((item, index) => (
          <div
            key={`${item.type}-${item.id}-${index}`}
            className={`relative shrink-0 snap-start hover:z-30 focus-within:z-30 ${cardVariant !== "landscape" ? "poster-expand-slot" : ""} ${
              cardVariant === "landscape"
                ? (isTopTv ? "w-[max(200px,calc((100cqw_-_36px)/4))]" : heroRail ? "w-[max(160px,calc((100cqw_-_64px)/5))]" : isTopMovies ? "w-[max(300px,calc((100cqw_-_48px)/3))]" : "w-[240px] sm:w-[260px] md:w-[280px] lg:w-[300px] 2xl:w-[320px]")
                : ""
            }`}
            style={
              mubiPoster
                ? { "--poster-width": title === "Top 10 TV Shows" ? "max(100px, calc((100cqw - 60px) / 7))" : "max(100px, calc((100cqw - 70px) / 8))", "--poster-expand-ratio": 2.666667, "--poster-height-ratio": title === "Top 10 TV Shows" ? 1 : 1.5 } as React.CSSProperties
                : undefined
            }
          >
            <div style={isTopMovies ? undefined : {display:"contents"}} className={heroRail ? "block" : isTopMovies ? "flex items-center gap-3 px-2" : undefined}>
            <div style={isTopMovies ? undefined : {display:"contents"}} className={heroRail ? "w-full overflow-hidden rounded-xl" : isTopMovies ? "w-[50%] shrink-0 overflow-hidden rounded-lg" : undefined}>
            <MediaCard
              item={item}
              posterOverride={homePoster(item)}
              onPlay={onPlay}
              onClick={onSelectItem}
              isWatchlisted={watchlistIds.includes(item.id)}
              onToggleWatchlist={onToggleWatchlist}
              variant={cardVariant}
              mubiPoster={mubiPoster}
              mubiCatalog={isTopMovies}
              rank={ranked && !isTopMovies ? (index % items.length) + 1 : undefined}
            />
            </div>
            {isTopMovies && !heroRail && <div className="min-w-0 flex-1 pr-2">
              <p className="mb-1 text-[13px] font-normal text-[#99aabb]">{item.genres?.[0]}</p>
              <h3 className="mb-1 text-[14px] font-medium leading-tight" style={{color:"#e5e9ed"}}>{item.title}</h3>
              <p className="line-clamp-3 text-xs leading-relaxed text-[#aabbcc]">{item.overview}</p>
            </div>}
            </div>

          </div>
        ))}
        </div>
        </div>

        {!isTopMovies && !isTopTv && <div className="pointer-events-none absolute inset-y-0 z-20 hidden md:flex items-center justify-between -left-8 -right-8">
          <button
            type="button"
            onClick={() => scroll("left")}
            disabled={!loopEnabled && !canScrollLeft}
            aria-label={`Scroll ${title} left`}
            className={`pointer-events-auto flex h-16 w-7 items-center justify-center rounded-lg text-[#99aabb] transition-colors duration-200 ${
              (loopEnabled || canScrollLeft)
                ? "bg-transparent hover:text-[#dde5ed] focus-visible:outline focus-visible:outline-2"
                : "invisible opacity-0"
            }`}
          >
            <svg width="14" height="32" viewBox="0 0 14 32" fill="none" aria-hidden="true"><path d="M10 3 L4 16 L10 29" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          <button
            type="button"
            onClick={() => scroll("right")}
            disabled={!loopEnabled && !canScrollRight}
            aria-label={`Scroll ${title} right`}
            className={`pointer-events-auto flex h-16 w-7 items-center justify-center rounded-lg text-[#99aabb] transition-colors duration-200 ${
              (loopEnabled || canScrollRight)
                ? "bg-transparent hover:text-[#dde5ed] focus-visible:outline focus-visible:outline-2"
                : "invisible opacity-0"
            }`}
          >
            <svg width="14" height="32" viewBox="0 0 14 32" fill="none" aria-hidden="true"><path d="M4 3 L10 16 L4 29" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </div>}
      </div>
    </section>
  );
};
