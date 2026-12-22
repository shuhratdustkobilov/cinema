// Run with Node 22.18+ using node --test tests/search.test.mjs
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { readIndex, seriesFor } from "../worker/src/searchIndex.ts";
import { rankCatalog, catalogKey, searchTitleScore, isPublished } from "../src/services/catalogSearch.ts";

// The Vite-only base URL is the only runtime import that needs a stub.
const hooks = registerHooks({
  load(url, options, nextLoad) {
    if (url.endsWith("/services/vylaApi.ts")) {
      return { format: "module", source: 'export const API_BASE_URL = "";', shortCircuit: true };
    }
    return nextLoad(url, options);
  },
});
const { getMediaList, rememberFranchise } = await import("../src/services/tmdbApi.ts");
hooks.deregister();

const item = (id, title, type = "movie", fields = {}) => ({
  id, title, type, media_type: type, genres: [], poster_path: "/poster.jpg", ...fields,
});
const original = item(11, "Star Wars", "movie", { release_date: "1977-05-25" });
const empire = item(1891, "The Empire Strikes Back");
const jedi = item(1892, "Return of the Jedi");
const rogue = item(330459, "Rogue One: A Star Wars Story");
const outside = item(991991, "Star Wars Unlisted");
const starWars = [original, empire, jedi, rogue];

test("verified members survive the grid merge and direct titles come first", () => {
  const actual = rankCatalog("Star Wars", [rogue, original], starWars);
  assert.deepEqual(actual.map(i => i.id), [11, 330459, 1891, 1892]);
  assert.equal(rankCatalog("Star Wars", [empire]).length, 0);
});

test("aliases, original title, release year, accents, typos and swapped words", () => {
  const film = item(101, "Léon: The Professional", "movie", {
    original_title: "Léon", alternative_titles: ["The Cleaner"], release_date: "1994-09-14",
  });
  for (const q of ["LEON", "professional le", "The Cleaner", "Leon 1994"]) {
    assert.ok(searchTitleScore(film, q), q);
  }
  for (const q of ["Star Wras", "STAR WRS", "war sta", "starwars", "star w"]) {
    assert.ok(searchTitleScore(original, q), q);
  }
  assert.equal(searchTitleScore(film, "Leon 1995"), 0);
  assert.ok(searchTitleScore(item(335984, "Blade Runner 2049"), "blade runner 2049"));
  assert.equal(searchTitleScore(film, "!!!!"), 0);
});

test("the same TMDB number can identify a film and a TV show, including anime", () => {
  const entries = ["movie", "tv"].map(media_type => item(17, "Twin", "anime", { media_type }));
  assert.deepEqual(rankCatalog("Twin", [...entries, ...entries]).map(catalogKey), ["movie:17", "tv:17"]);
});

test("sitemap membership never crosses media types", () => {
  assert.ok(isPublished(item(157336, "Interstellar")));
  assert.ok(!isPublished(item(157336, "Same ID", "tv")));
  assert.ok(!isPublished(item(1429, "Same ID", "anime", {media_type: "movie"})));
});

test("the index keeps page 10 and tolerates a failed page of another feed", async () => {
  const paths = [];
  const result = await readIndex("movie", async path => {
    paths.push(path);
    if (path === "movie/popular?page=2") throw Error("single failed feed");
    return { results: path === "trending/movie/week?page=10" ? [original] : [empire] };
  });
  assert.equal(paths.length, 20);
  assert.equal(result.complete, false);
  assert.deepEqual(result.rows.map(i => i.id), [1891, 11]);
  assert.equal(await readIndex("random", () => assert.fail()), null);
});

test("film and series anime are distinct; editorial collections are restricted by ID", async () => {
  const paths = new Set();
  const anime = await readIndex("anime", async path => {
    paths.add(path);
    return { results: [item(1, "Anime")] };
  });
  assert.equal(paths.size, 20);
  assert.deepEqual(anime.rows.map(catalogKey), ["movie:1", "tv:1"]);
  const group = await readIndex("collections", async path => ({
    name: "Star Wars Collection", parts: path === "collection/10" ? [empire, outside] : [],
  }));
  assert.equal(group.rows.length, 1);
  assert.equal(rankCatalog("Star Wars", group.rows)[0].id, 1891);
  assert.equal(seriesFor("movie", 11, 0), "star-wars");
  assert.equal(seriesFor("tv", 11, 0), undefined);
});

test("end-to-end catalogue lookup keeps all four, rejects outside results and reuses partitions", async t => {
  const requests = [];
  const pages = Array.from({length: 14}, (_, i) => item(501+i, "List record " + i));
  const show = item(1396, "Breaking Bad", "tv");
  const replies = [];
  t.mock.method(globalThis, "fetch", async path => {
    const url = new URL(path, "https://fixture.invalid");
    requests.push(url.pathname);
    const id = Number(url.searchParams.get("id"));
    const query = url.searchParams.get("query");
    const type = url.searchParams.get("type");
    if (url.pathname === "/api/custom-list") return Response.json({results: pages});
    if (url.pathname === "/api/search-index") {
      if (type === "tv") return new Response(null, {status: 503});
      return Response.json({results: type === "movie" ? [original] : []});
    }
    if (url.pathname === "/api/search") return Response.json({
      results: query === "Guerra estelar" ? [original, outside, item(11, "Wrong", "tv")] : [outside],
    });
    if (url.pathname === "/api/franchise") return Response.json({
      name: "Star Wars Collection",
      results: id === original.id ? [...starWars, item(-1,"Star Wars"), {...outside,externalUrl:"external"}] : [],
    });
    if (url.pathname === "/api/details") return Response.json({
      result: id === 278 ? item(278, "The Shawshank Redemption", "movie",{cast:[{}]}) : null,
    });
    assert.fail("Unexpected route " + url.pathname);
  });
  const result = await getMediaList({query:"Star Wars", onResults:items=>replies.push(items)});
  assert.deepEqual(result.map(i=>i.id), [11,330459,1891,1892]);
  assert.ok(replies.some(items => items.length === 1));
  assert.equal(requests.filter(p=>p==="/api/search-index").length, 4);
  assert.ok(requests.length < 15);
  const query = async q => (await getMediaList({query:q, shelves:[show]})).map(catalogKey);
  assert.deepEqual(await query("Guerra estelar"), ["movie:11"]);
  assert.equal(requests.filter(p=>p==="/api/search-index").length, 5);
  assert.deepEqual(await query("record 13"), ["movie:514"]);
  assert.deepEqual(await query("Breaking Bad"), ["tv:1396"]);
  assert.deepEqual(await query("Shawshank"), ["movie:278"]);
  assert.deepEqual(await query("Unlisted"), []);
  rememberFranchise({name:"Star Wars Collection",results:starWars});
  assert.deepEqual(await query("Return of the Jedi"), ["movie:1892"]);
  const abort = new AbortController();
  abort.abort();
  assert.deepEqual(await getMediaList({query:"Star Wars", signal:abort.signal, onResults:()=>assert.fail()}), []);
});
