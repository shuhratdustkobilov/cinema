import { useEffect, useRef, useState } from "react";
import type { MediaItem } from "../types/media.ts";
import { fetchCatalogArtwork } from "../services/tmdbImages.ts";

export function TitleLogo({item, className = "max-h-24 max-w-full"}: {item: MediaItem; className?: string}) {
  const ref = useRef<HTMLSpanElement>(null);
  const key = item.type + ":" + item.media_type + ":" + item.id;
  const [loaded, setLoaded] = useState<{key: string; url: string} | null>(null);
  useEffect(() => {
    let active = true;
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      observer.disconnect();
      void fetchCatalogArtwork(item).then(async ({logo}) => {
        if (!logo) return;
        const img = new Image();
        img.src = logo;
        try { await img.decode(); if (active) setLoaded({key, url: logo}); } catch { /* keep title */ }
      });
    }, {rootMargin: "200px"});
    observer.observe(el);
    return () => { active = false; observer.disconnect(); };
  }, [key, item.id, item.type, item.media_type]);
  return <span ref={ref} className="block">{loaded?.key === key ? <img src={loaded.url} alt={item.title} className={"block w-auto object-contain object-left " + className} onError={() => setLoaded(null)} /> : item.title}</span>;
}
