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
}) => {
  const rowRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const animationRef = useRef<Animation | null>(null);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const [loopEnabled, setLoopEnabled] = useState(false);
  useEffect(() => {
    const el = rowRef.current;
    if (!el || !autoScroll || variant === "landscape") { setLoopEnabled(false); return; }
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
  }, [autoScroll, items, variant]);
  useEffect(() => {
    const el = rowRef.current;
    const track = trackRef.current;
    if (!el || !track || !loopEnabled) return;
    let animation: Animation | null = null;
    let visible = false;
    const sync = () => {
      if (!animation) return;
      if (pausedRef.current || el.hasAttribute("data-preview-open") || !visible || document.hidden || el.matches(":hover") || el.contains(document.activeElement)) animation.pause();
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
  }, [loopEnabled, items.length]);
  useEffect(() => {
    pausedRef.current = paused;
    const animation = animationRef.current;
    if (!animation) return;
    if (paused) animation.pause();
    else if (!rowRef.current?.matches(":hover") && !rowRef.current?.hasAttribute("data-preview-open") && !document.hidden) animation.play();
  }, [paused]);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const checkScroll = () => {
    if (!rowRef.current) return;
    const { scrollLeft, scrollWidth, clientWidth } = rowRef.current;
    setCanScrollLeft(scrollLeft > 10);
    setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 10);
  };

  useEffect(() => {
    checkScroll();
    const el = rowRef.current;
    if (el) {
      el.addEventListener("scroll", checkScroll, { passive: true });
      window.addEventListener("resize", checkScroll);
    }
    return () => {
      if (el) el.removeEventListener("scroll", checkScroll);
      window.removeEventListener("resize", checkScroll);
    };
  }, [items]);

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
    <section className={`${showRank ? "mb-12" : "mb-20"} animate-slideUp`}>
      <style>{`
        [data-catalog-rail] .poster-expand-slot { width: var(--poster-width); transition: width 160ms cubic-bezier(.2,.75,.25,1); }
        [data-catalog-rail] .poster-expand-slot:has([data-expanded-poster="true"]) { width: calc(var(--poster-width) * var(--poster-expand-ratio)); }
        [data-catalog-rail] .poster-expand-slot > a { height: calc(var(--poster-width) * var(--poster-height-ratio)); }
        @media (prefers-reduced-motion: reduce) { [data-catalog-rail] .poster-expand-slot { transition: none; } }
      `}</style>
      {/* Row Header */}
      <div className="flex items-center justify-between gap-4 mb-4 px-1">
        <div className="flex items-baseline gap-3">
          <div className="flex items-center gap-2.5">
            {/* Red left-accent bar */}
            {!showRank && (
              <div
                className="w-1 h-6 rounded-full flex-shrink-0"
                style={{ background: "var(--color-accent)" }}
              />
            )}
            {icon && <div className="text-[#6e6e73] shrink-0">{icon}</div>}
            <h2 className="text-[21px] sm:text-[22px] font-bold text-[#1d1d1f] tracking-[-0.035em]">
              {title}
            </h2>
            {showRank && onSeeAll && (
              <button
                onClick={onSeeAll}
                className="group/btn -ml-1 flex items-center text-[#86868b] transition-colors hover:text-[#1d1d1f]"
                aria-label={`See all ${title}`}
              >
                <ChevronRight className="h-5 w-5 transition-transform group-hover/btn:translate-x-0.5" aria-hidden="true" />
              </button>
            )}
          </div>
          {subtitle && (
            <span className="hidden sm:inline-block text-xs font-medium text-[#6e6e73]">
              {subtitle}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          {loopEnabled && <button type="button" onClick={() => setPaused(p => !p)} className="text-xs text-[#6e6e73]" aria-label={paused ? `Resume ${title} scrolling` : `Pause ${title} scrolling`}>{paused ? "Play" : "Pause"}</button>}
          {onSeeAll && !showRank && (
            <button
              onClick={onSeeAll}
              className="flex items-center gap-1.5 text-xs font-semibold transition-colors group/btn cursor-pointer"
              style={{ color: "var(--color-accent)" }}
            >
              <ChevronRight className="h-5 w-5 text-[#86868b] transition-transform group-hover/btn:translate-x-0.5" aria-hidden="true" />
            </button>
          )}


        </div>
      </div>

      {/* Apple TV-style side navigation */}
      <div className="group/rail relative">
        <div
          ref={rowRef}
          data-catalog-rail
          className={`pb-4 pt-1 px-1 scrollbar-none ${loopEnabled ? "overflow-hidden" : "overflow-x-auto snap-x snap-mandatory"}`}
        >
        <div ref={trackRef} className={`relative flex w-max items-stretch ${showRank ? "gap-3 sm:gap-4" : "gap-4 sm:gap-5"}`} style={loopEnabled ? { willChange: "transform" } : undefined}>
        {(loopEnabled ? [...items, ...items] : items).map((item, index) => (
          <div
            key={`${item.type}-${item.id}-${index}`}
            className={`relative shrink-0 snap-start hover:z-30 focus-within:z-30 ${variant !== "landscape" ? "poster-expand-slot" : ""} ${
              variant === "landscape"
                ? "w-[240px] sm:w-[260px] md:w-[280px] lg:w-[300px] 2xl:w-[320px]"
                : ""
            }`}
            style={
              variant === "poster"
                ? { "--poster-width": "clamp(130px, calc((min(84vw, 1600px) - 112px) / 8), 190px)", "--poster-expand-ratio": 2.666667, "--poster-height-ratio": 1.5 } as React.CSSProperties
                : variant === "editorial"
                  ? { "--poster-width": "clamp(190px, calc((min(84vw, 1600px) - 56px) / 4), 310px)", "--poster-expand-ratio": 2.222222, "--poster-height-ratio": 1.25 } as React.CSSProperties
                  : undefined
            }
          >
            <MediaCard
              item={item}
              onPlay={onPlay}
              onClick={onSelectItem}
              isWatchlisted={watchlistIds.includes(item.id)}
              onToggleWatchlist={onToggleWatchlist}
              variant={variant}
              rank={showRank ? (index % items.length) + 1 : undefined}
            />
          </div>
        ))}
        </div>
        </div>

        <div className="pointer-events-none absolute inset-y-0 -left-8 -right-8 z-20 hidden md:flex items-center justify-between">
          <button
            type="button"
            onClick={() => scroll("left")}
            disabled={!loopEnabled && !canScrollLeft}
            aria-label={`Scroll ${title} left`}
            className={`pointer-events-auto flex h-16 w-7 items-center justify-center rounded-lg text-[#707070] transition-colors duration-200 ${
              (loopEnabled || canScrollLeft)
                ? "bg-transparent hover:text-[#333333] focus-visible:outline focus-visible:outline-2"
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
            className={`pointer-events-auto flex h-16 w-7 items-center justify-center rounded-lg text-[#707070] transition-colors duration-200 ${
              (loopEnabled || canScrollRight)
                ? "bg-transparent hover:text-[#333333] focus-visible:outline focus-visible:outline-2"
                : "invisible opacity-0"
            }`}
          >
            <svg width="14" height="32" viewBox="0 0 14 32" fill="none" aria-hidden="true"><path d="M4 3 L10 16 L4 29" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </div>
      </div>
    </section>
  );
};
