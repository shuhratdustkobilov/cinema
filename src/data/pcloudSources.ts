import type { MediaItem } from "../types/media.ts";

/**
 * SHUHART's authorised pCloud Public Folder sources.
 *
 * Keys:
 *   movie:<TMDB_ID>
 *   tv:<TMDB_ID>:<SEASON>:<EPISODE>
 *
 * Add each new pCloud Public Folder "Direct link" here. Do not use the
 * pCloud share-page URL (e.pcloud.link/publink/show?...); use the filedn.eu
 * Direct Link copied from Public Folder → Get Link → Direct link.
 */
export interface PCloudSubtitle {
  url: string;
  label: string;
  language: string;
}

export interface PCloudSource {
  url: string;
  subtitles?: PCloudSubtitle[];
}

const PCLOUD_SOURCES: Record<string, PCloudSource> = {
  // Dune: Part Two (TMDB movie ID 693134)
  "movie:693134": {
    url: "https://filedn.eu/lGxlm8dyiEOBTlplyDHTnef/Dune_%20Part%20Two.mp4",
  },
};

export function getPCloudSource(
  item: MediaItem,
  season?: number,
  episode?: number,
): PCloudSource | null {
  const mediaType = item.media_type ?? (item.type === "tv" ? "tv" : "movie");

  if (mediaType === "tv" && season !== undefined && episode !== undefined) {
    const episodeKey = `tv:${item.id}:${season}:${episode}`;
    const episodeSource = PCLOUD_SOURCES[episodeKey];
    if (episodeSource) return episodeSource;
  }

  const key = `${mediaType}:${item.id}`;
  return PCLOUD_SOURCES[key] ?? null;
}
