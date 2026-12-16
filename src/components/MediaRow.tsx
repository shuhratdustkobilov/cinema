import { useRef, useState, useEffect } from "react";
import { ChevronRight } from "lucide-react";
import type { MediaItem } from "../types/media.ts";
import { MediaCard } from "./MediaCard.tsx";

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
  const mubiPoster = !isTopMovies && variant !== "landscape";
  const ranked = showRank || isTopMovies;
  const floatingRank = isTopMovies && !heroRail;
  const cardVariant = floatingRank ? "poster" : isTopMovies ? "landscape" : variant;
  const rowRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const animationRef = useRef<Animation | null>(null);
  const [loopEnabled, setLoopEnabled] = useState(false);
  useEffect(() => {
    const el = rowRef.current;
    if (!el || (!isTopMovies && (!autoScroll || variant === "landscape"))) { setLoopEnabled(false); return; }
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
  }, [autoScroll, items, variant, isTopMovies]);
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
      animation.currentTime = previous;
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

  return (
    <section className="mb-5 border-b border-white/[0.06] pb-5 animate-slideUp" style={{ width: "min(var(--catalog-width, 78vw), 1600px)", marginInline: "calc((100% - min(var(--catalog-width, 78vw), 1600px)) / 2)" }}>
      <style>{`
        [data-catalog-rail] .poster-expand-slot { width: var(--poster-width); transition: width 160ms cubic-bezier(.2,.75,.25,1); }
        [data-catalog-rail] .poster-expand-slot:has([data-expanded-poster="true"]) { width: calc(var(--poster-width) * var(--poster-expand-ratio)); }
        [data-catalog-rail] .poster-expand-slot a { height: calc(var(--poster-width) * var(--poster-height-ratio)); }
        @media (prefers-reduced-motion: reduce) { [data-catalog-rail] .poster-expand-slot { transition: none; } }
      `}</style>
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
            <h2 className={`text-[21px] sm:text-[22px] font-bold tracking-[-0.035em] text-[#e5e9ed]`}>
              {title}
            </h2>
            {ranked && onSeeAll && (
              <button
                onClick={onSeeAll}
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
      <div className="group/rail relative" style={isTopMovies ? { width: "100%", marginInline: "0", ...(floatingRank ? {background:"#111620"} : {}) } : undefined}>
        <div
          ref={rowRef}
          data-catalog-rail
          style={autoScroll || isTopMovies || mubiPoster ? { containerType: "inline-size" } : undefined}
          className={`pb-1 pt-1 scrollbar-none ${loopEnabled ? "overflow-hidden" : "overflow-x-auto snap-x snap-mandatory"}`}
        >
        <div ref={trackRef} className={`relative flex w-max items-stretch ${heroRail ? "gap-4" : isTopMovies ? "gap-4" : mubiPoster ? "gap-[10px]" : ranked ? "gap-3 sm:gap-4" : "gap-4 sm:gap-5"}`} style={isTopMovies ? { paddingInline: heroRail ? "0" : loopEnabled ? "0" : "10vw", willChange: loopEnabled ? "transform" : undefined } : loopEnabled ? { willChange: "transform" } : undefined}>
        {(loopEnabled ? [...items, ...items] : items).map((item, index) => (
          <div
            key={`${item.type}-${item.id}-${index}`}
            className={`relative shrink-0 snap-start hover:z-30 focus-within:z-30 ${cardVariant !== "landscape" && !floatingRank ? "poster-expand-slot" : ""} ${
              floatingRank ? "w-[max(190px,calc((100cqw_-_48px)/4))]" : cardVariant === "landscape"
                ? (heroRail ? "w-[max(160px,calc((100cqw_-_64px)/5))]" : isTopMovies ? "w-[max(300px,calc((100cqw_-_48px)/3))]" : "w-[240px] sm:w-[260px] md:w-[280px] lg:w-[300px] 2xl:w-[320px]")
                : ""
            }`}
            style={
              mubiPoster
                ? { "--poster-width": "max(100px, calc((100cqw - 70px) / 8))", "--poster-expand-ratio": 2.666667, "--poster-height-ratio": 1.5 } as React.CSSProperties
                : undefined
            }
          >
            <div style={isTopMovies ? undefined : {display:"contents"}} className={floatingRank ? "relative flex items-center justify-end py-2" : heroRail ? "block" : isTopMovies ? "flex items-center gap-3 px-2" : undefined}>
            {floatingRank && <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 flex w-[48%] items-center justify-center font-bold leading-none" style={{fontSize:"clamp(72px, 10cqw, 170px)", color:"transparent", WebkitTextStroke:"1.5px #ddd6fe", background:"radial-gradient(ellipse at center, rgba(112,72,255,.48), transparent 70%)"}}>{index % items.length + 1}</span>}
            <div style={isTopMovies ? undefined : {display:"contents"}} className={floatingRank ? "relative w-[62%] shrink-0 overflow-hidden rounded-sm aspect-[2/3] [&>a]:h-full" : heroRail ? "w-full overflow-hidden rounded-xl" : isTopMovies ? "w-[50%] shrink-0 overflow-hidden rounded-lg" : undefined}>
            <MediaCard
              item={item}
              onPlay={onPlay}
              onClick={onSelectItem}
              isWatchlisted={watchlistIds.includes(item.id)}
              onToggleWatchlist={onToggleWatchlist}
              variant={cardVariant}
              mubiPoster={mubiPoster || floatingRank}
              mubiCatalog={isTopMovies && !floatingRank}
              rank={ranked && !isTopMovies ? (index % items.length) + 1 : undefined}
            />
            </div>
            {isTopMovies && !heroRail && !floatingRank && <div className="min-w-0 flex-1 pr-2">
              <p className="mb-1 text-xs uppercase text-[#99aabb]">{item.genres?.[0]}</p>
              <h3 className="mb-1 text-base font-semibold leading-tight" style={{color:"#e5e9ed"}}>{item.title}</h3>
              <p className="line-clamp-3 text-xs leading-relaxed text-[#aabbcc]">{item.overview}</p>
            </div>}
            </div>

          </div>
        ))}
        </div>
        </div>

        {!isTopMovies && <div className="pointer-events-none absolute inset-y-0 z-20 hidden md:flex items-center justify-between -left-8 -right-8">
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
