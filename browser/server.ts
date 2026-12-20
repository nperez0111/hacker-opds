import { DEFAULTS } from "../src/defaults";
import { FetchFailure, isWebUrl, type RenderRequest } from "../src/core/render";
import { renderPage, type Replay } from "./render";

function parseRequest(body: Partial<RenderRequest> | null): RenderRequest | null {
  if (!body || !isWebUrl(body.url)) return null;
  const {
    url,
    userAgent = "hacker-opds/0.1 reader-mode fetcher",
    fetchTimeoutMs = DEFAULTS.fetchTimeoutMs,
    perDomainDelayMs = DEFAULTS.perDomainDelayMs,
    maxFetchBytes = DEFAULTS.maxFetchBytes,
    respectRobots = DEFAULTS.respectRobots,
  } = body;
  if (
    typeof userAgent !== "string" ||
    /[\r\n]/.test(userAgent) ||
    typeof respectRobots !== "boolean" ||
    !Number.isSafeInteger(fetchTimeoutMs) ||
    fetchTimeoutMs <= 0 ||
    !Number.isSafeInteger(perDomainDelayMs) ||
    perDomainDelayMs < 0 ||
    !Number.isSafeInteger(maxFetchBytes) ||
    maxFetchBytes <= 0
  ) {
    return null;
  }
  return { url, userAgent, fetchTimeoutMs, perDomainDelayMs, maxFetchBytes, respectRobots };
}

export async function handleRequest(req: Request, replay?: Replay): Promise<Response> {
  const path = new URL(req.url).pathname;
  if ((path === "/healthz" || path === "/") && req.method === "GET") {
    return Response.json({ status: "ok" });
  }
  if (path !== "/render") return new Response(null, { status: 404 });
  if (req.method !== "POST") return new Response(null, { status: 405 });
  // Only service-to-service requests. A page running in Chromium must not be
  // able to enqueue more renders via a cross-origin form or fetch.
  if (
    req.headers.has("origin") ||
    req.headers.get("content-type")?.split(";")[0] !== "application/json"
  ) {
    return new Response(null, { status: 403 });
  }
  const options = parseRequest(await req.json().catch(() => null));
  if (!options) return new Response(null, { status: 400 });
  try {
    return Response.json(await renderPage(options, req.signal, replay));
  } catch (err) {
    if (err instanceof FetchFailure) {
      return Response.json({ code: err.code, status: err.status }, { status: 422 });
    }
    if (!req.signal.aborted) console.error("Browser unavailable", err);
    return new Response(null, { status: 503 });
  }
}

if (import.meta.main) {
  const server = Bun.serve({
    hostname: process.env.BROWSER_HOST || "127.0.0.1",
    port: Number(process.env.BROWSER_PORT || 3001),
    maxRequestBodySize: 64 * 1024,
    // A cold browser launch and navigation can outlast Bun's idle timeout.
    idleTimeout: 120,
    fetch: (req) => handleRequest(req),
  });
  console.log(`Browser listening on ${server.url}`);
}
