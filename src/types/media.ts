export type MediaType = "movie" | "tv" | "anime";

export interface Episode {
  episode_number: number;
  name: string;
  overview?: string;
  still_path?: string;
  runtime?: number;
}

export interface Season {
  season_number: number;
  name: string;
  episode_count: number;
  episodes: Episode[];
}

export interface MediaSubtitle {
  url: string;
  label: string;
  language: string;
}

export interface MediaVideo {
  id: string;
  key: string;
  name: string;
  site: string;
  type: string;
  official?: boolean;
}

export interface MediaCastMember {
  id: number;
  name: string;
  character?: string;
  profile_path?: string;
}

export interface MediaCrewMember {
  id: number;
  name: string;
  job: string;
  profile_path?: string;
}

export interface MediaItem {
  id: number; // TMDB ID
  title: string;
  original_title?: string;
  alternative_titles?: string[];
  collection_title?: string;
  type: MediaType;
  media_type?: "movie" | "tv"; // Underlying TMDB entity type
  overview: string;
  poster_path: string;
  backdrop_path: string;
  logo_path?: string;
  vote_average: number;
  vote_count?: number;
  release_date: string;
  first_air_date?: string;
  year?: number | string;
  genres: string[];
  seasons_count?: number;
  seasons?: Season[];
  tagline?: string;
  featured?: boolean;
  runtime?: number;
  status?: string;
  original_language?: string;
  certification?: string;
  homepage?: string;
  imdb_id?: string;
  budget?: number;
  revenue?: number;
  production_companies?: string[];
  production_countries?: string[];
  spoken_languages?: string[];
  networks?: string[];
  keywords?: string[];
  cast?: MediaCastMember[];
  crew?: MediaCrewMember[];
  videos?: MediaVideo[];
  /** pCloud Public Folder Direct Link for this title or selected episode. */
  video_url?: string;
  subtitles?: MediaSubtitle[];
}

export interface StreamSource {
  source: string;
  label: string;
  url: string;
}

export interface StreamSubtitle {
  label: string;
  file: string;
  type: string;
  source: string;
}

export interface VylaStreamEvent {
  type: "meta" | "source" | "done" | "error";
  source?: StreamSource;
  subtitles?: StreamSubtitle[];
  meta?: {
    id?: number;
    title?: string;
    name?: string;
    overview?: string;
    poster_path?: string;
    backdrop_path?: string;
    runtime?: number;
  };
  total?: number;
  error?: string;
}

export interface ProviderHealth {
  source: string;
  status: "ok" | "degraded" | "error";
  latencyMs?: number;
  details?: string;
}

export interface WatchProgress {
  mediaId: number;
  type: MediaType;
  title: string;
  poster_path: string;
  season?: number;
  episode?: number;
  currentTime: number;
  duration: number;
  percentage: number;
  updatedAt: number;
}
