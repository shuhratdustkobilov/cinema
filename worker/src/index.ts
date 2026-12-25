import { privateMovies, issueMovieGrant } from "./privateMovies";
/**
 * Vi-Play Cloudflare Worker - Self-Contained Vyla Streaming Backend
 *
 * Runs the Vyla multi-provider streaming scrapers, subtitle aggregator,
 * and HLS/MP4 proxy directly inside the Cloudflare Worker runtime.
 */
import VylaSDK from "@vyla-entertainment/sdk";
import type { StreamResult } from "@vyla-entertainment/sdk";

export interface Env {
  TMDB_API_KEY?: string;
  VITE_TMDB_API_KEY?: string;
  VYLA_API_KEY?: string;
  VYLA_BACKEND_URL?: string;
  ARTWORK_BUCKET?: R2Bucket;
  AUTH_DB?: D1Database;
  IMDB_OWNER_USERNAME?: string;
  IMDB_DB?: D1Database;
  MDBLIST_API_KEY?: string;
  OMDB_API_KEY?: string;
  KINOPOISK_API_KEY?: string;
}

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS, HEAD",
  "Access-Control-Allow-Headers":
    "Authorization, Content-Type, X-API-Key, X-Session-Token, Range",
  "Access-Control-Expose-Headers":
    "Content-Length, Content-Range, Content-Type, Accept-Ranges",
  "Access-Control-Max-Age": "86400",
};

function handleCorsOptions(): Response {
  return new Response(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

function addCorsHeaders(
  response: Response,
  extraHeaders?: Record<string, string>,
): Response {
  const newHeaders = new Headers(response.headers);
  for (const [key, value] of Object.entries(CORS_HEADERS)) {
    newHeaders.set(key, value);
  }
  if (extraHeaders) {
    for (const [key, value] of Object.entries(extraHeaders)) {
      newHeaders.set(key, value);
    }
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: newHeaders,
  });
}

// ─── Rate Limiter (Sliding Window per IP) ─────────────────────────────────────
interface RateBucket {
  discovery: number[];
  stream: number[];
  auth: number[];
}
const rateLimitMap = new Map<string, RateBucket>();
const DISCOVERY_LIMIT = 60; // 60 discovery requests/min per IP
const STREAM_LIMIT = 15; // 15 stream starts/min per IP
const AUTH_LIMIT = 10; // login/signup attempts per minute per IP
const WINDOW_MS = 60_000;
let lastPrune = Date.now();

function checkRateLimit(
  ip: string,
  type: "discovery" | "stream" | "auth",
): { allowed: boolean; retryAfter?: number } {
  const now = Date.now();
  // Prune map every 2 minutes to prevent unbounded memory growth
  if (now - lastPrune > 120_000) {
    lastPrune = now;
    for (const [key, bucket] of rateLimitMap.entries()) {
      bucket.discovery = bucket.discovery.filter((t) => now - t < WINDOW_MS);
      bucket.stream = bucket.stream.filter((t) => now - t < WINDOW_MS);
      bucket.auth = bucket.auth.filter((t) => now - t < WINDOW_MS);
      if (bucket.discovery.length === 0 && bucket.stream.length === 0 && bucket.auth.length === 0) {
        rateLimitMap.delete(key);
      }
    }
  }

  let bucket = rateLimitMap.get(ip);
  if (!bucket) {
    bucket = { discovery: [], stream: [], auth: [] };
    rateLimitMap.set(ip, bucket);
  }

  bucket[type] = bucket[type].filter((t) => now - t < WINDOW_MS);
  const limit =
    type === "discovery" ? DISCOVERY_LIMIT : type === "stream" ? STREAM_LIMIT : AUTH_LIMIT;

  if (bucket[type].length >= limit) {
    const oldest = bucket[type][0];
    const retryAfter = Math.ceil((WINDOW_MS - (now - oldest)) / 1000);
    return { allowed: false, retryAfter: Math.max(1, retryAfter) };
  }

  bucket[type].push(now);
  return { allowed: true };
}

// ─── SHUHART username/password authentication ────────────────────────────────
const ACCOUNT_SESSION_COOKIE = "shuhart_session";
const ACCOUNT_SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;

interface AccountRecord {
  id: string;
  username: string;
  password_salt: string;
  password_hash: string;
}

interface AuthenticatedAccount {
  id: string;
  username: string;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return toHex(new Uint8Array(digest));
}

function safeEqualHex(left: string, right: string): boolean {
  const length = Math.max(left.length, right.length);
  let difference = left.length ^ right.length;
  for (let i = 0; i < length; i += 1) {
    difference |= (left.charCodeAt(i) || 0) ^ (right.charCodeAt(i) || 0);
  }
  return difference === 0;
}

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("Cookie") || "";
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() === name) {
      return part.slice(separator + 1).trim() || null;
    }
  }
  return null;
}

function accountCookie(token: string, request: Request, maxAge: number): string {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${ACCOUNT_SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

async function getAuthenticatedAccount(
  request: Request,
  env: Env,
): Promise<AuthenticatedAccount | null> {
  if (!env.AUTH_DB) return null;
  const token = readCookie(request, ACCOUNT_SESSION_COOKIE);
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;

  const tokenHash = await sha256Hex(token);
  const now = Date.now();
  const record = await env.AUTH_DB.prepare(
    `SELECT users.id AS id, users.username AS username
     FROM sessions
     INNER JOIN users ON users.id = sessions.user_id
     WHERE sessions.token_hash = ? AND sessions.expires_at > ?
     LIMIT 1`,
  ).bind(tokenHash, now).first<AuthenticatedAccount>();

  return record || null;
}

function authJson(data: Record<string, unknown>, status = 200, headers?: HeadersInit): Response {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("Cache-Control", "no-store");
  responseHeaders.set("Content-Type", "application/json; charset=utf-8");
  return addCorsHeaders(Response.json(data, { status, headers: responseHeaders }));
}

function sameOriginMutation(request: Request): boolean {
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) return false;
  const fetchSite = request.headers.get("Sec-Fetch-Site");
  return !fetchSite || fetchSite === "same-origin" || fetchSite === "same-site" || fetchSite === "none";
}

async function createAccountSession(
  account: AuthenticatedAccount,
  request: Request,
  env: Env,
): Promise<Response> {
  if (!env.AUTH_DB) return authJson({ error: "Akkaunt bazasi sozlanmagan." }, 503);
  const tokenBytes = crypto.getRandomValues(new Uint8Array(32));
  const token = toHex(tokenBytes);
  const tokenHash = await sha256Hex(token);
  const now = Date.now();
  const expiresAt = now + ACCOUNT_SESSION_TTL_SECONDS * 1000;

  await env.AUTH_DB.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(now).run();
  await env.AUTH_DB.prepare(
    "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
  ).bind(tokenHash, account.id, now, expiresAt).run();

  return authJson(
    { authenticated: true, user: account },
    200,
    { "Set-Cookie": accountCookie(token, request, ACCOUNT_SESSION_TTL_SECONDS) },
  );
}

async function handleAccountAuth(request: Request, env: Env, clientIp: string): Promise<Response> {
  const url = new URL(request.url);

  // Public, non-sensitive diagnostic used to verify the live Worker and D1 schema.
  if (url.pathname === "/api/auth/status" && request.method === "GET") {
    if (!env.AUTH_DB) {
      return authJson({
        worker: "shuhart-auth-v1",
        authDbBound: false,
        usersTableReady: false,
        sessionsTableReady: false,
        emailColumnReady: false,
      });
    }

    try {
      const [usersInfo, sessionsInfo] = await Promise.all([
        env.AUTH_DB.prepare("PRAGMA table_info(users)").all<{ name: string }>(),
        env.AUTH_DB.prepare("PRAGMA table_info(sessions)").all<{ name: string }>(),
      ]);
      const usersColumns = new Set((usersInfo.results || []).map((column) => column.name));
      const sessionsColumns = new Set((sessionsInfo.results || []).map((column) => column.name));
      return authJson({
        worker: "shuhart-auth-v1",
        authDbBound: true,
        usersTableReady: ["id", "email", "username", "password_salt", "password_hash", "created_at"].every((name) => usersColumns.has(name)),
        sessionsTableReady: ["token_hash", "user_id", "created_at", "expires_at"].every((name) => sessionsColumns.has(name)),
        emailColumnReady: usersColumns.has("email"),
      });
    } catch (error) {
      console.error("SHUHART auth status diagnostic failed:", error);
      return authJson({
        worker: "shuhart-auth-v1",
        authDbBound: true,
        schemaCheckFailed: true,
      }, 503);
    }
  }

  if (!env.AUTH_DB) {
    return authJson(
      { error: "SHUHART akkaunt bazasi hali ulanmagan. Cloudflare D1 sozlamasini yakunlash kerak." },
      503,
    );
  }

  // Unknown accounts receive a random salt to avoid disclosing account existence.
  if (url.pathname === "/api/auth/salt" && request.method === "GET") {
    const identifierValue = (url.searchParams.get("identifier") || "").trim().toLowerCase();
    const validEmail = (value: string) =>
      value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
    const identifierIsEmail = identifierValue.includes("@");
    if (
      !identifierValue ||
      (!identifierIsEmail && !/^[a-z0-9_.-]{3,24}$/.test(identifierValue)) ||
      (identifierIsEmail && !validEmail(identifierValue))
    ) {
      return authJson({ error: "Username yoki email manzilini kiriting." }, 400);
    }

    const account = await env.AUTH_DB.prepare(
      "SELECT password_salt FROM users WHERE username = ? COLLATE NOCASE OR email = ? COLLATE NOCASE LIMIT 1",
    ).bind(identifierValue, identifierValue).first<{ password_salt: string }>();

    return authJson({
      salt: account?.password_salt || toHex(crypto.getRandomValues(new Uint8Array(16))),
    });
  }

  if (url.pathname === "/api/auth/private-movies") {
    const owner = await getAuthenticatedAccount(request, env);
    if (!owner || owner.username.toLowerCase() !== "shuhratuz" || !sameOriginMutation(request))
      return authJson({}, 403);
    return privateMovies(request, env.AUTH_DB, env.ARTWORK_BUCKET, owner.id,
      await sha256Hex(readCookie(request, ACCOUNT_SESSION_COOKIE)!),
      {tmdb:resolveTmdbKey(env), omdb:owner.username === env.IMDB_OWNER_USERNAME ? env.OMDB_API_KEY : undefined});
  }

  if (url.pathname === "/api/auth/adult-profile") {
    if (request.method !== "POST" || !sameOriginMutation(request) ||
        !request.headers.get("Content-Type")?.startsWith("application/json")) return authJson({}, 403);
    const user = await getAuthenticatedAccount(request, env);
    if (!user) return authJson({}, 401);
    const body = await request.json().catch(() => null) as {action?: string; id?: string; pin?: string; passwordKey?: string} | null;
    if (!body || body.id !== user.id) return authJson({}, 403);
    const db = env.AUTH_DB;
    await db.prepare(`CREATE TABLE IF NOT EXISTS adult_profiles (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      salt TEXT, digest TEXT, attempts INTEGER NOT NULL DEFAULT 0, until_ms INTEGER NOT NULL DEFAULT 0
    )`).run();
    const profile = await db.prepare("SELECT salt, digest FROM adult_profiles WHERE user_id = ?")
      .bind(user.id).first<{salt:string|null;digest:string|null}>();
    const configured = Boolean(profile?.digest);
    if (body.action === "status") return authJson({configured});
    if (!["setup","unlock"].includes(body.action || "") || typeof body.pin !== "string" || !/^[0-9]{4}$/.test(body.pin))
      return authJson({}, 400);
    if ((body.action === "setup") === configured) return authJson({}, 409);

    // Reserve one attempt atomically before verifying either credential.
    const now = Date.now();
    const reservation = await db.prepare(`INSERT INTO adult_profiles(user_id, attempts, until_ms) VALUES (?,1,?)
      ON CONFLICT(user_id) DO UPDATE SET
        attempts = CASE WHEN until_ms <= ? THEN 1 ELSE attempts + 1 END,
        until_ms = CASE WHEN until_ms <= ? THEN excluded.until_ms ELSE until_ms END
      WHERE attempts < 5 OR until_ms <= ? RETURNING attempts`)
      .bind(user.id, now + 900000, now, now, now).first();
    if (!reservation) return authJson({}, 429);
    if (!configured) {
      const owner = await db.prepare("SELECT password_hash FROM users WHERE id = ?").bind(user.id).first<{password_hash:string}>();
      if (!owner || typeof body.passwordKey !== "string" || body.passwordKey.length !== owner.password_hash.length ||
          !safeEqualHex(body.passwordKey, owner.password_hash)) return authJson({}, 403);
    }
    const salt = profile?.salt || crypto.randomUUID();
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey("raw", encoder.encode(body.pin), "PBKDF2", false, ["deriveBits"]);
    const digest = toHex(new Uint8Array(await crypto.subtle.deriveBits({
      name:"PBKDF2", hash:"SHA-256", salt:encoder.encode(salt), iterations:100000
    }, key, 256)));
    if (profile?.digest && !safeEqualHex(profile.digest, digest)) return authJson({}, 403);
    const updated = await db.prepare(`UPDATE adult_profiles SET salt=?,digest=?,attempts=0,until_ms=0
      WHERE user_id=? AND (digest IS NULL OR digest=?) RETURNING user_id`)
      .bind(salt,digest,user.id,digest).first();
    if (!updated) return authJson({}, 409);
    const movieGrant = user.username.toLowerCase() === "shuhratuz"
      ? await issueMovieGrant(db, user.id, await sha256Hex(readCookie(request, ACCOUNT_SESSION_COOKIE)!))
      : undefined;
    return authJson({unlocked:true, id:user.id, movieGrant});
  }

  if (url.pathname === "/api/auth/me" && request.method === "GET") {
    const account = await getAuthenticatedAccount(request, env);
    return authJson({ authenticated: Boolean(account), user: account });
  }

  if (url.pathname === "/api/auth/logout" && request.method === "POST") {
    if (!sameOriginMutation(request)) return authJson({ error: "So‘rov manbasi tasdiqlanmadi." }, 403);
    const token = readCookie(request, ACCOUNT_SESSION_COOKIE);
    if (token && /^[a-f0-9]{64}$/.test(token)) {
      await env.AUTH_DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256Hex(token)).run();
    }
    return authJson(
      { authenticated: false },
      200,
      { "Set-Cookie": accountCookie("", request, 0) },
    );
  }

  const isRegister = url.pathname === "/api/auth/register";
  // Temporary registration pause; existing accounts remain active.
  if (isRegister && request.method === "POST") return authJson({ error: "Ro‘yxatdan o‘tish vaqtincha yopilgan." }, 403);
  const isLogin = url.pathname === "/api/auth/login";
  if ((!isRegister && !isLogin) || request.method !== "POST") {
    return authJson({ error: "Auth route not found." }, 404);
  }

  if (!sameOriginMutation(request)) return authJson({ error: "So‘rov manbasi tasdiqlanmadi." }, 403);
  const limit = checkRateLimit(clientIp, "auth");
  if (!limit.allowed) {
    return authJson(
      { error: "Juda ko‘p urinish. Bir daqiqadan keyin qayta urinib ko‘ring." },
      429,
      { "Retry-After": String(limit.retryAfter || 60) },
    );
  }

  let body: {
    email?: unknown;
    identifier?: unknown;
    username?: unknown;
    passwordSalt?: unknown;
    passwordKey?: unknown;
  };
  try {
    body = await request.json() as {
      email?: unknown;
      identifier?: unknown;
      username?: unknown;
      passwordSalt?: unknown;
      passwordKey?: unknown;
    };
  } catch {
    return authJson({ error: "So‘rov ma’lumotlari noto‘g‘ri." }, 400);
  }

  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const identifierValue =
    typeof body.identifier === "string"
      ? body.identifier.trim().toLowerCase()
      : typeof body.username === "string"
        ? body.username.trim().toLowerCase()
        : "";
  const passwordSalt = typeof body.passwordSalt === "string" ? body.passwordSalt.toLowerCase() : "";
  const passwordKey = typeof body.passwordKey === "string" ? body.passwordKey.toLowerCase() : "";
  const validEmail = (value: string) =>
    value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

  if (!/^[a-f0-9]{64}$/.test(passwordKey)) {
    return authJson({ error: "Parolni xavfsiz qayta ishlash amalga oshmadi. Qayta urinib ko‘ring." }, 400);
  }

  if (isRegister) {
    if (!validEmail(email)) {
      return authJson({ error: "To‘g‘ri email manzilini kiriting." }, 400);
    }
    if (!/^[a-z0-9_.-]{3,24}$/.test(username)) {
      return authJson({ error: "Username 3–24 belgi bo‘lsin: harf, raqam, nuqta, _ yoki -." }, 400);
    }
    if (!/^[a-f0-9]{32}$/.test(passwordSalt)) {
      return authJson({ error: "Xavfsiz parol saltini yaratib bo‘lmadi. Qayta urinib ko‘ring." }, 400);
    }

    const duplicate = await env.AUTH_DB.prepare(
      "SELECT username, email FROM users WHERE username = ? COLLATE NOCASE OR email = ? COLLATE NOCASE LIMIT 1",
    ).bind(username, email).first<{ username: string; email: string | null }>();
    if (duplicate) {
      if (duplicate.username.toLowerCase() === username) {
        return authJson({ error: "Bu username band. Boshqa username tanlang." }, 409);
      }
      return authJson({ error: "Bu email allaqachon akkauntga ulangan." }, 409);
    }

    const newAccount: AuthenticatedAccount = { id: crypto.randomUUID(), username };
    try {
      await env.AUTH_DB.prepare(
        "INSERT INTO users (id, email, username, password_salt, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      ).bind(newAccount.id, email, newAccount.username, passwordSalt, passwordKey, Date.now()).run();
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message.toLowerCase().includes("unique")) {
        return authJson({ error: "Username yoki email allaqachon ishlatilgan." }, 409);
      }
      throw error;
    }
    return createAccountSession(newAccount, request, env);
  }

  const identifierIsEmail = identifierValue.includes("@");
  if (
    !identifierValue ||
    (!identifierIsEmail && !/^[a-z0-9_.-]{3,24}$/.test(identifierValue)) ||
    (identifierIsEmail && !validEmail(identifierValue))
  ) {
    return authJson({ error: "Username yoki to‘g‘ri email manzilini kiriting." }, 400);
  }

  const existingAccount = await env.AUTH_DB.prepare(
    "SELECT id, username, password_salt, password_hash FROM users WHERE username = ? COLLATE NOCASE OR email = ? COLLATE NOCASE LIMIT 1",
  ).bind(identifierValue, identifierValue).first<AccountRecord>();

  if (
    !existingAccount ||
    !/^[a-f0-9]{32}$/.test(existingAccount.password_salt) ||
    !safeEqualHex(passwordKey, existingAccount.password_hash)
  ) {
    return authJson({ error: "Username yoki parol noto‘g‘ri." }, 401);
  }

  return createAccountSession(
    { id: existingAccount.id, username: existingAccount.username },
    request,
    env,
  );
}

function isProtectedMediaRequest(url: URL): boolean {
  return (
    url.pathname === "/movie" ||
    url.pathname === "/tv" ||
    (url.pathname === "/api" && url.searchParams.has("url")) ||
    url.pathname.startsWith("/api/subtitles") ||
    url.pathname.startsWith("/api/downloads") ||
    url.pathname.startsWith("/api/test") ||
    url.pathname.startsWith("/api/debug")
  );
}


// ─── Stream Resolution & Verification Caches ─────────────────────────────────
interface VerifyCacheEntry {
  ok: boolean;
  status: number;
  expires: number;
}
const verifyCache = new Map<string, VerifyCacheEntry>();

interface ResolvedSourceItem {
  source: string;
  label: string;
  url: string;
  verified?: boolean;
}

interface CachedStreamGroup {
  sources: ResolvedSourceItem[];
  expires: number;
}

const streamCache = new Map<string, CachedStreamGroup>();
const inFlightResolutions = new Map<string, Promise<ResolvedSourceItem[]>>();

async function verifyStreamPlayable(
  url: string,
  headers?: Record<string, string>,
): Promise<boolean> {
  const now = Date.now();
  const cached = verifyCache.get(url);
  if (cached && cached.expires > now) {
    return cached.ok;
  }

  const forwardHeaders = new Headers({
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    Range: "bytes=0-0",
  });
  if (headers?.Referer) forwardHeaders.set("Referer", headers.Referer);
  if (headers?.Origin) forwardHeaders.set("Origin", headers.Origin);

  try {
    const res = await fetch(url, {
      method: "HEAD",
      headers: forwardHeaders,
      signal: AbortSignal.timeout(3500),
    });

    let ok =
      res.ok ||
      res.status === 206 ||
      res.status === 301 ||
      res.status === 302 ||
      res.status === 307 ||
      res.status === 308;

    // Some CDNs reject HEAD requests with 405 Method Not Allowed; fallback to byte-range GET
    if (res.status === 405) {
      const getRes = await fetch(url, {
        method: "GET",
        headers: forwardHeaders,
        signal: AbortSignal.timeout(3000),
      });
      ok = getRes.ok || getRes.status === 206;
    }

    verifyCache.set(url, {
      ok,
      status: res.status,
      expires: now + 180_000,
    });

    if (verifyCache.size > 500) {
      const oldestKey = verifyCache.keys().next().value;
      if (oldestKey) verifyCache.delete(oldestKey);
    }

    return ok;
  } catch {
    return false;
  }
}

async function resolveAndVerifySources(
  sdk: InstanceType<typeof VylaSDK>,
  id: string,
  season: number | null,
  episode: number | null,
  onSourceFound?: (source: ResolvedSourceItem) => Promise<void>,
): Promise<ResolvedSourceItem[]> {
  const allSources = sdk.getSources(true);
  const priorityKeys = [
    "vidlink",
    "vidfast",
    "rivestream",
    "vixsrc",
    "4khdhub",
    "vidrock",
    "vidzee",
    "meowtv",
  ];
  const sortedSources = [...allSources].sort((a, b) => {
    const aIdx = priorityKeys.indexOf(a.key);
    const bIdx = priorityKeys.indexOf(b.key);
    if (aIdx !== -1 && bIdx !== -1) return aIdx - bIdx;
    if (aIdx !== -1) return -1;
    if (bIdx !== -1) return 1;
    return 0;
  });

  const verifiedSources: ResolvedSourceItem[] = [];
  const candidateBacklog: ResolvedSourceItem[] = [];
  const batchSize = 4;

  for (let i = 0; i < sortedSources.length; i += batchSize) {
    const batch = sortedSources.slice(i, i + batchSize);
    const results = await Promise.allSettled(
      batch.map(async (sourceCfg) => {
        const streamData = await Promise.race([
          sdk.getStream(sourceCfg.key, id, season, episode),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 8000)),
        ]);
        return { sourceCfg, streamData };
      }),
    );

    for (const r of results) {
      if (r.status !== "fulfilled" || !r.value?.streamData) continue;
      const { sourceCfg, streamData } = r.value;

      const items: StreamResult[] = [];
      if ("allUrls" in streamData && Array.isArray(streamData.allUrls)) {
        items.push(...streamData.allUrls);
      } else if ("url" in streamData && typeof streamData.url === "string") {
        items.push(streamData as StreamResult);
      }

      for (const item of items) {
        if (!item.url) continue;

        let playableUrl = item.url;
        const hasHeaders =
          item.headers && (item.headers.Referer || item.headers.Origin);
        if (hasHeaders || !item.skipProxy) {
          const params = new URLSearchParams({ url: item.url });
          if (item.headers?.Referer) params.set("ref", item.headers.Referer);
          if (item.headers?.Origin) params.set("origin", item.headers.Origin);
          playableUrl = `/api?${params.toString()}`;
        }

        const sourceItem: ResolvedSourceItem = {
          source: sourceCfg.key,
          label: item.server || sourceCfg.label,
          url: playableUrl,
        };

        const isPlayable = await verifyStreamPlayable(item.url, item.headers);
        if (isPlayable) {
          sourceItem.verified = true;
          verifiedSources.push(sourceItem);
          if (onSourceFound) {
            await onSourceFound(sourceItem);
          }
        } else {
          candidateBacklog.push(sourceItem);
        }
      }
    }

    if (verifiedSources.length >= 3) break;
  }

  // Defensive fallback: If all probes failed verification, emit candidates from backlog
  if (verifiedSources.length === 0 && candidateBacklog.length > 0) {
    for (const item of candidateBacklog.slice(0, 3)) {
      verifiedSources.push(item);
      if (onSourceFound) {
        await onSourceFound(item);
      }
    }
  }

  return verifiedSources;
}

function resolveTmdbKey(env: Env): string {
  const raw = env.TMDB_API_KEY || env.VITE_TMDB_API_KEY || "";
  if (raw.startsWith("ey") && raw.includes(".")) {
    try {
      const parts = raw.split(".");
      const payload = JSON.parse(atob(parts[1]));
      if (payload.aud && typeof payload.aud === "string") {
        return payload.aud;
      }
    } catch {
      // Fall through to default
    }
  }
  return raw || "b7a308c99dc64382f38b48c737424b75";
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (request.method === "OPTIONS") {
      return handleCorsOptions();
    }

    const url = new URL(request.url);
    const clientIp =
      request.headers.get("CF-Connecting-IP") ||
      request.headers.get("X-Forwarded-For") ||
      "127.0.0.1";
    const tmdbKey = resolveTmdbKey(env);
    const sdk = new VylaSDK({ tmdbApiKey: tmdbKey });

    // Rate limit checks for discovery and streaming
    const isStreamRoute = url.pathname === "/movie" || url.pathname === "/tv";
    const isDiscoveryRoute =
      url.pathname.startsWith("/api/trending") ||
      url.pathname.startsWith("/api/popular") ||
      url.pathname.startsWith("/api/search") ||
      url.pathname.startsWith("/api/details") ||
      url.pathname === "/api/related" ||
      url.pathname === "/api/franchise" ||
      url.pathname === "/api/person" ||
      url.pathname === "/api/person-awards" ||
      url.pathname.startsWith("/api/season") ||
      url.pathname === "/api/images" ||
      url.pathname === "/api/genres" ||
      url.pathname === "/api/custom-list";

    if (isStreamRoute || isDiscoveryRoute) {
      const rl = checkRateLimit(
        clientIp,
        isStreamRoute ? "stream" : "discovery",
      );
      if (!rl.allowed) {
        return addCorsHeaders(
          Response.json(
            {
              error: "Too many requests. Please wait a moment.",
              retryAfter: rl.retryAfter,
            },
            { status: 429 },
          ),
          {
            "Retry-After": String(rl.retryAfter || 30),
            "Cache-Control": "no-store",
          },
        );
      }
    }

    // 1. Root / health status
    if (url.pathname === "/" || url.pathname === "/healthz") {
      const sources = sdk.getSources(true);
      return addCorsHeaders(
        Response.json({
          name: "Vi-Play Vyla Gateway",
          status: "online",
          mode: "self-contained",
          providersCount: sources.length,
          notice: "For entertainment purposes only",
          timestamp: new Date().toISOString(),
        }),
        { "Cache-Control": "public, max-age=30, s-maxage=30" },
      );
    }

    // 2. SHUHART accounts: public catalogue, authenticated playback.
    if (url.pathname.startsWith("/api/auth/")) {
      try {
        return await handleAccountAuth(request, env, clientIp);
      } catch (error) {
        const diagnosticId = crypto.randomUUID().slice(0, 8);
        const errorName = error instanceof Error ? error.name : "UnknownError";
        const errorMessage = error instanceof Error ? error.message : String(error);
        const errorStack = error instanceof Error ? error.stack : undefined;
        console.error(
          `SHUHART auth request failed [${diagnosticId}] ${errorName}: ${errorMessage}`,
          errorStack || "",
        );
        return authJson({
          error: `Autentifikatsiya serverida xatolik yuz berdi. Tekshiruv kodi: ${diagnosticId}`,
        }, 500);
      }
    }

    if (isProtectedMediaRequest(url)) {
      const account = await getAuthenticatedAccount(request, env);
      if (!account) {
        return authJson(
          { error: "Video ko‘rish uchun avval SHUHART hisobingizga kiring." },
          401,
        );
      }
    }

    if (url.pathname === "/api/kinopoisk-rating" && request.method === "GET") {
      const id = url.searchParams.get("id") || "";
      const type = url.searchParams.get("type") === "tv" ? "tv" : "movie";
      if (!/^\d{1,12}$/.test(id)) return authJson({error:"Invalid title"},400);
      const storedKey = "metadata/kinopoisk/"+type+"/"+id+".json";
      const stored = await env.ARTWORK_BUCKET?.get(storedKey).then(o=>o?.json<{rating:number;votes:number|null}>()).catch(()=>undefined);
      if (stored && stored.rating>0 && stored.rating<=10) return authJson(stored);
      if ((!env.KINOPOISK_API_KEY && !env.MDBLIST_API_KEY) || !tmdbKey) return authJson({error:"Not configured"},503);
      try {
        const cache = await caches.open("private-kinopoisk-v6");
        const key = new Request("https://kp-cache.invalid/"+type+"/"+id);
        const hit = await cache.match(key);
        if (hit) { const cached = await hit.json() as {rating:number|null}; if (cached.rating && cached.rating<=10) return authJson(cached); }
        const cooldown = new Request("https://kp-cache.invalid/cooldown");
        const external = await fetch("https://api.themoviedb.org/3/"+type+"/"+id+"/external_ids?api_key="+encodeURIComponent(tmdbKey),{signal:AbortSignal.timeout(5000)}).catch(()=>null);
        const imdbId = external?.ok ? ((await external.json()) as {imdb_id?:string}).imdb_id || "" : "";
        // Independent rating provider fallback, including when Kinopoisk quota is exhausted.
        const fallback = async () => {
          if (!env.MDBLIST_API_KEY) return null;
          try {
            const response = await fetch("https://api.mdblist.com/tmdb/"+(type==="tv"?"show":"movie")+"/"+id+"?apikey="+encodeURIComponent(env.MDBLIST_API_KEY),{signal:AbortSignal.timeout(6000)});
            if (!response.ok) return null;
            const data = await response.json() as any;
            if (imdbId && data.imdbid && data.imdbid!==imdbId) return null;
            const row = data.ratings?.find((r:any)=>["kinopoisk","kp"].includes(String(r.source).toLowerCase()));
            const rating = Number(row?.value);
            const votes = Number(row?.votes);
            return rating>0 && rating<=10 ? {rating,votes:row?.votes!=null && Number.isSafeInteger(votes) && votes>=0?votes:null} : null;
          } catch { return null; }
        };
        const backup = await fallback();
        if (backup) {
          await cache.put(key,Response.json(backup,{headers:{"Cache-Control":"max-age=86400"}})).catch(()=>{});
          await env.ARTWORK_BUCKET?.put(storedKey,JSON.stringify(backup)).catch(()=>{});
          return authJson(backup);
        }
        if (!env.KINOPOISK_API_KEY || await cache.match(cooldown)) return authJson({error:"Rating temporarily unavailable"},503);
        const kpFetch = async (path:string) => {
          const response = await fetch("https://kinopoiskapiunofficial.tech/api/v2.2/films"+path,{headers:{"X-API-KEY":env.KINOPOISK_API_KEY!,"Accept":"application/json"},signal:AbortSignal.timeout(5000)});
          if (response.status===429 || response.status===402) {
            await cache.put(cooldown,Response.json({limited:true},{headers:{"Cache-Control":"max-age=300"}})).catch(()=>{});
            throw Error("Rate limited");
          }
          return response.ok ? await response.json() as any : null;
        };
        const data = /^tt\d+$/.test(imdbId) ? await kpFetch("?imdbId="+encodeURIComponent(imdbId)).catch(()=>null) : null;
        let match = data?.items?.find((item:any)=>item.imdbId===imdbId);
        if (!match) {
          const info = await fetch("https://api.themoviedb.org/3/"+type+"/"+id+"?api_key="+encodeURIComponent(tmdbKey),{signal:AbortSignal.timeout(5000)});
          if (info.ok) {
            const title = await info.json() as any;
            const name = title.original_title || title.original_name || title.title || title.name;
            const year = Number(String(title.release_date || title.first_air_date || "").slice(0,4));
            if (name && year) {
              const candidates = (await kpFetch("?keyword="+encodeURIComponent(name)+"&page=1"))?.items || [];
              match = candidates.find((p:any)=>imdbId && p.imdbId===imdbId);
              if (!match) {
                const exact = candidates.filter((p:any)=>Number(p.year)===year && [p.nameOriginal,p.nameEn].some(n=>typeof n==="string" && n.toLowerCase()===name.toLowerCase()));
                if (exact.length===1 && exact[0].kinopoiskId) {
                  const detail = await kpFetch("/"+exact[0].kinopoiskId);
                  if (detail && (!detail.imdbId || !imdbId || detail.imdbId===imdbId)) match=detail;
                }
              }
            }
          }
        }
        if (match?.kinopoiskId && (!Number(match.ratingKinopoisk) || match.ratingKinopoiskVoteCount==null)) {
          const detail = await kpFetch("/"+match.kinopoiskId).catch(()=>null);
          if (detail && (!detail.imdbId || !imdbId || detail.imdbId===imdbId)) match={...match,ratingKinopoisk:detail.ratingKinopoisk ?? match.ratingKinopoisk,ratingKinopoiskVoteCount:detail.ratingKinopoiskVoteCount ?? match.ratingKinopoiskVoteCount};
        }
        const value = Number(match?.ratingKinopoisk);
        const votes = match?.ratingKinopoiskVoteCount == null ? null : Number(match.ratingKinopoiskVoteCount);
        const result = {rating:typeof value==="number" && Number.isFinite(value) && value>0 && value<=10 ? value : null,votes:typeof votes==="number" && Number.isSafeInteger(votes) && votes>=0 ? votes : null};
        await cache.put(key,Response.json(result,{headers:{"Cache-Control":result.rating===null?"max-age=300":"max-age=604800"}})).catch(()=>{});
        if (result.rating !== null) await env.ARTWORK_BUCKET?.put(storedKey,JSON.stringify(result)).catch(()=>{});
        return authJson(result);
      } catch (error) { console.warn("Kinopoisk rating lookup failed",type,id,error instanceof Error ? error.name : "unknown"); return authJson({error:"Rating unavailable"},503); }
    }

    if ((url.pathname === "/api/rt-rating" || url.pathname === "/api/imdb-rating") && request.method === "GET") {
      const account = await getAuthenticatedAccount(request, env);
      if (!account || !env.IMDB_OWNER_USERNAME || account.username !== env.IMDB_OWNER_USERNAME) return authJson({error:"Not authorized"},403);
      const id = url.searchParams.get("id") || "";
      if (!/^\d+$/.test(id)) return authJson({error:"Invalid title"},400);
      if (!env.MDBLIST_API_KEY && !env.OMDB_API_KEY) return authJson({error:"Not configured"},503);
      try {
        const type = url.searchParams.get("type") === "tv" ? "tv" : "movie";
        const cache = await caches.open("private-rt-v4");
        const key = new Request("https://rt-cache.invalid/" + type + "/" + id);
        const legacy = url.pathname === "/api/imdb-rating";
        const respond = (data: {rating:number|null;votes:number|null}) => legacy ? (data.rating !== null ? authJson({rating:data.rating,votes:data.votes,source:"IMDb"}) : authJson({error:"Rating unavailable"},404)) : authJson(data);
        const hit = await cache.match(key);
        if (hit) return respond(await hit.json() as {rating:number|null;votes:number|null});
        const score = (v:unknown, max=100):number|null => {
          if (typeof v !== "number" && (typeof v !== "string" || !/^\d+(\.\d+)?$/.test(v))) return null;
          const n = Number(v);
          return Number.isFinite(n) && n >= 0 && n <= max ? n : null;
        };
        const result = {critics:null as number|null,audience:null as number|null,letterboxd:null as number|null,metacritic:null as number|null,rating:null as number|null,votes:null as number|null,source:"MDBList"};
        let primaryOK = false, backupOK = false;
        let imdbId = "";
        if (env.MDBLIST_API_KEY) try {
          const upstream = await fetch("https://api.mdblist.com/tmdb/" + (type === "tv" ? "show" : "movie") + "/" + id + "?apikey=" + encodeURIComponent(env.MDBLIST_API_KEY), {signal:AbortSignal.timeout(8000)});
          if (upstream.ok) {
            const data = await upstream.json() as {imdbid?:string;ratings?:{source:string;value?:number|null;votes?:number|null}[]};
            primaryOK = Array.isArray(data.ratings);
            imdbId = data.imdbid || "";
            const read = (...sources:string[]) => score(data.ratings?.find(r=>sources.includes(r.source))?.value);
            const imdb = data.ratings?.find(r=>r.source==="imdb");
            result.rating = score(imdb?.value,10);
            result.votes = score(imdb?.votes,Number.MAX_SAFE_INTEGER);
            result.critics = read("tomatoes");
            result.audience = read("popcorn","tomatoesaudience");
            result.metacritic = read("metacritic");
            const lb = read("letterboxd");
            result.letterboxd = lb !== null && lb > 0 && lb <= 5 ? lb : null;
          }
        } catch {}
        if (env.OMDB_API_KEY && (result.critics === null || result.metacritic === null || result.rating === null || result.votes === null)) try {
          if (!/^tt\d+$/.test(imdbId) && tmdbKey) {
            const external = await fetch("https://api.themoviedb.org/3/"+type+"/"+id+"/external_ids?api_key="+encodeURIComponent(tmdbKey),{signal:AbortSignal.timeout(5000)});
            if (external.ok) imdbId = ((await external.json()) as {imdb_id?:string}).imdb_id || "";
          }
          if (/^tt\d+$/.test(imdbId)) {
            const backup = await fetch("https://www.omdbapi.com/?i="+encodeURIComponent(imdbId)+"&apikey="+encodeURIComponent(env.OMDB_API_KEY),{signal:AbortSignal.timeout(8000)});
            if (backup.ok) {
              const data = await backup.json() as {Response?:string;Metascore?:string;imdbRating?:string;imdbVotes?:string;Ratings?:{Source:string;Value:string}[]};
              backupOK = data.Response === "True";
              if (backupOK) {
                const backupRating = score(data.imdbRating,10);
                const backupVotes = score(data.imdbVotes?.replace(/,/g,""),Number.MAX_SAFE_INTEGER);
                if (result.rating === null && backupRating !== null) { result.rating = backupRating; result.votes = backupVotes; }
                else if (result.votes === null) result.votes = backupVotes;
                result.metacritic ??= score(data.Metascore);
                result.critics ??= score(data.Ratings?.find(r=>r.Source==="Rotten Tomatoes")?.Value?.replace(/%$/,""));
              }
            }
          }
        } catch {}
        if (!primaryOK && !backupOK) return authJson({error:"Rating unavailable"},503);
        await cache.put(key, Response.json(result,{headers:{"Cache-Control":primaryOK && (backupOK || (result.critics !== null && result.metacritic !== null && result.rating !== null && result.votes !== null)) ? "max-age=604800" : "max-age=3600"}})).catch(()=>{});
        return respond(result);
      } catch { return authJson({error:"Rating unavailable"},503); }
    }

    // 3. Provider Health: GET /api/health
    if (url.pathname === "/api/health") {
      const activeSources = sdk.getSources(true);
      return addCorsHeaders(
        Response.json({
          status: "ok",
          timestamp: new Date().toISOString(),
          tmdb: Boolean(tmdbKey),
          sources: activeSources.map((s) => ({
            key: s.key,
            label: s.label,
            ok: !s.disabled,
            multiUrl: s.multiUrl,
          })),
        }),
      );
    }

    // Read-only curated artwork; never expose bucket listing or writes.
    if (url.pathname === "/api/curated-artwork") {
      const id = url.searchParams.get("id") || "";
      const type = url.searchParams.get("type") === "tv" ? "tv" : "movie";
      const kind = url.searchParams.get("kind") || "";
      if (request.method !== "GET" || !/^\d{1,12}$/.test(id) || !["logo", "backdrop"].includes(kind)) {
        return addCorsHeaders(new Response(null, { status: 400 }));
      }
      try {
        const key = type + "/" + id + "/" + kind;
        const png = await env.ARTWORK_BUCKET?.get(key + ".png");
        const object = png || (kind === "backdrop" ? await env.ARTWORK_BUCKET?.get(key + ".jpg") : undefined);
        if (!object) return addCorsHeaders(new Response(null, { status: 404, headers: { "Cache-Control": "public, max-age=60" } }));
        return addCorsHeaders(new Response(object.body, { headers: {
          "Content-Type": png ? "image/png" : "image/jpeg",
          "Cache-Control": "public, max-age=3600, s-maxage=86400",
          "X-Content-Type-Options": "nosniff",
          "ETag": object.httpEtag
        } }));
      } catch {
        return addCorsHeaders(new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } }));
      }
    }

    // TMDB artwork: return the highest-rated landscape backdrops for a movie or TV title.
    // Results are edge-cached so the browser does not repeatedly call TMDB.
    if (url.pathname === "/api/images") {
      const id = url.searchParams.get("id") || "";
      const requestedType = url.searchParams.get("type") || "movie";
      const mediaType = requestedType === "tv" ? "tv" : "movie";

      if (!/^\d+$/.test(id)) {
        return addCorsHeaders(
          Response.json({ error: "A numeric TMDB id is required", backdrops: [] }, { status: 400 }),
        );
      }

      try {
        const heroOnly = url.searchParams.get("hero") === "1";
        const artworkCacheKey = "metadata/hero-candidates-v2/"+mediaType+"/"+id+".json";
        if (heroOnly) {
          const cached = await env.ARTWORK_BUCKET?.get(artworkCacheKey).then(o=>o?.json<{expires:number;payload:Record<string,unknown>}>()).catch(()=>undefined);
          if (cached && cached.expires > Date.now()) return addCorsHeaders(Response.json(cached.payload), {"Cache-Control":"public, max-age=86400"});
        }
        const endpoint =
          "https://api.themoviedb.org/3/" + mediaType + "/" + id +
          "/images?api_key=" + encodeURIComponent(tmdbKey) +
          "&include_image_language=" + (heroOnly ? "null" : "en,null");
        const response = await fetch(endpoint, {
          signal: AbortSignal.timeout(8000),
          cf: { cacheTtl: 86400, cacheEverything: true },
        } as any);

        if (!response.ok) {
          throw new Error("TMDB images request failed with status " + response.status);
        }

        const data: any = await response.json();
        const available = (Array.isArray(data.backdrops) ? data.backdrops : [])
          .filter((image: any) => typeof image.file_path === "string" && image.file_path.startsWith("/"))
          .map((image: any) => ({
            filePath: image.file_path,
            aspectRatio:
              Number(image.aspect_ratio) ||
              (Number(image.width) > 0 && Number(image.height) > 0
                ? Number(image.width) / Number(image.height)
                : 0),
            voteAverage: Number(image.vote_average) || 0,
            voteCount: Number(image.vote_count) || 0,
            width: Number(image.width) || 0,
            language: image.iso_639_1,
          }));

        const landscape = available.filter((image: any) => image.aspectRatio >= 1.6 && image.width >= 1280);
        const clean = landscape.filter((image: { language?: string | null }) => !image.language);
        const ranked = [...(clean.length ? clean : landscape.length ? landscape : available)].sort(
          (a: any, b: any) =>
            (b.voteAverage*b.voteCount+30)/(b.voteCount+5) - (a.voteAverage*a.voteCount+30)/(a.voteCount+5) ||
            b.voteCount - a.voteCount ||
            b.width - a.width,
        );

        const chooseArtwork = (images: any[], landscape: boolean) => images.filter((image: any) => typeof image.file_path === "string" && image.file_path.startsWith("/") && (landscape ? Number(image.aspect_ratio) >= 1.6 && image.iso_639_1 === "en" : Number(image.aspect_ratio) < 1 && image.iso_639_1 === "en")).sort((a: any,b: any) => ((Number(b.vote_average)||0)* (Number(b.vote_count)||0)+ 6*5)/((Number(b.vote_count)||0)+5) - ((Number(a.vote_average)||0)*(Number(a.vote_count)||0)+6*5)/((Number(a.vote_count)||0)+5) || Number(b.width)-Number(a.width))[0];
        const logo = (Array.isArray(data.logos) ? data.logos : []).filter((x: any) => x.iso_639_1 === "en" && typeof x.file_path === "string" && x.file_path.startsWith("/")).sort((a: any,b: any) => Number(Number(b.aspect_ratio || (b.width / b.height)) >= 2.5) - Number(Number(a.aspect_ratio || (a.width / a.height)) >= 2.5) || Number(b.vote_count || 0) - Number(a.vote_count || 0) || Number(b.vote_average || 0) - Number(a.vote_average || 0) || Number(b.width || 0) - Number(a.width || 0))[0];
        const poster = chooseArtwork(Array.isArray(data.posters) ? data.posters : [], false);
        const artwork = chooseArtwork(Array.isArray(data.backdrops) ? data.backdrops : [], true);
        const backdrops = (heroOnly ? available.filter((image: any) => image.language === null && image.width >= 1920 && image.aspectRatio >= 1.6).sort((a: any,b: any) => b.voteCount-a.voteCount || b.voteAverage-a.voteAverage || b.width-a.width) : ranked)
          .slice(0, 10)
          .map((image: any) => "https://image.tmdb.org/t/p/" + (heroOnly ? "original" : "w1280") + image.filePath);

        const payload = { id: Number(id), type: mediaType, backdrops, logo: logo ? "https://image.tmdb.org/t/p/w500" + logo.file_path : null, poster: poster ? "https://image.tmdb.org/t/p/w500" + poster.file_path : null, artwork: artwork ? "https://image.tmdb.org/t/p/w1280" + artwork.file_path : null, ...(heroOnly ? {candidateStatus: backdrops.length ? "available" : "no-qualified-backdrop"} : {}) };
        if (heroOnly) await env.ARTWORK_BUCKET?.put(artworkCacheKey, JSON.stringify({expires:Date.now()+(backdrops.length?604800000:86400000),payload})).catch(()=>{});
        return addCorsHeaders(
          Response.json(payload),
          {
            "Cache-Control":
              "public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000",
          },
        );
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        return addCorsHeaders(
          Response.json({ error: message, backdrops: [] }, { status: 502 }),
          { "Cache-Control": "no-store" },
        );
      }
    }

    // 3b. Diagnostics & Testing: GET [/api]/test/:id and GET [/api]/debug/:id
    const testMatch = url.pathname.match(/^(?:\/api)?\/test(?:\/([^/]+))?$/);
    if (testMatch && (testMatch[1] || url.searchParams.has("id"))) {
      const id = testMatch[1] || url.searchParams.get("id")!;
      const source = url.searchParams.get("source") || "vidlink";
      const season = url.searchParams.get("season")
        ? Number(url.searchParams.get("season"))
        : null;
      const episode = url.searchParams.get("episode")
        ? Number(url.searchParams.get("episode"))
        : null;

      const startTime = Date.now();
      try {
        const streamData = await Promise.race([
          sdk.getStream(source, id, season, episode),
          new Promise<null>((resolve) =>
            setTimeout(() => resolve(null), 10000),
          ),
        ]);
        const timeMs = Date.now() - startTime;

        if (!streamData) {
          return addCorsHeaders(
            Response.json({
              status: "fail",
              source,
              id,
              found: false,
              playable: false,
              error: "Source resolution timed out or returned empty",
              timeMs,
            }),
          );
        }

        let testUrl = "";
        let headers: Record<string, string> | undefined;
        if (
          "allUrls" in streamData &&
          Array.isArray(streamData.allUrls) &&
          streamData.allUrls.length > 0
        ) {
          testUrl = streamData.allUrls[0].url;
          headers = streamData.allUrls[0].headers;
        } else if ("url" in streamData && typeof streamData.url === "string") {
          testUrl = streamData.url;
          headers = (streamData as any).headers;
        }

        const isPlayable = testUrl
          ? await verifyStreamPlayable(testUrl, headers)
          : false;

        return addCorsHeaders(
          Response.json({
            status: isPlayable ? "ok" : "unplayable",
            source,
            id,
            found: Boolean(testUrl),
            playable: isPlayable,
            url: testUrl || null,
            timeMs,
          }),
        );
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        return addCorsHeaders(
          Response.json(
            {
              status: "error",
              source,
              id,
              found: false,
              playable: false,
              error: msg,
              timeMs: Date.now() - startTime,
            },
            { status: 500 },
          ),
        );
      }
    }

    const debugMatch = url.pathname.match(/^(?:\/api)?\/debug(?:\/([^/]+))?$/);
    if (debugMatch && (debugMatch[1] || url.searchParams.has("id"))) {
      const id = debugMatch[1] || url.searchParams.get("id")!;
      const source = url.searchParams.get("source") || "vidlink";
      const season = url.searchParams.get("season")
        ? Number(url.searchParams.get("season"))
        : null;
      const episode = url.searchParams.get("episode")
        ? Number(url.searchParams.get("episode"))
        : null;

      const startTime = Date.now();
      try {
        const streamData = await Promise.race([
          sdk.getStream(source, id, season, episode),
          new Promise<null>((resolve) =>
            setTimeout(() => resolve(null), 12000),
          ),
        ]);
        return addCorsHeaders(
          Response.json({
            status: "ok",
            source,
            id,
            timeMs: Date.now() - startTime,
            raw: streamData || null,
          }),
        );
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        return addCorsHeaders(
          Response.json(
            {
              status: "error",
              source,
              id,
              error: msg,
              timeMs: Date.now() - startTime,
            },
            { status: 500 },
          ),
        );
      }
    }

    // 4. Subtitles: GET [/api]/subtitles/movie/:id or GET [/api]/subtitles/tv/:id/:season/:episode
    const movieSubMatch = url.pathname.match(
      /^(?:\/api)?\/subtitles\/movie\/([^/]+)/,
    );
    const tvSubMatch = url.pathname.match(
      /^(?:\/api)?\/subtitles\/tv\/([^/]+)\/([^/]+)\/([^/]+)/,
    );
    const isSubQuery =
      url.pathname === "/subtitles" || url.pathname === "/api/subtitles";

    if (
      movieSubMatch ||
      tvSubMatch ||
      (isSubQuery && url.searchParams.has("id"))
    ) {
      try {
        const id = movieSubMatch
          ? movieSubMatch[1]
          : tvSubMatch
            ? tvSubMatch[1]
            : url.searchParams.get("id")!;
        const s = tvSubMatch
          ? Number(tvSubMatch[2])
          : url.searchParams.get("season")
            ? Number(url.searchParams.get("season"))
            : null;
        const e = tvSubMatch
          ? Number(tvSubMatch[3])
          : url.searchParams.get("episode")
            ? Number(url.searchParams.get("episode"))
            : null;
        const subtitles = await sdk.getSubtitles(id, s, e);
        return addCorsHeaders(Response.json({ subtitles: subtitles || [] }));
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        return addCorsHeaders(Response.json({ subtitles: [], error: msg }));
      }
    }

    // 5. Downloads: GET [/api]/downloads/movie/:id or GET [/api]/downloads/tv/:id/:season/:episode
    const movieDownMatch = url.pathname.match(
      /^(?:\/api)?\/downloads\/movie\/([^/]+)/,
    );
    const tvDownMatch = url.pathname.match(
      /^(?:\/api)?\/downloads\/tv\/([^/]+)\/([^/]+)\/([^/]+)/,
    );
    const isDownQuery =
      url.pathname === "/downloads" || url.pathname === "/api/downloads";

    if (
      movieDownMatch ||
      tvDownMatch ||
      (isDownQuery && url.searchParams.has("id"))
    ) {
      try {
        const id = movieDownMatch
          ? movieDownMatch[1]
          : tvDownMatch
            ? tvDownMatch[1]
            : url.searchParams.get("id")!;
        const s = tvDownMatch
          ? Number(tvDownMatch[2])
          : url.searchParams.get("season")
            ? Number(url.searchParams.get("season"))
            : null;
        const e = tvDownMatch
          ? Number(tvDownMatch[3])
          : url.searchParams.get("episode")
            ? Number(url.searchParams.get("episode"))
            : null;
        const downloads = await Promise.race([
          sdk.getDownloads(id, s, e),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 8000)),
        ]);
        return addCorsHeaders(Response.json({ downloads: downloads || [] }));
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        return addCorsHeaders(Response.json({ downloads: [], error: msg }));
      }
    }

    // 6. Stream Proxy: GET /api?url=...
    if (url.pathname === "/api" && url.searchParams.has("url")) {
      const target = url.searchParams.get("url")!;
      const customRef = url.searchParams.get("ref");
      const customOrigin = url.searchParams.get("origin");
      const fullProxy =
        url.searchParams.get("full") === "1" ||
        Boolean(customRef) ||
        Boolean(customOrigin);

      const forwardHeaders = new Headers();
      forwardHeaders.set(
        "User-Agent",
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      );
      if (customRef) forwardHeaders.set("Referer", customRef);
      if (customOrigin) forwardHeaders.set("Origin", customOrigin);
      if (request.headers.has("Range")) {
        forwardHeaders.set("Range", request.headers.get("Range")!);
      }

      try {
        const upstreamRes = await fetch(target, {
          method: request.method === "HEAD" ? "GET" : request.method,
          headers: forwardHeaders,
        });

        const contentType = upstreamRes.headers.get("Content-Type") || "";
        const isM3u8 =
          contentType.includes("mpegurl") || target.includes(".m3u8");

        // Rewrite relative URLs in HLS manifests so they continue routing through proxy
        if (isM3u8 && upstreamRes.ok && upstreamRes.body) {
          const text = await upstreamRes.text();
          if (text.startsWith("#EXTM3U")) {
            const baseTargetUrl = new URL(target);
            const lines = text.split("\n");
            const rewritten = lines
              .map((line) => {
                const trimmed = line.trim();
                if (!trimmed) return line;
                if (
                  trimmed.startsWith("#EXT-X-KEY:") &&
                  trimmed.includes('URI="')
                ) {
                  return trimmed.replace(/URI="([^"]+)"/, (_, uri) => {
                    const abs = new URL(uri, baseTargetUrl).toString();
                    const proxied = `/api?url=${encodeURIComponent(abs)}${customRef ? `&ref=${encodeURIComponent(customRef)}` : ""}${customOrigin ? `&origin=${encodeURIComponent(customOrigin)}` : ""}`;
                    return `URI="${proxied}"`;
                  });
                }
                if (trimmed.startsWith("#")) return line;
                const abs = new URL(trimmed, baseTargetUrl).toString();
                if (fullProxy) {
                  return `/api?url=${encodeURIComponent(abs)}${customRef ? `&ref=${encodeURIComponent(customRef)}` : ""}${customOrigin ? `&origin=${encodeURIComponent(customOrigin)}` : ""}`;
                }
                return abs;
              })
              .join("\n");

            const headers = new Headers();
            for (const [k, v] of Object.entries(CORS_HEADERS)) {
              headers.set(k, v);
            }
            headers.set(
              "Content-Type",
              contentType || "application/vnd.apple.mpegurl",
            );
            headers.set("Cache-Control", "public, max-age=3600");
            return new Response(rewritten, {
              status: upstreamRes.status,
              headers,
            });
          }
        }

        // Direct media stream / segment passthrough
        const headers = new Headers(upstreamRes.headers);
        for (const [k, v] of Object.entries(CORS_HEADERS)) {
          headers.set(k, v);
        }
        return new Response(upstreamRes.body, {
          status: upstreamRes.status,
          statusText: upstreamRes.statusText,
          headers,
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        return addCorsHeaders(
          Response.json({ error: `Proxy failed: ${msg}` }, { status: 502 }),
        );
      }
    }

    // 7. SSE Media Streams: GET /movie?id=... and GET /tv?id=...&season=...&episode=...
    if (url.pathname === "/movie" || url.pathname === "/tv") {
      const isTv = url.pathname === "/tv";
      const id = url.searchParams.get("id");
      const season = isTv ? Number(url.searchParams.get("season") || 1) : null;
      const episode = isTv
        ? Number(url.searchParams.get("episode") || 1)
        : null;

      if (!id) {
        return addCorsHeaders(
          Response.json({ error: "Missing id parameter" }, { status: 400 }),
        );
      }

      const { readable, writable } = new TransformStream();
      const writer = writable.getWriter();
      const encoder = new TextEncoder();

      const sendEvent = async (data: object) => {
        try {
          await writer.write(
            encoder.encode(`data: ${JSON.stringify(data)}\n\n`),
          );
        } catch {
          // Stream cancelled by client
        }
      };

      // Run streaming pipeline asynchronously
      (async () => {
        try {
          // A. Fetch metadata and subtitles in parallel
          const [tmdbRes, subtitles] = await Promise.all([
            fetch(
              isTv
                ? `https://api.themoviedb.org/3/tv/${id}/season/${season}/episode/${episode}?api_key=${tmdbKey}`
                : `https://api.themoviedb.org/3/movie/${id}?api_key=${tmdbKey}`,
              { signal: AbortSignal.timeout(6000) },
            ).catch(() => null),
            sdk.getSubtitles(id, season, episode).catch(() => []),
          ]);

          const tmdbData: any =
            tmdbRes && tmdbRes.ok ? await tmdbRes.json() : null;

          // B. Emit 'meta' event immediately
          await sendEvent({
            type: "meta",
            meta: {
              id: tmdbData?.id || Number(id),
              title: tmdbData?.title || tmdbData?.name || `Title #${id}`,
              release_date: tmdbData?.release_date || tmdbData?.air_date || "",
              runtime: tmdbData?.runtime || 0,
              vote_average: tmdbData?.vote_average || 0,
            },
            subtitles: subtitles || [],
          });

          // C. Cache check & In-Flight Deduplication
          const cacheKey = `${isTv ? "tv" : "movie"}:${id}:${season || 1}:${episode || 1}`;

          const cached = streamCache.get(cacheKey);
          if (
            cached &&
            cached.expires > Date.now() &&
            cached.sources.length > 0
          ) {
            for (const item of cached.sources) {
              await sendEvent({
                type: "source",
                source: {
                  source: item.source,
                  label: item.label,
                  url: item.url,
                },
              });
            }
            await sendEvent({
              type: "done",
              total: cached.sources.length,
            });
            return;
          }

          let resolutionPromise = inFlightResolutions.get(cacheKey);
          let isInitiator = false;

          if (!resolutionPromise) {
            isInitiator = true;
            resolutionPromise = resolveAndVerifySources(
              sdk,
              id,
              season,
              episode,
              async (item) => {
                await sendEvent({
                  type: "source",
                  source: {
                    source: item.source,
                    label: item.label,
                    url: item.url,
                  },
                });
              },
            );
            inFlightResolutions.set(cacheKey, resolutionPromise);
          }

          try {
            const finalSources = await resolutionPromise;

            // If this request arrived while another resolution was in-flight, emit the finished sources
            if (!isInitiator) {
              for (const item of finalSources) {
                await sendEvent({
                  type: "source",
                  source: {
                    source: item.source,
                    label: item.label,
                    url: item.url,
                  },
                });
              }
            }

            if (isInitiator && finalSources.length > 0) {
              streamCache.set(cacheKey, {
                sources: finalSources,
                expires: Date.now() + 300_000,
              });
              if (streamCache.size > 200) {
                const oldest = streamCache.keys().next().value;
                if (oldest) streamCache.delete(oldest);
              }
            }

            // D. Emit 'done' event to close stream
            await sendEvent({
              type: "done",
              total: finalSources.length,
            });
          } finally {
            if (isInitiator) {
              inFlightResolutions.delete(cacheKey);
            }
          }
        } catch {
          // Stream cancelled
        } finally {
          try {
            await writer.close();
          } catch {}
        }
      })();

      const resHeaders = new Headers();
      for (const [key, value] of Object.entries(CORS_HEADERS)) {
        resHeaders.set(key, value);
      }
      resHeaders.set("Content-Type", "text/event-stream; charset=utf-8");
      resHeaders.set("Cache-Control", "no-cache, no-transform");
      resHeaders.set("Connection", "keep-alive");

      return new Response(readable, {
        status: 200,
        headers: resHeaders,
      });
    }

    // 8. TMDB Discovery — /api/trending?type=all|movie|tv|anime&media_type=movie|tv&page=1
    if (url.pathname === "/api/trending") {
      const type = url.searchParams.get("type") || "all";
      const mediaTypeParam = url.searchParams.get("media_type");
      const page = url.searchParams.get("page") || "1";

      try {
        if (type === "anime") {
          if (mediaTypeParam === "movie") {
            const ep = `https://api.themoviedb.org/3/discover/movie?api_key=${tmdbKey}&with_genres=16&with_original_language=ja&sort_by=popularity.desc&page=${page}`;
            const res = await fetch(ep, {
              signal: AbortSignal.timeout(8000),
              cf: { cacheTtl: 3600, cacheEverything: true },
            } as any);
            if (!res.ok) throw new Error(`TMDB ${res.status}`);
            const data: any = await res.json();
            const items = mapTmdbResults(
              (data.results || []).map((r: any) => ({
                ...r,
                media_type: "movie",
              })),
              "anime",
            );
            return addCorsHeaders(
              Response.json({
                results: items,
                page: data.page,
                total_pages: data.total_pages,
              }),
              {
                "Cache-Control":
                  "public, max-age=1800, s-maxage=3600, stale-while-revalidate=86400",
              },
            );
          } else if (mediaTypeParam === "tv") {
            const ep = `https://api.themoviedb.org/3/discover/tv?api_key=${tmdbKey}&with_genres=16&with_original_language=ja&sort_by=popularity.desc&page=${page}`;
            const res = await fetch(ep, {
              signal: AbortSignal.timeout(8000),
              cf: { cacheTtl: 3600, cacheEverything: true },
            } as any);
            if (!res.ok) throw new Error(`TMDB ${res.status}`);
            const data: any = await res.json();
            const items = mapTmdbResults(
              (data.results || []).map((r: any) => ({
                ...r,
                media_type: "tv",
              })),
              "anime",
            );
            return addCorsHeaders(
              Response.json({
                results: items,
                page: data.page,
                total_pages: data.total_pages,
              }),
              {
                "Cache-Control":
                  "public, max-age=1800, s-maxage=3600, stale-while-revalidate=86400",
              },
            );
          } else {
            // Interleave both anime TV series and anime feature films
            const [tvRes, movieRes] = await Promise.allSettled([
              fetch(
                `https://api.themoviedb.org/3/discover/tv?api_key=${tmdbKey}&with_genres=16&with_original_language=ja&sort_by=popularity.desc&page=${page}`,
                {
                  signal: AbortSignal.timeout(8000),
                  cf: { cacheTtl: 3600, cacheEverything: true },
                } as any,
              ),
              fetch(
                `https://api.themoviedb.org/3/discover/movie?api_key=${tmdbKey}&with_genres=16&with_original_language=ja&sort_by=popularity.desc&page=${page}`,
                {
                  signal: AbortSignal.timeout(8000),
                  cf: { cacheTtl: 3600, cacheEverything: true },
                } as any,
              ),
            ]);

            if (
              !(tvRes.status === "fulfilled" && tvRes.value.ok) &&
              !(movieRes.status === "fulfilled" && movieRes.value.ok)
            ) {
              throw new Error("TMDB anime requests failed");
            }

            const tvData: any =
              tvRes.status === "fulfilled" && tvRes.value.ok
                ? await tvRes.value.json()
                : { results: [] };
            const movieData: any =
              movieRes.status === "fulfilled" && movieRes.value.ok
                ? await movieRes.value.json()
                : { results: [] };

            const rawTv = (tvData.results || []).map((r: any) => ({
              ...r,
              media_type: "tv",
            }));
            const rawMovies = (movieData.results || []).map((r: any) => ({
              ...r,
              media_type: "movie",
            }));

            // Merge and sort by popularity
            const merged = [...rawTv, ...rawMovies].sort(
              (a, b) => (b.popularity || 0) - (a.popularity || 0),
            );
            const items = mapTmdbResults(merged, "anime");

            return addCorsHeaders(
              Response.json({
                results: items,
                page: Number(page),
                total_pages: Math.max(
                  tvData.total_pages || 1,
                  movieData.total_pages || 1,
                ),
              }),
              {
                "Cache-Control":
                  "public, max-age=1800, s-maxage=3600, stale-while-revalidate=86400",
              },
            );
          }
        }

        const tmdbType =
          type === "movie" ? "movie" : type === "tv" ? "tv" : "all";
        const endpoint = `https://api.themoviedb.org/3/trending/${tmdbType}/week?api_key=${tmdbKey}&page=${page}`;
        const res = await fetch(endpoint, {
          signal: AbortSignal.timeout(8000),
          cf: { cacheTtl: 3600, cacheEverything: true },
        } as any);
        if (!res.ok) throw new Error(`TMDB ${res.status}`);
        const data: any = await res.json();
        const items = mapTmdbResults(data.results || [], type as any);
        return addCorsHeaders(
          Response.json({
            results: items,
            page: data.page,
            total_pages: data.total_pages,
          }),
          {
            "Cache-Control":
              "public, max-age=1800, s-maxage=3600, stale-while-revalidate=86400",
          },
        );
      } catch (err: unknown) {
        return addCorsHeaders(
          Response.json({ error: String(err), results: [] }, { status: 502 }),
          {
            "Cache-Control": "no-store",
          },
        );
      }
    }

    // TMDB genre names are retrieved from the same catalogue API as titles.
    if (url.pathname === "/api/genres") {
      const requestedType = url.searchParams.get("type") || "movie";
      const mediaType = requestedType === "tv" ? "tv" : "movie";
      try {
        const endpoint =
          "https://api.themoviedb.org/3/genre/" +
          mediaType +
          "/list?api_key=" +
          encodeURIComponent(tmdbKey) +
          "&language=en-US";
        const response = await fetch(endpoint, {
          signal: AbortSignal.timeout(8000),
          cf: { cacheTtl: 86400, cacheEverything: true },
        } as any);
        if (!response.ok) throw new Error("TMDB genres request failed with status " + response.status);
        const data: any = await response.json();
        const genres = Array.isArray(data.genres)
          ? data.genres
              .filter((item: any) => Number.isInteger(item.id) && typeof item.name === "string")
              .map((item: any) => ({ id: item.id, name: item.name }))
          : [];
        return addCorsHeaders(
          Response.json({ type: mediaType, genres }),
          {
            "Cache-Control":
              "public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000",
          },
        );
      } catch (err: unknown) {
        return addCorsHeaders(
          Response.json({ error: String(err), genres: [] }, { status: 502 }),
          { "Cache-Control": "no-store" },
        );
      }
    }

    // Read a public TMDB v4 custom list and preserve the order returned by TMDB.
    // Private lists require the owner's user access token; SHUHART public catalogue
    // intentionally uses a public list so the same selection is visible to all visitors.
    if (url.pathname === "/api/custom-list") {
      const listId = url.searchParams.get("id") || "";
      const language = url.searchParams.get("language") || "en-US";
      const includeAllPages = url.searchParams.get("all") === "1";

      if (!/^\d+$/.test(listId)) {
        return addCorsHeaders(
          Response.json({ error: "A numeric TMDB custom list ID is required", results: [] }, { status: 400 }),
          { "Cache-Control": "no-store" },
        );
      }

      const fetchListPage = async (page: number) => {
        const endpoint =
          "https://api.themoviedb.org/4/list/" +
          listId +
          "?api_key=" +
          encodeURIComponent(tmdbKey) +
          "&language=" +
          encodeURIComponent(language) +
          "&page=" +
          page;
        const response = await fetch(endpoint, {
          signal: AbortSignal.timeout(10000),
          cf: { cacheTtl: 300, cacheEverything: true },
        } as any);
        if (!response.ok) {
          throw new Error(
            "TMDB custom list request failed with status " + response.status +
            ". Make sure the list is public and the list ID is correct.",
          );
        }
        return await response.json() as any;
      };

      try {
        const firstPage = await fetchListPage(1);
        const totalPages = Math.max(1, Number(firstPage.total_pages) || 1);
        const pageLimit = includeAllPages ? Math.min(totalPages, 20) : 1;
        const remainingPages = await Promise.all(
          Array.from({ length: pageLimit - 1 }, (_, index) =>
            fetchListPage(index + 2),
          ),
        );
        const pages = [firstPage, ...remainingPages];
        const results = pages.flatMap((data) =>
          mapTmdbResults(Array.isArray(data.results) ? data.results : [], "all"),
        );

        return addCorsHeaders(
          Response.json({
            list: {
              id: Number(listId),
              name: firstPage.name || "TMDB Custom List",
              description: firstPage.description || "",
              sort_by: firstPage.sort_by || "original_order.asc",
              item_count: Number(firstPage.item_count ?? firstPage.total_results) || results.length,
              public: firstPage.public !== false,
            },
            results,
            page: 1,
            total_pages: totalPages,
            pages_loaded: pages.length,
            truncated: includeAllPages && totalPages > pageLimit,
          }),
          {
            "Cache-Control":
              "public, max-age=300, s-maxage=300, stale-while-revalidate=1800",
          },
        );
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        return addCorsHeaders(
          Response.json({ error: message, results: [] }, { status: 502 }),
          { "Cache-Control": "no-store" },
        );
      }
    }

    // 9. TMDB Popular — /api/popular?type=movie|tv|anime&media_type=movie|tv&page=1
    if (url.pathname === "/api/popular") {
      const type = url.searchParams.get("type") || "movie";
      const mediaTypeParam = url.searchParams.get("media_type");
      const page = url.searchParams.get("page") || "1";

      try {
        if (type === "anime") {
          if (mediaTypeParam === "movie") {
            const ep = `https://api.themoviedb.org/3/discover/movie?api_key=${tmdbKey}&with_genres=16&with_original_language=ja&sort_by=popularity.desc&page=${page}`;
            const res = await fetch(ep, {
              signal: AbortSignal.timeout(8000),
              cf: { cacheTtl: 3600, cacheEverything: true },
            } as any);
            if (!res.ok) throw new Error(`TMDB ${res.status}`);
            const data: any = await res.json();
            const items = mapTmdbResults(
              (data.results || []).map((r: any) => ({
                ...r,
                media_type: "movie",
              })),
              "anime",
            );
            return addCorsHeaders(
              Response.json({
                results: items,
                page: data.page,
                total_pages: data.total_pages,
              }),
              {
                "Cache-Control":
                  "public, max-age=1800, s-maxage=3600, stale-while-revalidate=86400",
              },
            );
          } else if (mediaTypeParam === "tv") {
            const ep = `https://api.themoviedb.org/3/discover/tv?api_key=${tmdbKey}&with_genres=16&with_original_language=ja&sort_by=popularity.desc&page=${page}`;
            const res = await fetch(ep, {
              signal: AbortSignal.timeout(8000),
              cf: { cacheTtl: 3600, cacheEverything: true },
            } as any);
            if (!res.ok) throw new Error(`TMDB ${res.status}`);
            const data: any = await res.json();
            const items = mapTmdbResults(
              (data.results || []).map((r: any) => ({
                ...r,
                media_type: "tv",
              })),
              "anime",
            );
            return addCorsHeaders(
              Response.json({
                results: items,
                page: data.page,
                total_pages: data.total_pages,
              }),
              {
                "Cache-Control":
                  "public, max-age=1800, s-maxage=3600, stale-while-revalidate=86400",
              },
            );
          } else {
            // General popular anime: fetch both TV series and movies concurrently
            const [tvRes, movieRes] = await Promise.allSettled([
              fetch(
                `https://api.themoviedb.org/3/discover/tv?api_key=${tmdbKey}&with_genres=16&with_original_language=ja&sort_by=popularity.desc&page=${page}`,
                {
                  signal: AbortSignal.timeout(8000),
                  cf: { cacheTtl: 3600, cacheEverything: true },
                } as any,
              ),
              fetch(
                `https://api.themoviedb.org/3/discover/movie?api_key=${tmdbKey}&with_genres=16&with_original_language=ja&sort_by=popularity.desc&page=${page}`,
                {
                  signal: AbortSignal.timeout(8000),
                  cf: { cacheTtl: 3600, cacheEverything: true },
                } as any,
              ),
            ]);

            if (
              !(tvRes.status === "fulfilled" && tvRes.value.ok) &&
              !(movieRes.status === "fulfilled" && movieRes.value.ok)
            ) {
              throw new Error("TMDB anime requests failed");
            }

            const tvData: any =
              tvRes.status === "fulfilled" && tvRes.value.ok
                ? await tvRes.value.json()
                : { results: [] };
            const movieData: any =
              movieRes.status === "fulfilled" && movieRes.value.ok
                ? await movieRes.value.json()
                : { results: [] };

            const rawTv = (tvData.results || []).map((r: any) => ({
              ...r,
              media_type: "tv",
            }));
            const rawMovies = (movieData.results || []).map((r: any) => ({
              ...r,
              media_type: "movie",
            }));

            const merged = [...rawTv, ...rawMovies].sort(
              (a, b) => (b.popularity || 0) - (a.popularity || 0),
            );
            const items = mapTmdbResults(merged, "anime");

            return addCorsHeaders(
              Response.json({
                results: items,
                page: Number(page),
                total_pages: Math.max(
                  tvData.total_pages || 1,
                  movieData.total_pages || 1,
                ),
              }),
              {
                "Cache-Control":
                  "public, max-age=1800, s-maxage=3600, stale-while-revalidate=86400",
              },
            );
          }
        }

        let endpoint: string;
        const genreIds = url.searchParams.get("with_genres") || "";
        if (type === "tv") {
          endpoint = genreIds
            ? `https://api.themoviedb.org/3/discover/tv?api_key=${tmdbKey}&sort_by=popularity.desc&with_genres=${encodeURIComponent(genreIds)}&page=${page}`
            : `https://api.themoviedb.org/3/tv/popular?api_key=${tmdbKey}&page=${page}`;
        } else {
          endpoint = genreIds
            ? `https://api.themoviedb.org/3/discover/movie?api_key=${tmdbKey}&sort_by=popularity.desc&with_genres=${encodeURIComponent(genreIds)}&page=${page}`
            : `https://api.themoviedb.org/3/movie/popular?api_key=${tmdbKey}&page=${page}`;
        }

        const res = await fetch(endpoint, {
          signal: AbortSignal.timeout(8000),
          cf: { cacheTtl: 3600, cacheEverything: true },
        } as any);
        if (!res.ok) throw new Error(`TMDB ${res.status}`);
        const data: any = await res.json();
        const items = mapTmdbResults(data.results || [], type as any);
        return addCorsHeaders(
          Response.json({
            results: items,
            page: data.page,
            total_pages: data.total_pages,
          }),
          {
            "Cache-Control":
              "public, max-age=1800, s-maxage=3600, stale-while-revalidate=86400",
          },
        );
      } catch (err: unknown) {
        return addCorsHeaders(
          Response.json({ error: String(err), results: [] }, { status: 502 }),
          {
            "Cache-Control": "no-store",
          },
        );
      }
    }

    // 10. TMDB Search — /api/search?query=...&page=1
    if (url.pathname === "/api/search") {
      const query = url.searchParams.get("query") || "";
      const page = url.searchParams.get("page") || "1";
      if (!query.trim()) return addCorsHeaders(Response.json({ results: [] }));
      const endpoint = `https://api.themoviedb.org/3/search/multi?api_key=${tmdbKey}&query=${encodeURIComponent(query)}&include_adult=false&page=${page}`;
      try {
        const res = await fetch(endpoint, {
          signal: AbortSignal.timeout(8000),
          cf: { cacheTtl: 600, cacheEverything: true },
        } as any);
        if (!res.ok) throw new Error(`TMDB ${res.status}`);
        const data: any = await res.json();
        const items = mapTmdbResults(
          (data.results || []).filter(
            (r: any) => r.media_type === "movie" || r.media_type === "tv",
          ),
          "all",
        );
        return addCorsHeaders(
          Response.json({
            results: items,
            page: data.page,
            total_pages: data.total_pages,
          }),
          {
            "Cache-Control":
              "public, max-age=300, s-maxage=600, stale-while-revalidate=1800",
          },
        );
      } catch (err: unknown) {
        return addCorsHeaders(
          Response.json({ error: String(err), results: [] }, { status: 502 }),
          {
            "Cache-Control": "no-store",
          },
        );
      }
    }

    // TMDB season details, including episode names, runtimes and still images.
    if (url.pathname === "/api/season") {
      const id = url.searchParams.get("id") || "";
      const seasonNumber = url.searchParams.get("season") || "";
      if (!/^\d+$/.test(id) || !/^\d+$/.test(seasonNumber)) {
        return addCorsHeaders(
          Response.json({ error: "Numeric TMDB id and season are required", result: null }, { status: 400 }),
        );
      }
      try {
        const endpoint =
          "https://api.themoviedb.org/3/tv/" +
          id +
          "/season/" +
          seasonNumber +
          "?api_key=" +
          encodeURIComponent(tmdbKey) +
          "&language=en-US";
        const response = await fetch(endpoint, {
          signal: AbortSignal.timeout(8000),
          cf: { cacheTtl: 86400, cacheEverything: true },
        } as any);
        if (!response.ok) throw new Error("TMDB season request failed with status " + response.status);
        const data: any = await response.json();
        const episodes = Array.isArray(data.episodes)
          ? data.episodes.map((episode: any) => ({
              episode_number: Number(episode.episode_number) || 0,
              name: episode.name || "Untitled episode",
              overview: episode.overview || "",
              still_path: episode.still_path
                ? "https://image.tmdb.org/t/p/w500" + episode.still_path
                : undefined,
              runtime: Number(episode.runtime) || undefined,
            }))
          : [];
        return addCorsHeaders(
          Response.json({
            result: {
              season_number: Number(data.season_number) || Number(seasonNumber),
              name: data.name || "Season " + seasonNumber,
              episode_count: Number(data.episodes?.length) || 0,
              episodes,
            },
          }),
          {
            "Cache-Control":
              "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800",
          },
        );
      } catch (err: unknown) {
        return addCorsHeaders(
          Response.json({ error: String(err), result: null }, { status: 502 }),
          { "Cache-Control": "no-store" },
        );
      }
    }

    // 11. TMDB Details — /api/details?type=movie|tv|anime&media_type=movie|tv&id=...
    if (url.pathname === "/api/details") {
      const type = url.searchParams.get("type") || "movie";
      const mediaTypeParam = url.searchParams.get("media_type");
      const id = url.searchParams.get("id") || "";
      if (!id)
        return addCorsHeaders(
          Response.json({ error: "Missing id" }, { status: 400 }),
        );

      const refresh = url.searchParams.has("_refresh");
      const fetchTmdb = async (entity: "movie" | "tv") => {
        const base = `https://api.themoviedb.org/3/${entity}/${id}`;
        const query = `api_key=${tmdbKey}`;
        const options = (fresh: boolean) => ({
          signal: AbortSignal.timeout(12000),
          cf: { cacheTtl: fresh ? 0 : 86400, cacheEverything: !fresh },
        } as any);
        const append = entity === "tv" ? "videos,credits,keywords,content_ratings,images" : "videos,credits,keywords,release_dates,images";
        let res = await fetch(`${base}?${query}&append_to_response=${append}`, options(refresh)).catch(() => null);
        if (!res || (!res.ok && res.status !== 404)) {
          res = await fetch(`${base}?${query}`, options(true));
        }
        if (res.status === 404) return null;
        if (!res.ok) throw new Error(`TMDB ${entity} request failed with status ${res.status}`);
        const data: any = await res.json();
        if (!Array.isArray(data.credits?.cast) || !data.credits.cast.length) {
          const credits = await fetch(`${base}/credits?${query}`, options(true)).catch(() => null);
          if (credits?.ok) data.credits = await credits.json();
        }
        return { data, entity };
      };

      try {
        let tmdbRes: { data: any; entity: "movie" | "tv" } | null = null;

        // 1. Explicit media_type parameter takes highest priority
        if (mediaTypeParam === "movie" || mediaTypeParam === "tv") {
          tmdbRes = await fetchTmdb(mediaTypeParam);
        } else if (type === "tv") {
          tmdbRes = await fetchTmdb("tv");
        } else if (type === "movie") {
          tmdbRes = await fetchTmdb("movie");
        }

        // 2. If type === "anime" or initial query returned 404/not found, try fallback
        if (!tmdbRes) {
          // Try movie first (covers anime films like Spirited Away, Your Name)
          tmdbRes = await fetchTmdb("movie");
          // Fall back to tv (covers anime series like Attack on Titan, Solo Leveling)
          if (!tmdbRes) {
            tmdbRes = await fetchTmdb("tv");
          }
        }

        if (!tmdbRes) {
          throw new Error(`TMDB item not found for ID ${id}`);
        }

        const items = mapTmdbResults(
          [{ ...tmdbRes.data, media_type: tmdbRes.entity }],
          type as any,
        );
        return addCorsHeaders(Response.json({ result: items[0] || null }), {
          "Cache-Control": refresh || !items[0]?.cast?.length ? "no-store" :
            "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800",
        });
      } catch (err: unknown) {
        return addCorsHeaders(
          Response.json({ error: String(err), result: null }, { status: 502 }),
          {
            "Cache-Control": "no-store",
          },
        );
      }
    }

    if (url.pathname === "/api/franchise" && request.method === "GET") {
      const id = url.searchParams.get("id") || "";
      const type = url.searchParams.get("type") === "tv" ? "tv" : "movie";
      if (!/^\d{1,12}$/.test(id)) return addCorsHeaders(Response.json({error:"Invalid ID"}, {status:400}));
      const cacheKey = "metadata/franchise/v10/"+type+"/"+id+".json";
      const saved = await env.ARTWORK_BUCKET?.get(cacheKey).then(o=>o?.json<{savedAt:number;payload:any}>()).catch(()=>undefined);
      if (saved?.payload?.results?.length && Date.now()-saved.savedAt<86400000) return addCorsHeaders(Response.json(saved.payload),{"Cache-Control":"public, max-age=300"});
      const deadline = Date.now()+18000;
      let budget = 45;
      const resolve = async (): Promise<Response> => {
      try {
        const get = async (path:string) => {
          if (--budget<0 || Date.now()>=deadline) throw new Error("Franchise budget exhausted");
          const response = await fetch("https://api.themoviedb.org/3/" + path + (path.includes("?") ? "&" : "?") + "api_key=" + encodeURIComponent(tmdbKey) + "&language=en-US", {signal:AbortSignal.timeout(Math.max(1,Math.min(4000,deadline-Date.now()))),cf:{cacheTtl:86400,cacheEverything:true}} as any);
          if (!response.ok) throw new Error("TMDB unavailable");
          return await response.json() as any;
        };
        const movie = await get(type + "/" + id);
        const collection = movie.belongs_to_collection?.id ? await get("collection/" + movie.belongs_to_collection.id).catch(()=>null) : null;
        type Part = {id:number;type:string;title:string;release_date:string;vote_average:number;kpId?:number;externalUrl?:string;imdbId?:string;aliases?:string[];poster_path?:string;genre?:string};
        const artwork = (p:any) => ({poster_path: typeof p?.poster_path==="string" ? p.poster_path : undefined, genre: p?.genres?.[0]?.name || ({28:"Action",12:"Adventure",16:"Animation",35:"Comedy",80:"Crime",99:"Documentary",18:"Drama",10751:"Family",14:"Fantasy",36:"History",27:"Horror",10402:"Music",9648:"Mystery",10749:"Romance",878:"Science Fiction",53:"Thriller",10752:"War",37:"Western",10759:"Action & Adventure",10765:"Sci-Fi & Fantasy"} as Record<number,string>)[p?.genre_ids?.[0]]});
        const results = new Map<string,Part>();
        const add = (p:any,t:string,kpId?:number,metadata?:any) => {
          if (!Number.isInteger(p.id) || !(p.title || p.name)) return;
          results.set(t+":"+p.id,{...artwork(p),id:p.id,type:t,title:p.title||p.name,release_date:p.release_date||p.first_air_date||"",vote_average:Number(p.vote_average)||Number(metadata?.ratingKinopoisk)||0,kpId,imdbId:metadata?.imdbId || p.imdb_id,aliases:[p.original_title,p.original_name,metadata?.nameOriginal,metadata?.nameEn,metadata?.nameRu].filter((v):v is string=>typeof v==="string" && !!v)});
        };
        add(movie,type);
        for (const p of collection?.parts || []) add(p,"movie");
        // Independent, bounded discovery using explicit screen-work relationships.
        const wikidataDiscovery = (async () => {
          try {
            const property = type==="tv" ? "P4983" : "P4947";
            const query = `SELECT DISTINCT ?work ?imdb ?film ?tv WHERE {
              ?root wdt:${property} "${id}" .
              { ?root (wdt:P155|wdt:P156|wdt:P4969|^wdt:P4969) ?work . }
              UNION { ?root wdt:P179 ?series . ?work wdt:P179 ?series . ?series wdt:P31/wdt:P279* wd:Q24856 . }
              FILTER(?work != ?root)
              FILTER NOT EXISTS { ?work wdt:P144 ?root }
              FILTER NOT EXISTS { ?root wdt:P144 ?work }
              OPTIONAL { ?work wdt:P345 ?imdb }
              OPTIONAL { ?work wdt:P4947 ?film }
              OPTIONAL { ?work wdt:P4983 ?tv }
              FILTER(BOUND(?film) || BOUND(?tv) || BOUND(?imdb))
            } LIMIT 40`;
            const response = await fetch("https://query.wikidata.org/sparql?format=json&query="+encodeURIComponent(query),{headers:{Accept:"application/sparql-results+json","User-Agent":"ART-Cinema/1.0 (https://shuhart.pages.dev)"},signal:AbortSignal.timeout(5000)});
            if (!response.ok) return "http:"+response.status;
            const data:any = await response.json();
            const rows:any[] = data.results?.bindings || [];
            let count=0;
            await Promise.allSettled(rows.slice(0,12).map(async row=>{
              const film=row.film?.value, tv=row.tv?.value, imdb=row.imdb?.value;
              let p:any, t:string;
              if (/^\d+$/.test(film || "")) { t="movie"; p=await get("movie/"+film); }
              else if (/^\d+$/.test(tv || "")) { t="tv"; p=await get("tv/"+tv); }
              else if (/^tt\d+$/.test(imdb || "")) {
                const found=await get("find/"+imdb+"?external_source=imdb_id");
                t=found.movie_results?.length?"movie":"tv";
                p=found.movie_results?.[0] || found.tv_results?.[0];
              } else return;
              if (p && (p.title || p.name)) { add(p,t,undefined,{imdbId:imdb}); count++; }
            }));
            return "linked:"+count;
          } catch { return "unavailable"; }
        })();
        // Explicit editorial supplements for official editions absent from collection APIs.
        // Never infer franchise membership from a shared title alone.
        const supplements: Record<string, {title:string;year:number;aliases:string[];type?:"movie"|"tv"}[]> = {
          "breaking-bad": [
            {title:"Breaking Bad",year:2008,aliases:["Breaking Bad"],type:"tv"},
            {title:"Breaking Bad: Original Minisodes",year:2009,aliases:["Breaking Bad: Original Minisodes","Breaking Bad: Minisodes"],type:"tv"},
            {title:"Better Call Saul",year:2015,aliases:["Better Call Saul"],type:"tv"},
            {title:"El Camino: A Breaking Bad Movie",year:2019,aliases:["El Camino: A Breaking Bad Movie"],type:"movie"},
            {title:"Better Call Saul Presents: Slippin' Jimmy",year:2022,aliases:["Better Call Saul Presents: Slippin' Jimmy","Slippin' Jimmy"],type:"tv"}
          ],
          "star-wars": [
            {title:"Star Wars: Starfighter",year:2027,aliases:["Star Wars: Starfighter"]},
            {title:"The Mandalorian and Grogu",year:2026,aliases:["The Mandalorian and Grogu","Star Wars: The Mandalorian and Grogu"]},
            {title:"Solo: A Star Wars Story",year:2018,aliases:["Solo: A Star Wars Story"]},
            {title:"Rogue One: A Star Wars Story",year:2016,aliases:["Rogue One: A Star Wars Story"]},
            {title:"The Star Wars Holiday Special",year:1978,aliases:["The Star Wars Holiday Special","Star Wars Holiday Special"]}
          ],
          "john-wick": [
            {title:"Ballerina",year:2025,aliases:["Ballerina","From the World of John Wick: Ballerina"]},
            {title:"Wick Is Pain",year:2025,aliases:["Wick Is Pain"]},
            {title:"John Wick: Extra",year:2023,aliases:["John Wick: Extra"]},
            {title:"The Continental: From the World of John Wick",year:2023,aliases:["The Continental: From the World of John Wick","The Continental"]}
          ],
          "matrix": [{title:"The Animatrix",year:2003,aliases:["The Animatrix"]},{title:"The Matrix Revisited",year:2001,aliases:["The Matrix Revisited"]}],
          "dune-modern": [{title:"Dune: Prophecy",year:2024,aliases:["Dune: Prophecy"]}],
          "422837": [
            {title:"Blade Runner 2099",year:2026,aliases:["Blade Runner 2099"]},
            {title:"Blade Runner: Black Lotus",year:2021,aliases:["Blade Runner: Black Lotus"]},
            {title:"2048: Nowhere to Run",year:2017,aliases:["2048: Nowhere to Run"]},
            {title:"2036: Nexus Dawn",year:2017,aliases:["2036: Nexus Dawn"]},
            {title:"Blade Runner: Black Out 2022",year:2017,aliases:["Blade Runner: Black Out 2022","Blade Runner Black Out 2022"]},
            {title:"Dangerous Days: Making Blade Runner",year:2007,aliases:["Dangerous Days: Making Blade Runner"]},
            {title:"Soldier",year:1998,aliases:["Soldier"]}
          ],
          "middle-earth": [
            {title:"The Lord of the Rings: The Hunt for Gollum",year:2027,aliases:["The Lord of the Rings: The Hunt for Gollum"]},
            {title:"The Lord of the Rings: The War of the Rohirrim",year:2024,aliases:["The Lord of the Rings: The War of the Rohirrim"]},
            {title:"The Lord of the Rings: The Rings of Power",year:2022,aliases:["The Lord of the Rings: The Rings of Power"]}
          ],
          "230": [
            {title:"The Godfather: A Novel for Television",year:1977,aliases:["The Godfather: A Novel for Television","The Godfather Saga","The Godfather: The Complete Novel for Television","Mario Puzo’s The Godfather: The Complete Novel for Television","Mario Puzo's The Godfather: The Complete Novel for Television"]},
            {title:"The Godfather Trilogy: 1901–1980",year:1992,aliases:["The Godfather Trilogy: 1901–1980","The Godfather Trilogy: 1901-1980","The Godfather Trilogy"]},
            {title:"The Godfather Legacy",year:2012,aliases:["The Godfather Legacy"]},

          ]
        };
        const group = ((type==="tv" && ["1396","60059"].includes(id)) || (type==="movie" && id==="559969") || supplements["breaking-bad"].some(e=>e.aliases.some(a=>a.toLowerCase()===(movie.title||movie.name||"").toLowerCase()) && String(movie.release_date||movie.first_air_date||"").startsWith(String(e.year)))) ? "breaking-bad" : (type==="movie" && (Number(collection?.id)===10 || ["11","1891","1892","1893","1894","1895","140607","181808","181812","330459","348350","74849","1228710"].includes(id))) ? "star-wars" : (Number(collection?.id)===404609 || (type==="movie" && ["245891","324552","458156","603692"].includes(id))) ? "john-wick" : (Number(collection?.id)===2344 || (type==="movie" && ["603","604","605","624860"].includes(id))) ? "matrix" : (collection?.id === 726871 || (type==="movie" && ["438631","693134"].includes(id)) || (type==="tv" && id==="90228")) ? "dune-modern" : ([119,121938].includes(Number(collection?.id)) || (type==="movie" && ["120","121","122","49051","57158","122917"].includes(id))) ? "middle-earth" : (collection?.id === 422837 || (type === "movie" && ["78","335984"].includes(id))) ? "422837" : collection?.id === 230 || (type === "movie" && ["238","240","242"].includes(id)) ? "230" : String(collection?.id || "");
        // Resolve the known TV companion directly, independent of search indexing.
        if (group==="dune-modern" && ![...results.values()].some(p=>p.title==="Dune: Prophecy")) {
          const companion = await get("tv/90228").catch(()=>null);
          if (companion?.name==="Dune: Prophecy") add(companion,"tv");
        }
        const normalize = (v:string) => v.toLowerCase().replace(/[^a-z0-9]/g,"");
        await Promise.allSettled((supplements[group] || []).map(async (entry,index)=>{
          const names = entry.aliases.map(normalize);
          const existing = [...results.values()].find(p=>p.release_date.startsWith(String(entry.year)) && names.includes(normalize(p.title)));
          if (existing && existing.vote_average>0 && existing.id>0) return;
          const searches = await Promise.allSettled(entry.aliases.map(alias=>get("search/multi?query="+encodeURIComponent(alias))));
          const candidates = searches.flatMap(q=>q.status==="fulfilled"?(q.value?.results||[]):[]).filter((p:any)=>["movie","tv"].includes(p.media_type) && (String(p.release_date||p.first_air_date||"").startsWith(String(entry.year)) || (entry.title==="Blade Runner 2099" && p.media_type==="tv")) && names.includes(normalize(p.title||p.name||"")));
          const exact = candidates.find((p:any)=>Number(p.vote_average)>0) || candidates[0];
          if (exact) {
            if (existing && existing.id<0) for (const [key,p] of results) if (p===existing) results.delete(key);
            add({...exact,title:entry.title,vote_average:Number(exact.vote_average)||existing?.vote_average||0},exact.media_type);
            return;
          }
          if (existing) return;
          const fallbackId = -900000000-index;
          results.set("supplement:"+group+":"+index,{id:fallbackId,type:entry.type || (entry.title==="Blade Runner 2099" || entry.title==="Blade Runner: Black Lotus" || entry.title==="Dune: Prophecy" || entry.title.startsWith("The Continental") || entry.title.endsWith("The Rings of Power"))?"tv":"movie",title:entry.title,release_date:entry.title==="Blade Runner 2099"?"":String(entry.year),vote_average:0,externalUrl:"https://www.imdb.com/find/?q="+encodeURIComponent(entry.title+" "+entry.year)});
        }));
        // A saga is a narrower editorial scope than a shared cinematic universe.
        const infinitySagaIds = [1726,1724,10138,10195,1771,24428,68721,76338,100402,118340,99861,102899,271110,284052,283995,315635,284053,284054,299536,363088,299537,299534,429617];
        if (type==="movie" && infinitySagaIds.includes(Number(id))) {
          const settled = await Promise.allSettled(infinitySagaIds.filter(n=>n!==Number(id)).map(n=>get("movie/"+n)));
          const saga = [movie,...settled.flatMap(p=>p.status==="fulfilled"?[p.value]:[])].map(p=>({...artwork(p),id:p.id,type:"movie",title:p.title,release_date:p.release_date||"",vote_average:Number(p.vote_average)||0})).sort((a,b)=>b.release_date.localeCompare(a.release_date));
          return addCorsHeaders(Response.json({name:"The Infinity Saga",results:saga,providerStatus:"tmdb_saga",complete:saga.length===23}),{"Cache-Control":"no-store"});
        }
        // Editorial saga membership follows the requested 38-project reference.
        const multiverseRows: [number,string,string,number][] = [[85271,"tv","WandaVision",2021],[88396,"tv","The Falcon and the Winter Soldier",2021],[84958,"tv","Loki",2021],[497698,"movie","Black Widow",2021],[91363,"tv","What If...?",2021],[566525,"movie","Shang-Chi and the Legend of the Ten Rings",2021],[524434,"movie","Eternals",2021],[88329,"tv","Hawkeye",2021],[634649,"movie","Spider-Man: No Way Home",2021],[92749,"tv","Moon Knight",2022],[453395,"movie","Doctor Strange in the Multiverse of Madness",2022],[92782,"tv","Ms. Marvel",2022],[616037,"movie","Thor: Love and Thunder",2022],[232125,"tv","I Am Groot",2022],[92783,"tv","She-Hulk: Attorney at Law",2022],[894205,"movie","Werewolf by Night",2022],[505642,"movie","Black Panther: Wakanda Forever",2022],[774752,"movie","The Guardians of the Galaxy Holiday Special",2022],[640146,"movie","Ant-Man and the Wasp: Quantumania",2023],[447365,"movie","Guardians of the Galaxy Vol. 3",2023],[114472,"tv","Secret Invasion",2023],[609681,"movie","The Marvels",2023],[122226,"tv","Echo",2024],[533535,"movie","Deadpool & Wolverine",2024],[138501,"tv","Agatha All Along",2024],[138503,"tv","Your Friendly Neighborhood Spider-Man",2025],[822119,"movie","Captain America: Brave New World",2025],[202555,"tv","Daredevil: Born Again",2025],[986056,"movie","Thunderbolts*",2025],[114471,"tv","Ironheart",2025],[617126,"movie","The Fantastic Four: First Steps",2025],[241388,"tv","Eyes of Wakanda",2025],[138505,"tv","Marvel Zombies",2025],[203085,"tv","Wonder Man",2026],[0,"movie","The Punisher: One Last Kill",2026],[0,"movie","Spider-Man: Brand New Day",2026],[0,"tv","VisionQuest",2026],[1003596,"movie","Avengers: Doomsday",2026]];
        const sagaNormalize = (v:string)=>v.toLowerCase().replace(/[^a-z0-9]/g,"");
        const multiverseRoot = multiverseRows.some(([n,t,title])=>t===type && ((n>0 && n===Number(id)) || sagaNormalize(title)===sagaNormalize(movie.title||movie.name||"")));
        if (multiverseRoot) {
          const saga: Part[] = [];
          for (let offset=0;offset<multiverseRows.length;offset+=5) {
            const batch = await Promise.all(multiverseRows.slice(offset,offset+5).map(async ([n,t,title,year],index)=>{
              let p = n>0 ? await get(t+"/"+n).catch(()=>null) : null;
              if (p && sagaNormalize(p.title||p.name||"")!==sagaNormalize(title)) p=null;
              if (!p && t===type && sagaNormalize(movie.title||movie.name||"")===sagaNormalize(title)) p=movie;
              if (!p) {
                const found = await get("search/"+t+"?query="+encodeURIComponent(title)).catch(()=>null);
                const matches = (found?.results || []).filter((candidate:any)=>sagaNormalize(candidate.title||candidate.name||"")===sagaNormalize(title) && String(candidate.release_date||candidate.first_air_date||"").startsWith(String(year)));
                if (matches.length===1) p=matches[0];
              }
              return {...artwork(p),id:p?.id || -910000000-offset-index,type:t,title:p?.title||p?.name||title,release_date:p?.release_date||p?.first_air_date||String(year),vote_average:Number(p?.vote_average)||0,...(!p?{externalUrl:"https://www.themoviedb.org/search?query="+encodeURIComponent(title)}:{})};
            }));
            saga.push(...batch);
          }
          return addCorsHeaders(Response.json({name:"The Multiverse Saga",results:saga.reverse(),providerStatus:"tmdb_saga"}),{"Cache-Control":"no-store"});
        }
        // TMDB discovery independent of Kinopoisk: use explicit universe/franchise
        // keywords, not generic plot keywords or shared source novels.
        try {
          const keywordData = await get(type+"/"+id+"/keywords");
          const keywords = (keywordData.keywords || keywordData.results || []) as any[];
          const specific = keywords.filter(k=>Number.isInteger(k.id) && /\b(saga|film series|franchise)\b/i.test(k.name || "") && !/\b(universe|shared universe)\b/i.test(k.name || "") && !/^(franchise|cinematic universe|film universe|shared universe)$/i.test(String(k.name).trim())).slice(0,2);
          const discoveries = await Promise.allSettled(specific.flatMap(k=>["movie","tv"].map(async t=>{
            const data = await get("discover/"+t+"?with_keywords="+k.id+"&include_adult=false");
            for (const p of (data.results || []).slice(0,20)) add(p,t);
          })));
        } catch { /* Preserve collection results on discovery failure. */ }
        let providerStatus = "missing_key";
        if (env.KINOPOISK_API_KEY) try {
          const kp = async (path:string) => {
            if (--budget<0 || Date.now()>=deadline) throw new Error("Franchise budget exhausted");
            const response = await fetch("https://kinopoiskapiunofficial.tech/api/v2.2/films"+path,{headers:{"X-API-KEY":env.KINOPOISK_API_KEY!,"Accept":"application/json"},signal:AbortSignal.timeout(Math.max(1,Math.min(4000,deadline-Date.now())))});
            if (!response.ok) throw new Error("Kinopoisk HTTP "+response.status);
            return await response.json() as any;
          };
          providerStatus = "lookup_started";
          const external = movie.imdb_id ? movie : await get(type+"/"+id+"/external_ids");
          let matches:any[] = [];
          if (/^tt\d+$/.test(external.imdb_id || "")) {
            try { matches = (await kp("?imdbId="+encodeURIComponent(external.imdb_id))).items || []; }
            catch (error) { if (!(error instanceof Error) || error.message !== "Kinopoisk HTTP 400") throw error; }
          }
          let match = matches.find((p:any)=>p.imdbId===external.imdb_id);
          if (!match) {
            providerStatus = "keyword_lookup";
            const title = movie.original_title || movie.original_name || movie.title || movie.name;
            const year = Number((movie.release_date || movie.first_air_date || "").slice(0,4));
            const candidates = (await kp("?keyword="+encodeURIComponent(title)+"&page=1")).items || [];
            match = candidates.find((p:any)=>p.imdbId && p.imdbId===external.imdb_id);
            if (!match) {
              const exact = candidates.filter((p:any)=>Number(p.year)===year && [p.nameOriginal,p.nameEn].some(n=>typeof n==="string" && n.toLowerCase()===title.toLowerCase()));
              if (exact.length===1) {
                const detail = await kp("/"+exact[0].kinopoiskId);
                if (!detail.imdbId || detail.imdbId===external.imdb_id) match=exact[0];
              }
            }
          }
          providerStatus = match?.kinopoiskId ? "matched" : "no_match";
          if (match?.kinopoiskId) {
            providerStatus = "related_lookup";
            // Follow one additional level of explicit franchise relationships.
            // Bound the fan-out and preserve first-level results on partial failure.
            const relatedFor = async (kpId:number,timeout:number) => {
              if (--budget<0 || Date.now()>=deadline) throw new Error("Franchise budget exhausted");
              const response = await fetch("https://kinopoiskapiunofficial.tech/api/v2.1/films/"+kpId+"/sequels_and_prequels",{headers:{"X-API-KEY":env.KINOPOISK_API_KEY!,"Accept":"application/json"},signal:AbortSignal.timeout(Math.max(1,Math.min(timeout,deadline-Date.now())))});
              if (!response.ok) throw new Error("Kinopoisk HTTP "+response.status);
              const data = await response.json() as any;
              const rows = Array.isArray(data) ? data : (data.items || data.films || []);
              return rows.filter((p:any)=>Number.isInteger(p.filmId) && ["SEQUEL","PREQUEL","SPIN_OFF","SPINOFF"].includes(String(p.relationType || "").toUpperCase()));
            };
            const first = await relatedFor(match.kinopoiskId,5000);
            // A remake/reboot edge must not connect otherwise separate continuities.
            // The provider relation allowlist above applies at every traversal level.
            const linked = new Map<number,any>(first.map((p:any)=>[p.filmId,p]));
            // Expand only through sequel/prequel edges, not spin-offs which can
            // themselves belong to a separate adaptation or crossover.
            const second = await Promise.allSettled(first.filter((p:any)=>["SEQUEL","PREQUEL"].includes(String(p.relationType || "").toUpperCase())).slice(0,3).map((p:any)=>relatedFor(p.filmId,2000)));
            for (const branch of second) if (branch.status==="fulfilled") for (const p of branch.value) {
              if (p.filmId!==match.kinopoiskId && !linked.has(p.filmId)) linked.set(p.filmId,p);
            }
            const links = [...linked.values()].slice(0,Math.min(20,Math.max(0,Math.floor((budget-12)/2))));
            providerStatus = "related_count:" + links.length;
            for (let i=0;i<links.length;i+=10) await Promise.allSettled(links.slice(i,i+10).map(async (link:any)=>{
              const detail = await kp("/"+link.filmId).catch(()=>link);
              const found = detail.imdbId ? await get("find/"+encodeURIComponent(detail.imdbId)+"?external_source=imdb_id").catch(()=>null) : null;
              const p = found?.movie_results?.[0] || found?.tv_results?.[0];
              if (p) { add(p,found.movie_results?.length?"movie":"tv",link.filmId,detail); return; }
              const title = detail.nameOriginal || detail.nameEn || link.nameOriginal || link.nameEn || detail.nameRu || link.nameRu;
              if (!title) return;
              const year = String(detail.year || link.year || "");
              if ([...results.values()].some(p=>p.title.toLowerCase()===title.toLowerCase() && (!year || p.release_date.startsWith(year)))) return;
              results.set("kp:"+link.filmId,{id:-link.filmId,type:"movie",title,release_date:year,vote_average:Number(detail.ratingKinopoisk)||0,kpId:link.filmId,imdbId:detail.imdbId,aliases:[detail.nameOriginal,detail.nameEn,detail.nameRu].filter((v):v is string=>typeof v==="string" && !!v),externalUrl:"https://www.kinopoisk.ru/film/"+link.filmId+"/"});
            }));
          }
        } catch (error) { providerStatus = error instanceof Error && /^Kinopoisk HTTP \d+$/.test(error.message) ? providerStatus + ": " + error.message : providerStatus + ": provider_request_failed"; console.warn("Franchise Kinopoisk lookup failed", providerStatus); }
        // A shared media franchise or literary series alone does not establish
        // screen continuity. Do not import its entire membership into a film series.
        const wikidataStatus = await wikidataDiscovery;
        // Known false continuity edge: Aile is a separate Turkish adaptation.
        const sopranosRoot = /^(the sopranos|the many saints of newark|wise guy: david chase and the sopranos)$/i.test(movie.title || movie.name || "");
        if (sopranosRoot) {
          for (const [key,p] of results) if (p.release_date.startsWith("2023") && /^(the family|aile)$/i.test(p.title)) results.delete(key);
          const doc = await get("search/tv?query="+encodeURIComponent("Wise Guy: David Chase and The Sopranos")).catch(()=>null);
          const match = doc?.results?.find((p:any)=>normalize(p.name || "")==="wiseguydavidchaseandthesopranos" && String(p.first_air_date || "").startsWith("2024"));
          if (match) add(match,"tv");
          // Preserve the verified prequel independently of provider relationship filters.
          const prequel = await get("movie/524369").catch(()=>null);
          if (prequel && normalize(prequel.title || "")==="themanysaintsofnewark" && String(prequel.release_date || "").startsWith("2021")) add(prequel,"movie");
        }
        // Respect the film-series scope rather than importing the entire TV universe.
        if (group==="star-wars") {
          const allowed = new Set(["starwars","starwarsepisodeivanewhope","starwarsanewhope","theempirestrikesback","starwarsepisodevtheempirestrikesback","returnofthejedi","starwarsepisodevireturnofthejedi","starwarsepisodeithephantommenace","starwarsepisodeiiattackoftheclones","starwarsepisodeiiirevengeofthesith","starwarstheforceawakens","starwarsthelastjedi","starwarstheriseofskywalker",...supplements["star-wars"].flatMap(p=>p.aliases.map(normalize))]);
          for (const [key,part] of results) if (!(part.id===Number(id)&&part.type===type) && !allowed.has(normalize(part.title))) results.delete(key);
        }
        // Canonicalize alternate names before global deduplication.
        if (group === "230") {
          for (const [key, part] of results) {
            const name = normalize(part.title);
            if (part.release_date.startsWith("1977") && (name.includes("godfather") && (name.includes("novelfortelevision") || name.includes("godfathersaga")))) part.title = "The Godfather: A Novel for Television";
          }
        }
        // Global deduplication: match normalized title/year across providers,
        // preferring the TMDB-backed record and preserving a real provider rating.
        const unique: [string,Part][] = [];
        const namesFor = (p:Part) => new Set([p.title,...(p.aliases || [])].map(normalize).filter(Boolean));
        for (const [key, part] of results) {
          const names = namesFor(part);
          const year = part.release_date.slice(0,4);
          const index = unique.findIndex(([,other])=>{
            if (part.imdbId && other.imdbId && part.imdbId===other.imdbId) return true;
            if (part.kpId && other.kpId && part.kpId===other.kpId) return true;
            if (part.id>0 && other.id>0 && part.type===other.type && part.id===other.id) return true;
            return !!year && year===other.release_date.slice(0,4) && (part.type===other.type || part.id<0 || other.id<0) && [...namesFor(other)].some(n=>names.has(n));
          });
          if (index<0) { unique.push([key,part]); continue; }
          const [previousKey,previous] = unique[index];
          const preferCurrent = (part.id===Number(id) && part.type===type) || (previous.id<0 && part.id>0) || (previous.id<0 && part.id<0 && !previous.vote_average && !!part.vote_average);
          const keep = preferCurrent ? part : previous;
          const discard = preferCurrent ? previous : part;
          if (!keep.vote_average && discard.vote_average) keep.vote_average=discard.vote_average;
          keep.poster_path ||= discard.poster_path;
          keep.genre ||= discard.genre;
          keep.kpId ||= discard.kpId;
          keep.imdbId ||= discard.imdbId;
          keep.aliases = [...new Set([...(keep.aliases || []),discard.title,...(discard.aliases || [])])];
          results.delete(preferCurrent ? previousKey : key);
          unique[index] = [preferCurrent ? key : previousKey,keep];
        }
        // Exclude anthology segments when their parent anthology is already listed.
        // Use explicit known segment identities rather than dropping all short films.
        const anthologySegments: Record<string,string[]> = {
          "theanimatrix": ["kidsstory","finalflightoftheosiris","thesecondrenaissanceparti","thesecondrenaissancepartii","program","worldrecord","beyond","adetectivestory","matriculated"]
        };
        const listedTitles = new Set([...results.values()].map(p=>normalize(p.title)));
        const suppressed = new Set<string>();
        for (const [parent, segments] of Object.entries(anthologySegments)) {
          if (listedTitles.has(parent)) for (const segment of segments) suppressed.add(segment);
        }
        for (const [key, part] of results) {
          if (part.id===Number(id) && part.type===type) continue;
          const title = normalize(part.title);
          if (suppressed.has(title) && part.release_date.startsWith("2003")) results.delete(key);
          // Keep named upcoming projects with announced dates; omit undated placeholders.
          else if (!part.release_date && /^(matrix5|thematrix5)$/.test(title)) results.delete(key);
        }
        // Match the requested six-project Godfather franchise listing.
        if (group === "230") {
          for (const [key, part] of results) {
            if (part.release_date.startsWith("2020") && (normalize(part.title).includes("godfathercoda") || part.kpId === 7512633)) results.delete(key);
            else if (part.release_date.startsWith("1977") && ["thegodfathersaga","thegodfatheranovelfortelevision","thegodfatherthecompletenovelfortelevision"].includes(normalize(part.title))) part.title = "The Godfather: A Novel for Television";
          }
        }
        // Keep separate adaptations of the same source material apart.
        const duneModern = new Set(["dune:2021","duneparttwo:2024","dunepartthree:2026","duneprophecy:2024"]);
        const duneClassic = new Set(["dune:1984","frankherbertsdune:2000","frankherbertschildrenofdune:2003","childrenofdune:2003"]);
        const rootSignature = normalize(movie.title || movie.name || "")+":"+String(movie.release_date || movie.first_air_date || "").slice(0,4);
        if (duneModern.has(rootSignature) || duneClassic.has(rootSignature)) {
          const excluded = duneModern.has(rootSignature) ? duneClassic : duneModern;
          for (const [key,part] of results) if (excluded.has(normalize(part.title)+":"+part.release_date.slice(0,4))) results.delete(key);
        }
        // Braveheart and Robert the Bruce are separate historical productions.
        if (type==="movie" && (id==="197" || normalize(movie.title || "")==="robertthebruce")) {
          for (const [key,part] of results) if (part.id!==Number(id) && ["braveheart","robertthebruce"].includes(normalize(part.title))) results.delete(key);
        }
        return addCorsHeaders(Response.json({name:group==="breaking-bad"?"Breaking Bad Collection":group==="star-wars"?"Star Wars Collection":collection?.name || (movie.title||movie.name)+" Collection",results:[...results.values()].sort((a,b)=>b.release_date.localeCompare(a.release_date)),providerStatus,wikidataStatus}),{"Cache-Control":"no-store"});
      } catch {
        return addCorsHeaders(Response.json({results:[]},{status:502}),{"Cache-Control":"no-store"});
      }
      };
      const refresh = async () => {
      const response = await resolve();
      const payload = await response.clone().json().catch(()=>null) as any;
      if (saved?.payload?.results?.length && (!response.ok || !Array.isArray(payload?.results) || payload.results.length<saved.payload.results.length)) {
        return addCorsHeaders(Response.json(saved.payload),{"Cache-Control":"public, max-age=60"});
      }
      if (response.ok && payload?.results?.length>1 && payload.complete!==false && Date.now()<deadline) {
        await env.ARTWORK_BUCKET?.put(cacheKey,JSON.stringify({savedAt:Date.now(),payload})).catch(()=>{});
      }
      return response;
      };
      if (saved?.payload?.results?.length) {
        ctx.waitUntil(refresh().catch(()=>{}));
        return addCorsHeaders(Response.json(saved.payload),{"Cache-Control":"public, max-age=60"});
      }
      return refresh();
    }

    // 12. TMDB recommendations for the Related shelf.
    if (url.pathname === "/api/related") {
      const id = url.searchParams.get("id") || "";
      const mediaType = url.searchParams.get("media_type") === "tv" ? "tv" : "movie";
      const hint = url.searchParams.get("type") || mediaType;
      if (!/^\d+$/.test(id)) {
        return addCorsHeaders(
          Response.json({ error: "A numeric TMDB ID is required", results: [] }, { status: 400 }),
          { "Cache-Control": "no-store" },
        );
      }
      try {
        const fetchRelated = async (endpoint: "recommendations" | "similar") => {
          const response = await fetch(
            `https://api.themoviedb.org/3/${mediaType}/${id}/${endpoint}?api_key=${tmdbKey}&language=en-US&page=1`,
            {
              signal: AbortSignal.timeout(8000),
              cf: { cacheTtl: 3600, cacheEverything: true },
            } as any,
          );
          if (!response.ok) throw new Error(`TMDB related request failed with status ${response.status}`);
          return await response.json() as any;
        };
        const meta = async (path:string) => { try {const res=await fetch("https://api.themoviedb.org/3/"+path+(path.includes("?")?"&":"?")+"api_key="+encodeURIComponent(tmdbKey),{signal:AbortSignal.timeout(3500),cf:{cacheTtl:86400,cacheEverything:true}} as any);return res.ok?await res.json() as any:null;}catch{return null;}};
        const [initial,source] = await Promise.all([fetchRelated("recommendations"),meta(mediaType+"/"+id+"?append_to_response=keywords")]);
        let data = initial;
        if (!Array.isArray(data.results) || data.results.length === 0) {
          data = await fetchRelated("similar");
        }
        const rows:any[] = Array.isArray(data.results)?data.results:[];
        const genres = new Set<number>((source?.genres||[]).map((g:any)=>g.id));
        const keywords = new Set<number>((source?.keywords?.keywords||source?.keywords?.results||[]).map((k:any)=>k.id));
        const ranked = await Promise.all(rows.map(async (row:any,index:number)=>{
          const detail = keywords.size ? await meta(mediaType+"/"+row.id+"/keywords") : null;
          const overlap = (detail?.keywords||detail?.results||[]).filter((k:any)=>keywords.has(k.id)).length;
          const genreScore = (row.genre_ids||[]).filter((g:number)=>genres.has(g)).length / Math.max(1,genres.size);
          return {row,score:genreScore*5+Math.min(overlap,5)*1.5+(Number(row.vote_average)||0)/10-index*.015};
        }));
        ranked.sort((a,b)=>b.score-a.score);
        const results = mapTmdbResults(ranked.map(x=>x.row), hint as BrowseType);
        return addCorsHeaders(Response.json({ results }), {
          "Cache-Control": "public, max-age=1800, s-maxage=3600, stale-while-revalidate=86400",
        });
      } catch (err: unknown) {
        return addCorsHeaders(
          Response.json({ error: String(err), results: [] }, { status: 502 }),
          { "Cache-Control": "no-store" },
        );
      }
    }

    if (url.pathname === "/api/person-awards" && request.method === "GET") {
      const id = url.searchParams.get("id") || "";
      if (!/^\d{1,12}$/.test(id)) return addCorsHeaders(Response.json({error:"Invalid person ID"}, {status:400}));
      try {
        const page = await fetch(`https://www.themoviedb.org/person/${id}?language=en-US`, {signal:AbortSignal.timeout(8000), headers:{Accept:"text/html","Accept-Language":"en-US"}});
        if (!page.ok) throw Error("TMDB page unavailable");
        const html = await page.text();
        const plain = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi," ").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi," ").replace(/<[^>]+>/g," ").replace(/&nbsp;|&#160;/gi," ").replace(/\s+/g," ");
        const match = plain.match(/\bAwards\s+(\d[\d,]*)\s+Wins?\s*(?:[|·•–-]\s*)?(\d[\d,]*)\s+Nominations?\b/i);
        if (!match) throw Error("TMDB awards not published in page");
        const wins = Number(match[1].replace(/,/g,""));
        const nominations = Number(match[2].replace(/,/g,""));
        if (!Number.isSafeInteger(wins) || !Number.isSafeInteger(nominations)) throw Error("Invalid awards");
        return addCorsHeaders(Response.json({id:Number(id),wins,nominations,source:"TMDB"}), {"Cache-Control":"public, max-age=3600"});
      } catch {
        return addCorsHeaders(Response.json({error:"TMDB awards unavailable"}, {status:502}), {"Cache-Control":"no-store"});
      }
    }

    if (url.pathname === "/api/person" && request.method === "GET") {
      const id = url.searchParams.get("id") || "";
      if (!/^\d{1,12}$/.test(id)) return addCorsHeaders(Response.json({error:"Invalid person ID"}, {status:400}));
      try {
        const personFetch = async (suffix: string) => {
          const response = await fetch(`https://api.themoviedb.org/3/person/${id}${suffix}?api_key=${encodeURIComponent(tmdbKey)}&language=en-US`, {signal:AbortSignal.timeout(12000)});
          if (!response.ok) throw new Error("TMDB person " + response.status);
          return await response.json() as any;
        };
        const [bio, creditsResult, external] = await Promise.allSettled([personFetch(""), personFetch("/combined_credits"), personFetch("/external_ids")]);
        if (bio.status === "rejected" && creditsResult.status === "rejected") throw new Error("Person and credits unavailable");
        const p = {...(bio.status === "fulfilled" ? bio.value : {}), external_ids:external.status === "fulfilled" ? external.value : {}};
        const creditsData = creditsResult.status === "fulfilled" ? creditsResult.value : {};
        const cast: any[] = Array.isArray(creditsData.cast) ? creditsData.cast : [];
        const crew: any[] = Array.isArray(creditsData.crew) ? creditsData.crew : [];
        const group = (items: any[]) => mapTmdbResults([...new Map(items.filter(x => x.media_type === "movie" || x.media_type === "tv").map(x => [x.media_type+":"+x.id,x])).values()].sort((a,b)=>(b.popularity||0)-(a.popularity||0)), "all");
        const family = (x: any) => (x.genre_ids || []).some((id: number) => id === 10751 || id === 10762 || id === 16);
        const voice = (x: any) => /\bvoice\b|dubbing/i.test(x.character || "");
        const groups = [
          {title:"Movies",items:group(cast.filter(x=>x.media_type==="movie"))},
          {title:"Shows",items:group(cast.filter(x=>x.media_type==="tv"))},
          {title:"Director",items:group(crew.filter(x=>x.job==="Director" || x.job==="Co-Director"))},
          {title:"Writer",items:group(crew.filter(x=>x.department==="Writing"||x.job==="Creator"))},
          {title:"Producer",items:group(crew.filter(x=>/producer/i.test(x.job||"")))},
          {title:"Voice Acting",items:group(cast.filter(voice))},
          {title:"Kids & Family",items:group(cast.filter(family))},
          {title:"Composer",items:group(crew.filter(x=>["Original Music Composer","Composer","Music"].includes(x.job)))}
        ].filter(g=>g.items.length);
        const credits = [...cast, ...crew];
        const unique = [...new Map(credits.filter(x => x.media_type === "movie" || x.media_type === "tv").map(x => [x.media_type+":"+x.id,x])).values()].sort((a,b)=>(b.popularity||0)-(a.popularity||0));
        return addCorsHeaders(Response.json({social:{facebook:p.external_ids?.facebook_id || null, twitter:p.external_ids?.twitter_id || null, instagram:p.external_ids?.instagram_id || null, tiktok:p.external_ids?.tiktok_id || null}, name:p.name, biography:p.biography, birthday:p.birthday, deathday:p.deathday, place_of_birth:p.place_of_birth, known_for_department:p.known_for_department, profile_path:p.profile_path ? "https://image.tmdb.org/t/p/w500"+p.profile_path : null, groups, results:mapTmdbResults(unique,"all")}), {"Cache-Control":bio.status === "fulfilled" && creditsResult.status === "fulfilled" ? "public, max-age=300" : "no-store"});
      } catch { return addCorsHeaders(Response.json({error:"Person information unavailable"}, {status:502}), {"Cache-Control":"no-store"}); }
    }

    // Default 404
    return addCorsHeaders(
      Response.json({ error: "Endpoint not found" }, { status: 404 }),
    );
  },
};

// ─── TMDB → MediaItem mapper ─────────────────────────────────────────────────
type BrowseType = "all" | "movie" | "tv" | "anime";

function mapTmdbResults(results: any[], hint: BrowseType) {
  return results
    .filter((r: any) => r.poster_path) // skip items with no image
    .map((r: any) => {
      const isTv =
        r.media_type === "tv" ||
        r.first_air_date !== undefined ||
        r.number_of_seasons !== undefined ||
        Boolean(r.seasons?.length);
      const isMovie = !isTv;
      const media_type: "movie" | "tv" = isMovie ? "movie" : "tv";

      const isAnime =
        hint === "anime" ||
        (r.genre_ids?.includes(16) &&
          (r.origin_country?.includes("JP") || r.original_language === "ja")) ||
        (r.genres?.some((g: any) => g.id === 16) &&
          r.original_language === "ja");

      const type = isAnime ? "anime" : isMovie ? "movie" : "tv";

      // Genre list — prefer full genre objects if present (from /details), else map IDs
      const genreNames: string[] = r.genres
        ? r.genres.map((g: any) => g.name)
        : mapGenreIds(r.genre_ids || [], isMovie);

      if (isAnime && !genreNames.includes("Anime")) genreNames.unshift("Anime");

      // Extended title metadata supplied by TMDB's append_to_response endpoint.
      const keywordItems = Array.isArray(r.keywords?.keywords)
        ? r.keywords.keywords
        : Array.isArray(r.keywords?.results)
          ? r.keywords.results
          : [];
      const releaseRows = Array.isArray(r.release_dates?.results)
        ? r.release_dates.results
        : [];
      const usReleaseRow = releaseRows.find((country: any) => country.iso_3166_1 === "US");
      const releaseEntries = Array.isArray(usReleaseRow?.release_dates)
        ? usReleaseRow.release_dates
        : [];
      const certification =
        r.content_ratings?.results?.find((entry: any) => entry.iso_3166_1 === "US")?.rating ||
        releaseEntries.find((entry: any) => entry.certification)?.certification ||
        undefined;
      const titleLogos = Array.isArray(r.images?.logos) ? r.images.logos : [];
      const chosenLogo =
        titleLogos.filter((logo: any) => logo.iso_639_1 === "en").sort((a: any,b: any) => Number(Number(b.aspect_ratio || (b.width / b.height)) >= 2.5) - Number(Number(a.aspect_ratio || (a.width / a.height)) >= 2.5) || Number(b.vote_count || 0) - Number(a.vote_count || 0) || Number(b.vote_average || 0) - Number(a.vote_average || 0) || Number(b.width || 0) - Number(a.width || 0))[0] ||
        titleLogos.find((logo: any) => logo.iso_639_1 === null) ||
        titleLogos[0];
      const logoPath =
        typeof chosenLogo?.file_path === "string" && chosenLogo.file_path.startsWith("/")
          ? "https://image.tmdb.org/t/p/w500" + chosenLogo.file_path
          : undefined;
      const videos = (Array.isArray(r.videos?.results) ? r.videos.results : [])
        .filter((video: any) => video.site === "YouTube" && video.key)
        .sort((left: any, right: any) =>
          Number(Boolean(right.official)) - Number(Boolean(left.official)) ||
          Number(right.type === "Trailer") - Number(left.type === "Trailer") ||
          String(right.published_at || "").localeCompare(String(left.published_at || "")),
        )
        .slice(0, 12)
        .map((video: any) => ({
          id: String(video.id || video.key),
          key: String(video.key),
          name: String(video.name || "Video"),
          site: String(video.site || "YouTube"),
          type: String(video.type || "Video"),
          official: Boolean(video.official),
        }));
      const cast = (Array.isArray(r.credits?.cast) ? r.credits.cast : [])
        .slice(0, 16)
        .map((person: any) => ({
          id: Number(person.id),
          name: String(person.name || ""),
          character: String(person.character || ""),
          profile_path: person.profile_path
            ? "https://image.tmdb.org/t/p/w185" + person.profile_path
            : undefined,
        }));
      const crew = (Array.isArray(r.credits?.crew) ? r.credits.crew : [])
        .filter((person: any) =>
          ["Director", "Writer", "Screenplay", "Story", "Creator", "Original Music Composer", "Composer", "Music"].includes(person.job),
        )
        .map((person: any) => ({
          id: Number(person.id),
          name: String(person.name || ""),
          job: String(person.job || ""),
          profile_path: person.profile_path ? "https://image.tmdb.org/t/p/w342" + person.profile_path : undefined,
        }));
      if (Array.isArray(r.created_by)) {
        for (const creator of r.created_by) {
          if (!crew.some((person: any) => person.id === Number(creator.id))) {
            crew.push({
              id: Number(creator.id),
              name: String(creator.name || ""),
              job: "Creator",
            });
          }
        }
      }

      return {
        id: r.id,
        title: r.title || r.name || "Untitled",
        original_title: r.original_title || r.original_name || undefined,
        type,
        media_type,
        overview: r.overview || "No synopsis available.",
        poster_path: `https://image.tmdb.org/t/p/w500${r.poster_path}`,
        backdrop_path: r.backdrop_path
          ? `https://image.tmdb.org/t/p/original${r.backdrop_path}`
          : `https://image.tmdb.org/t/p/w500${r.poster_path}`,
        logo_path: logoPath,
        vote_average: Math.round((r.vote_average || 0) * 10) / 10,
        vote_count: r.vote_count || 0,
        release_date: r.release_date || r.first_air_date || "",
        genres: genreNames,
        tagline: r.tagline || undefined,
        featured: (r.vote_average || 0) >= 7.5 && !!r.backdrop_path,
        runtime: Number(r.runtime || r.episode_run_time?.[0]) || undefined,
        status: r.status || undefined,
        original_language: r.original_language || undefined,
        certification: certification || undefined,
        homepage: r.homepage || undefined,
        imdb_id: r.imdb_id || undefined,
        budget: Number(r.budget) || undefined,
        revenue: Number(r.revenue) || undefined,
        production_companies: Array.isArray(r.production_companies)
          ? r.production_companies.map((company: any) => company.name).filter(Boolean)
          : [],
        production_countries: Array.isArray(r.production_countries)
          ? r.production_countries.map((country: any) => country.name).filter(Boolean)
          : [],
        spoken_languages: Array.isArray(r.spoken_languages)
          ? r.spoken_languages.map((language: any) => language.english_name || language.name).filter(Boolean)
          : [],
        networks: Array.isArray(r.networks)
          ? r.networks.map((network: any) => network.name).filter(Boolean)
          : [],
        keywords: keywordItems.map((keyword: any) => keyword.name).filter(Boolean).slice(0, 30),
        cast,
        crew,
        videos,
        seasons_count:
          r.number_of_seasons ||
          (r.seasons?.length ? r.seasons.length : undefined),
        seasons: r.seasons || undefined,
      };
    });
}

const MOVIE_GENRES: Record<number, string> = {
  28: "Action",
  12: "Adventure",
  16: "Animation",
  35: "Comedy",
  80: "Crime",
  18: "Drama",
  10751: "Family",
  14: "Fantasy",
  27: "Horror",
  9648: "Mystery",
  10749: "Romance",
  878: "Sci-Fi",
  53: "Thriller",
  10752: "War",
  37: "Western",
};
const TV_GENRES: Record<number, string> = {
  16: "Animation",
  35: "Comedy",
  80: "Crime",
  99: "Documentary",
  18: "Drama",
  10751: "Family",
  10759: "Action & Adventure",
  10762: "Kids",
  9648: "Mystery",
  10763: "News",
  10764: "Reality",
  10765: "Sci-Fi & Fantasy",
  10766: "Soap",
  10767: "Talk",
  10768: "War & Politics",
  37: "Western",
};

function mapGenreIds(ids: number[], isMovie: boolean): string[] {
  const map = isMovie ? MOVIE_GENRES : TV_GENRES;
  return ids.map((id) => map[id]).filter(Boolean);
}
