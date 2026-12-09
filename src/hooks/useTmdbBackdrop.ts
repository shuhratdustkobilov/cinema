import { useEffect, useState } from "react";
import type { MediaItem } from "../types/media.ts";
import { fetchTmdbBackdrops } from "../services/tmdbImages.ts";

type ArtworkItem = Pick<
  MediaItem,
  "id" | "type" | "media_type" | "backdrop_path" | "poster_path"
>;

function fallbackImages(item: ArtworkItem): string[] {
  return Array.from(
    new Set(
      [item.backdrop_path, item.poster_path].filter(
        (value): value is string => Boolean(value),
      ),
    ),
  );
}

export function useTmdbBackdrop(item: ArtworkItem) {
  const [candidates, setCandidates] = useState<string[]>(() =>
    fallbackImages(item),
  );
  const [candidateIndex, setCandidateIndex] = useState(0);

  useEffect(() => {
    let active = true;
    const fallback = fallbackImages(item);

    setCandidates(fallback);
    setCandidateIndex(0);

    void fetchTmdbBackdrops(item).then((backdrops) => {
      if (!active || backdrops.length === 0) return;
      setCandidates(Array.from(new Set([...backdrops, ...fallback])));
      setCandidateIndex(0);
    });

    return () => {
      active = false;
    };
  }, [
    item.id,
    item.type,
    item.media_type,
    item.backdrop_path,
    item.poster_path,
  ]);

  const tryNext = () => {
    setCandidateIndex((index) => Math.min(index + 1, candidates.length));
  };

  return {
    src: candidates[candidateIndex] ?? null,
    tryNext,
  };
}
