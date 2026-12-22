/**
 * Cloudflare Pages Functions
 *
 * /pcloud is a narrowly-scoped streaming pass-through for the user's own
 * pCloud Public Folder Direct Links. It preserves byte-range requests so
 * MoviPlayer can seek and read media metadata, and adds same-origin response headers.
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
      "Accept-Ranges, Content-Length, Content-Range, Content-Type, Content-Disposition, ETag, Last-Modified",
    "Cross-Origin-Resource-Policy": "cross-origin",
    "Access-Control-Max-Age": "86400",
    "Cache-Control": "private, no-store",
    "Timing-Allow-Origin": "*",
  });
}

function copyPCloudMediaHeaders(upstream: Response, headers: Headers): void {
  for (const name of [
    "accept-ranges",
    "content-length",
    "content-range",
    "content-type",
    "content-disposition",
    "etag",
    "last-modified",
  ]) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
}

async function respondToHeadWithRangeProbe(
  sourceUrl: URL,
  corsHeaders: Headers,
): Promise<Response> {
  // Some public-file hosts do not implement HEAD consistently. A one-byte
  // GET Range reveals the file size through Content-Range without downloading
  // the movie. Return a standards-compliant, body-less HEAD response to Movi.
  const probeHeaders = new Headers({ Range: "bytes=0-0" });
  const probe = await fetch(sourceUrl.toString(), {
    method: "GET",
    headers: probeHeaders,
    redirect: "follow",
  });

  const headers = new Headers(corsHeaders);
  copyPCloudMediaHeaders(probe, headers);

  const contentRange = probe.headers.get("content-range") || "";
  const totalMatch = contentRange.match(/\/(\d+)$/);
  if (totalMatch) {
    headers.set("Content-Length", totalMatch[1]);
  }
  headers.delete("Content-Range");

  if (!headers.has("Content-Type")) {
    headers.set("Content-Type", "application/octet-stream");
  }
  // Advertise byte ranges only when the upstream proves it served a
  // partial response or explicitly advertises range support. A 200 response
  // to bytes=0-0 means the host may be ignoring Range; claiming support here
  // can make media clients attempt random seeks that the origin cannot serve.
  if (
    probe.status === 206 ||
    /\bbytes\b/i.test(probe.headers.get("accept-ranges") || "")
  ) {
    headers.set("Accept-Ranges", "bytes");
  }

  await probe.body?.cancel();

  if (probe.status !== 206 && probe.status !== 200) {
    return new Response(null, {
      status: probe.status,
      statusText: probe.statusText,
      headers,
    });
  }

  return new Response(null, { status: 200, headers });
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

  const upstreamHeaders = new Headers({
    // Match MoviPlayer's official proxy: some file hosts behave differently
    // when requests originate from a browser-like client.
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  });
  const range = request.headers.get("Range");
  const ifRange = request.headers.get("If-Range");
  if (range) upstreamHeaders.set("Range", range);
  if (ifRange) upstreamHeaders.set("If-Range", ifRange);

  if (request.method === "HEAD") {
    try {
      const upstreamHead = await fetch(sourceUrl.toString(), {
        method: "HEAD",
        headers: upstreamHeaders,
        redirect: "follow",
      });

      // Use the direct HEAD response only when it gives usable file metadata.
      if (upstreamHead.ok && upstreamHead.headers.has("content-length")) {
        const responseHeaders = pcloudCorsHeaders();
        copyPCloudMediaHeaders(upstreamHead, responseHeaders);
        if (!responseHeaders.has("content-type")) {
          responseHeaders.set("content-type", "application/octet-stream");
        }
        return new Response(null, {
          status: upstreamHead.status,
          statusText: upstreamHead.statusText,
          headers: responseHeaders,
        });
      }

      await upstreamHead.body?.cancel();
    } catch {
      // Fall through to the ranged-GET metadata probe below.
    }

    try {
      return await respondToHeadWithRangeProbe(sourceUrl, corsHeaders);
    } catch (error) {
      const message = error instanceof Error ? error.message : "HEAD metadata probe failed";
      corsHeaders.set("Content-Type", "text/plain; charset=utf-8");
      return new Response(`pCloud metadata probe failed: ${message}`, {
        status: 502,
        headers: corsHeaders,
      });
    }
  }

  try {
    const upstream = await fetch(sourceUrl.toString(), {
      method: request.method,
      headers: upstreamHeaders,
      redirect: "follow",
    });

    const responseHeaders = pcloudCorsHeaders();
    copyPCloudMediaHeaders(upstream, responseHeaders);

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

  // Enforce HTTPS in production before evaluating protected media routes.
  if (
    url.protocol === "http:" &&
    !url.hostname.includes("localhost") &&
    !url.hostname.includes("127.0.0.1")
  ) {
    url.protocol = "https:";
    return Response.redirect(url.toString(), 301);
  }

  // The MP4 pass-through is protected at the server as well as in the UI.
  // The session cookie is HttpOnly and checked by the private account Worker.
  if (url.pathname === "/pcloud") {
    if (request.method !== "OPTIONS") {
      const cookie = request.headers.get("Cookie") || "";
      if (!env.VYLA_WORKER || !cookie) {
        return new Response("Sign in required", { status: 401, headers: pcloudCorsHeaders() });
      }

      const verifyUrl = new URL("/api/auth/me", url.origin);
      const verifyRequest = new Request(verifyUrl.toString(), {
        method: "GET",
        headers: { Cookie: cookie, Accept: "application/json" },
      });
      const verification = await env.VYLA_WORKER.fetch(verifyRequest);
      const identity = await verification.json().catch(() => null) as { authenticated?: boolean; user?: { id?: string } } | null;
      if (!verification.ok || identity?.authenticated !== true || !identity.user?.id) {
        return new Response("Sign in required", { status: 401, headers: pcloudCorsHeaders() });
      }
    }
    return handlePCloudRequest(request, url);
  }

  const isHtmlRequest = request.headers.get("accept")?.includes("text/html");
  // Streaming API routes (SSE / JSON / Proxies) continue to the private Worker.
  if (
    (url.pathname.startsWith("/api/") || url.pathname === "/api" ||
      (!isHtmlRequest && (url.pathname === "/movie" || url.pathname === "/tv")))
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
