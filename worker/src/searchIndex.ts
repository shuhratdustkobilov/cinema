// The same editorial series that ART TV exposes in the detail sidebar.
// Only include approved members, even if the provider adds unrelated editions.
const series = {
  "star-wars": { collections: [10], movies: [11,1891,1892,1893,1894,1895,140607,181808,181812,330459,348350,74849,1228710] },
  "john-wick": { collections: [404609], movies: [245891,324552,458156,603692] },
  "matrix": { collections: [2344], movies: [603,604,605,624860] },
  "dune-modern": { collections: [726871], movies: [438631,693134] },
  "middle-earth": { collections: [119,121938], movies: [120,121,122,49051,57158,122917] },
  "422837": { collections: [422837], movies: [78,335984] },
  "230": { collections: [230], movies: [238,240,242] },
};

export function seriesFor(type: string, id: number, collectionId: number): string | undefined {
  if (type === "tv" && id === 90228) return "dune-modern";
  if (type !== "movie") return undefined;
  return Object.entries(series).find(([, group]) =>
    group.collections.includes(collectionId) || group.movies.includes(id)
  )?.[0];
}

type Entity = "movie" | "tv";
type Row = { id: number; poster_path?: string; adult?: boolean };
type Page = { results?: Row[]; parts?: Row[]; name?: string };
type Source = { path: string; type: Entity; members?: number[] };

function sources(kind: string): Source[] {
  if (kind === "collections") {
    return Object.values(series).flatMap(group => group.collections.map(id => ({
      path: "collection/" + id, type: "movie", members: group.movies,
    })));
  }
  if (kind !== "movie" && kind !== "tv" && kind !== "anime") return [];
  const rows: Source[] = [];
  // Preserve the catalogue's ten discovery pages. Both anime shelves use
  // identical upstream feeds, so fetch each page just once.
  for (let page = 1; page <= 10; page++) {
    if (kind === "anime") {
      for (const type of ["movie", "tv"] as const) {
        rows.push({ path: "discover/" + type + "?with_genres=16&with_original_language=ja&sort_by=popularity.desc&page=" + page, type });
      }
    } else {
      rows.push({ path: "trending/" + kind + "/week?page=" + page, type: kind });
      rows.push({ path: kind + "/popular?page=" + page, type: kind });
    }
  }
  return rows;
}

export async function readIndex(kind: string, get: (path: string) => Promise<Page>) {
  const jobs = sources(kind);
  if (!jobs.length) return null;
  const unique = new Map<string, Row>();
  let complete = true;
  for (let i = 0; i < jobs.length; i += 4) {
    const batch = jobs.slice(i, i + 4);
    const pages = await Promise.allSettled(batch.map(job => get(job.path)));
    pages.forEach((page, index) => {
      const job = batch[index];
      if (page.status !== "fulfilled") { complete = false; return; }
      const data = page.value;
      const rows = job.members ? data?.parts : data?.results;
      if (!Array.isArray(rows)) { complete = false; return; }
      const collection = job.members && data.name?.replace(/\s+collection$/i, "");
      for (const row of rows) {
        if (!row?.poster_path || row.adult || !Number.isSafeInteger(row.id) || row.id <= 0) continue;
        if (job.members && !job.members.includes(row.id)) continue;
        const item = { ...row, media_type: job.type, collection_title: collection || undefined };
        unique.set(job.type + ":" + row.id, item);
      }
    });
  }
  return { rows: [...unique.values()], complete };
}

// Fixed inputs only. No search text, cookies or account data in cache keys or values.
export async function searchIndex(
  kind: string, apiKey: string, map: (rows: Row[]) => unknown[], ctx: ExecutionContext,
): Promise<Response> {
  if (!["movie", "tv", "anime", "collections"].includes(kind)) return Response.json({ error: "Invalid catalogue" }, { status: 400 });
  const key = new Request("https://catalogue.invalid/search/v1/" + kind);
  const cache = await caches.open("art-public-search-v1").catch(() => null);
  const hit = await cache?.match(key).catch(() => undefined);
  if (hit) return hit;
  const result = await readIndex(kind, async path => {
    const url = new URL("https://api.themoviedb.org/3/" + path);
    url.searchParams.set("api_key", apiKey);
    const response = await fetch(url.toString(), {
      signal: AbortSignal.timeout(3200), cf: { cacheTtl: 3600, cacheEverything: true },
    });
    if (!response.ok) throw Error("Catalogue page unavailable");
    return response.json<Page>();
  });
  if (!result?.rows.length) return Response.json({ error: "Catalogue unavailable" }, { status: 503 });
  const response = Response.json({ results: map(result.rows), complete: result.complete }, {
    headers: { "Cache-Control": result.complete ? "public, max-age=1800, stale-while-revalidate=86400" : "no-store" },
  });
  if (cache && result.complete) ctx.waitUntil(cache.put(key, response.clone()).catch(() => {}));
  return response;
}
