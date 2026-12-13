import { useRef, useState, useEffect } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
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
  const [paused, setPaused] = useState(false);
  const [loopEnabled, setLoopEnabled] = useState(false);
  useEffect(() => {
    const el = rowRef.current;
    if (!el || !autoScroll) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const measure = () => {
      const last = el.children[items.length - 1] as HTMLElement | undefined;
      const first = el.children[0] as HTMLElement | undefined;
      setLoopEnabled(!motion.matches && !!last && !!first &&
        last.offsetLeft + last.offsetWidth - first.offsetLeft > el.clientWidth);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    motion.addEventListener("change", measure);
    return () => { observer.disconnect(); motion.removeEventListener("change", measure); };
  }, [autoScroll, items]);
  useEffect(() => {
    const el = rowRef.current;
    if (!el || !loopEnabled || paused) return;
    let frame = 0;
    let last = 0;
    let remainder = 0;
    let visible = false;
    const observer = new IntersectionObserver(entries => { visible = entries[0]?.isIntersecting ?? false; });
    observer.observe(el);
    const tick = (now: number) => {
      const dt = last ? Math.min(now - last, 50) : 0;
      last = now;
      if (visible && !document.hidden && !el.matches(":hover") && !el.contains(document.activeElement)) {
        const first = el.children[0] as HTMLElement | undefined;
        const copy = el.children[items.length] as HTMLElement | undefined;
        if (first && copy) {
          const width = copy.offsetLeft - first.offsetLeft;
          remainder += dt * 0.035;
          const pixels = Math.floor(remainder);
          remainder -= pixels;
          if (width > 0) el.scrollLeft = (el.scrollLeft + pixels) % width;
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [loopEnabled, paused, items.length]);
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
    const amount =
      direction === "left"
        ? -rowRef.current.clientWidth * 0.75
        : rowRef.current.clientWidth * 0.75;
    rowRef.current.scrollBy({ left: amount, behavior: "smooth" });
  };

  if (items.length === 0) return null;

  return (
    <section className={`${showRank ? "mb-12" : "mb-20"} animate-slideUp`}>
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
          className={`flex items-stretch ${showRank ? "gap-3 sm:gap-4" : "gap-4 sm:gap-5"} overflow-x-auto pb-4 pt-1 px-1 scrollbar-none ${loopEnabled ? "" : "snap-x snap-mandatory"}`}
        >
        {(loopEnabled ? [...items, ...items] : items).map((item, index) => (
          <div
            key={`${item.type}-${item.id}-${index}`}
            className={`shrink-0 snap-start ${
              variant === "landscape"
                ? "w-[240px] sm:w-[260px] md:w-[280px] lg:w-[300px] 2xl:w-[320px]"
                : ""
            }`}
            style={
              variant === "poster"
                ? { width: "clamp(130px, calc((min(84vw, 1600px) - 112px) / 8), 190px)" }
                : variant === "editorial"
                  ? { width: "clamp(190px, calc((min(84vw, 1600px) - 56px) / 4), 310px)" }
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

        <div className="pointer-events-none absolute inset-y-0 left-0 right-0 hidden md:flex items-center justify-between">
          <button
            type="button"
            onClick={() => scroll("left")}
            disabled={!canScrollLeft}
            aria-label={`Scroll ${title} left`}
            className={`pointer-events-auto -ml-3 flex h-12 w-9 items-center justify-center rounded-full text-[#1d1d1f] shadow-sm backdrop-blur-md transition-all duration-200 ${
              canScrollLeft
                ? "bg-white/90 opacity-0 hover:bg-white hover:scale-105 group-hover/rail:opacity-100 focus-visible:opacity-100"
                : "invisible opacity-0"
            }`}
          >
            <ChevronLeft className="h-6 w-6" strokeWidth={1.8} />
          </button>
          <button
            type="button"
            onClick={() => scroll("right")}
            disabled={!canScrollRight}
            aria-label={`Scroll ${title} right`}
            className={`pointer-events-auto -mr-3 flex h-12 w-9 items-center justify-center rounded-full text-[#1d1d1f] shadow-sm backdrop-blur-md transition-all duration-200 ${
              canScrollRight
                ? "bg-white/90 opacity-60 hover:bg-white hover:scale-105 group-hover/rail:opacity-100 focus-visible:opacity-100"
                : "invisible opacity-0"
            }`}
          >
            <ChevronRight className="h-6 w-6" strokeWidth={1.8} />
          </button>
        </div>
      </div>
    </section>
  );
};
