import { useEffect } from "react";

const BASE_URL = "https://vi-play.pages.dev";
const DEFAULT_TITLE = "ArtBox";
const DEFAULT_DESC =
  "Vi-Play is a modern edge-powered media streaming platform for Movies, TV Shows, and Anime. Stream in high definition with adaptive bitrate and multi-language subtitles.";
const DEFAULT_IMAGE = `${BASE_URL}/icons/android-icon-192x192.png`;

export interface SEOOptions {
  title?: string;
  tabTitle?: string;
  description?: string;
  canonicalPath?: string;
  ogImage?: string;
  ogType?: "website" | "video.movie" | "video.tv_show";
  schema?: Record<string, unknown> | null;
}

export function useSEO({
  title,
  tabTitle,
  description,
  canonicalPath = "/",
  ogImage,
  ogType = "website",
  schema,
}: SEOOptions): void {
  useEffect(() => {
    // 1. Meta Title
    const fullTitle = title ? (title === "SHUHART" || title === "TV" ? "ArtBox" : `${title} — ArtBox`) : DEFAULT_TITLE;
    document.title = tabTitle || title || "Cinema";

    // 2. Meta Description
    const desc = description || DEFAULT_DESC;
    const descMeta = document.getElementById(
      "meta-description",
    ) as HTMLMetaElement | null;
    if (descMeta) {
      descMeta.content = desc;
    }

    // 3. Canonical Tag
    const cleanPath = canonicalPath.startsWith("/")
      ? canonicalPath
      : `/${canonicalPath}`;
    const canonicalUrl = `${BASE_URL}${cleanPath === "/" ? "" : cleanPath}`;
    const canonicalLink = document.getElementById(
      "canonical-url",
    ) as HTMLLinkElement | null;
    if (canonicalLink) {
      canonicalLink.href = canonicalUrl;
    }

    // 4. OpenGraph & Twitter Meta Tags
    const ogTitle = document.getElementById(
      "og-title",
    ) as HTMLMetaElement | null;
    if (ogTitle) ogTitle.content = fullTitle;

    const twitterTitle = document.getElementById(
      "twitter-title",
    ) as HTMLMetaElement | null;
    if (twitterTitle) twitterTitle.content = fullTitle;

    const ogDesc = document.getElementById("og-desc") as HTMLMetaElement | null;
    if (ogDesc) ogDesc.content = desc;

    const twitterDesc = document.getElementById(
      "twitter-desc",
    ) as HTMLMetaElement | null;
    if (twitterDesc) twitterDesc.content = desc;

    const ogUrl = document.getElementById("og-url") as HTMLMetaElement | null;
    if (ogUrl) ogUrl.content = canonicalUrl;

    const img = ogImage || DEFAULT_IMAGE;
    const ogImageEl = document.getElementById(
      "og-image",
    ) as HTMLMetaElement | null;
    if (ogImageEl) ogImageEl.content = img;

    const twitterImageEl = document.getElementById(
      "twitter-image",
    ) as HTMLMetaElement | null;
    if (twitterImageEl) twitterImageEl.content = img;

    // 5. Dynamic JSON-LD Schema
    let dynamicSchemaEl = document.getElementById(
      "dynamic-seo-schema",
    ) as HTMLScriptElement | null;
    if (schema) {
      if (!dynamicSchemaEl) {
        dynamicSchemaEl = document.createElement("script");
        dynamicSchemaEl.type = "application/ld+json";
        dynamicSchemaEl.id = "dynamic-seo-schema";
        document.head.appendChild(dynamicSchemaEl);
      }
      dynamicSchemaEl.textContent = JSON.stringify(schema);
    } else if (dynamicSchemaEl) {
      dynamicSchemaEl.remove();
    }
  }, [title, tabTitle, description, canonicalPath, ogImage, ogType, schema]);
}
