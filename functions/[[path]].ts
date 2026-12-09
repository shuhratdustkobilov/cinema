/**
 * Cloudflare Pages Functions
 *
 * /pcloud is a narrowly-scoped streaming pass-through for the user's own
 * pCloud Public Folder Direct Links. It preserves byte-range requests so
 * Video.js 10 can seek, and adds same-origin/CORS-safe response headers.
 * All other API routes continue to the private VYLA_WORKER service binding.
 */

interface Env {
  VYLA_WORKER?: Fetcher;
  VYLA_BACKEND_URL?: string;
  VYLA_API_KEY?: string;
}

function pcloudCorsHeaders(): Headers {
  return new Headers({
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    "Access-Control-Allow-Headers": "Range, If-Range, Content-Type",
    "Access-Control-Expose-Headers":
      "Accept-Ranges, Content-Length, Content-Range, Content-Type, ETag, Last-Modified",
    "Access-Control-Max-Age": "86400",
    "Cache-Control": "private, no-store",
    "Timing-Allow-Origin": "*",
  });
}

async function handlePCloudRequest(request: Request, url: URL): Promise<Response> {
  const corsHeaders = pcloudCorsHeaders();

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (request.method !== "GET" && request.method !== "HEAD") {
    corsHeaders.set("Allow", "GET, HEAD, OPTIONS");
    return new Response("Method not allowed", {
      status: 405,
      headers: corsHeaders,
    });
  }

  const rawSource = url.searchParams.get("url");
  if (!rawSource) {
    return new Response("Missing pCloud Direct Link (?url=...)", {
      status: 400,
      headers: corsHeaders,
    });
  }

  let sourceUrl: URL;
  try {
    sourceUrl = new URL(rawSource);
  } catch {
    return new Response("Invalid video URL", { status: 400, headers: corsHeaders });
  }

  // This endpoint is deliberately not an open proxy. Only pCloud Public
  // Folder direct-file links on filedn.eu are accepted.
  const host = sourceUrl.hostname.toLowerCase();
  const allowedHost = host === "filedn.eu" || host.endsWith(".filedn.eu");
  if (
    sourceUrl.protocol !== "https:" ||
    !allowedHost ||
    sourceUrl.username ||
    sourceUrl.password ||
    sourceUrl.port
  ) {
    return new Response("Only HTTPS pCloud filedn.eu Direct Links are allowed", {
      status: 403,
      headers: corsHeaders,
    });
  }

  const upstreamHeaders = new Headers();
  const range = request.headers.get("Range");
  const ifRange = request.headers.get("If-Range");
  if (range) upstreamHeaders.set("Range", range);
  if (ifRange) upstreamHeaders.set("If-Range", ifRange);

  try {
    const upstream = await fetch(sourceUrl.toString(), {
      method: request.method,
      headers: upstreamHeaders,
      redirect: "follow",
    });

    const responseHeaders = pcloudCorsHeaders();
    for (const name of [
      "accept-ranges",
      "content-length",
      "content-range",
      "content-type",
      "etag",
      "last-modified",
    ]) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }

    if (!responseHeaders.has("content-type")) {
      responseHeaders.set("content-type", "application/octet-stream");
    }
    if (upstream.status === 206 && !responseHeaders.has("accept-ranges")) {
      responseHeaders.set("accept-ranges", "bytes");
    }

    return new Response(request.method === "HEAD" ? null : upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upstream request failed";
    corsHeaders.set("Content-Type", "text/plain; charset=utf-8");
    return new Response(`pCloud request failed: ${message}`, {
      status: 502,
      headers: corsHeaders,
    });
  }
}

export const onRequest: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const url = new URL(request.url);

  // Serve pCloud video bytes directly to the Video.js 10 player.
  if (url.pathname === "/pcloud") {
    return handlePCloudRequest(request, url);
  }

  // Enforce HTTPS in production.
  if (
    url.protocol === "http:" &&
    !url.hostname.includes("localhost") &&
    !url.hostname.includes("127.0.0.1")
  ) {
    url.protocol = "https:";
    return Response.redirect(url.toString(), 301);
  }

  const isHtmlRequest = request.headers.get("accept")?.includes("text/html");
  // Streaming API routes (SSE / JSON / Proxies) continue to the private Worker.
  if (
    !isHtmlRequest &&
    (url.pathname === "/movie" ||
      url.pathname === "/tv" ||
      url.pathname.startsWith("/api"))
  ) {
    if (env.VYLA_WORKER) {
      return env.VYLA_WORKER.fetch(request);
    }

    const backendUrl = (env.VYLA_BACKEND_URL || "http://localhost:7860").replace(/\/+$/, "");
    const apiKey = env.VYLA_API_KEY || "";
    const targetUrl = `${backendUrl}${url.pathname}${url.search}`;
    const headers = new Headers(request.headers);
    if (
      !headers.has("X-Session-Token") &&
      !headers.has("Authorization") &&
      apiKey
    ) {
      headers.set("Authorization", `Bearer ${apiKey}`);
    }
    headers.delete("host");

    try {
      const backendRes = await fetch(targetUrl, {
        method: request.method,
        headers,
        body:
          request.method !== "GET" && request.method !== "HEAD"
            ? request.body
            : undefined,
      });
      return new Response(backendRes.body, {
        status: backendRes.status,
        statusText: backendRes.statusText,
        headers: backendRes.headers,
      });
    } catch (err: unknown) {
      const error = err instanceof Error ? err.message : String(err);
      return new Response(JSON.stringify({ error: `Pages proxy error: ${error}` }), {
        status: 502,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  return context.next();
};
