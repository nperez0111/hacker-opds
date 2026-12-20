import { afterEach, beforeEach, expect, test } from "bun:test";
import { handleRequest } from "../browser/server";
import { resetConfig, setConfigForTests, userAgent } from "~/config";
import { FetchFailure, fetchPage } from "~/core/fetcher";
import { defuddleHtml } from "~/core/extract";

const originalUrl = process.env.BROWSER_URL;
let browser: Bun.Server<undefined>;

beforeEach(() => {
  browser = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    idleTimeout: 45,
    fetch: (req) => handleRequest(req),
  });
  process.env.BROWSER_URL = browser.url.origin;
  setConfigForTests({ perDomainDelayMs: 0 });
});

afterEach(async () => {
  if (originalUrl === undefined) delete process.env.BROWSER_URL;
  else process.env.BROWSER_URL = originalUrl;
  resetConfig();
  await browser.stop(true);
});

test("renders redirected client-side prose over HTTP and excludes the discussion", async () => {
  const agents: (string | null)[] = [];
  const site = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(req) {
      if (new URL(req.url).pathname === "/") return Response.redirect(new URL("/essay", req.url));
      agents.push(req.headers.get("user-agent"));
      return new Response(
        `<main>Loading…</main><script>
        setTimeout(() => {
          document.querySelector("main").innerHTML =
            "<article>" + "<p>Rendering after navigation reveals this essay about the design of small electronic paper readers.</p>".repeat(6) +
            "</article><section id='comments'>" + "<p>Unrelated discussion</p>".repeat(40) + "</section>";
        }, 200);
      </script>`,
        { headers: { "content-type": "text/html" } },
      );
    },
  });
  try {
    const page = await fetchPage(site.url.href);
    expect(page.finalUrl).toBe(`${site.url.origin}/essay`);
    expect(page.status).toBe(200);
    expect(page.contentType).toContain("text/html");
    expect(agents).toContain(userAgent());
    const result = await defuddleHtml(page.html, page.finalUrl);
    expect(result.xhtml).toContain("Rendering after navigation");
    expect(result.xhtml).not.toContain("Unrelated discussion");
  } finally {
    await site.stop(true);
  }
}, 30_000);

test("the legacy stack endpoint reaches the HTTP renderer and preserves article errors", async () => {
  expect((await fetch(browser.url)).ok).toBe(true);
  const previous = process.env.PLAYWRIGHT_WS_ENDPOINT;
  const site = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: () => new Response(null, { status: 404 }),
  });
  try {
    delete process.env.BROWSER_URL;
    process.env.PLAYWRIGHT_WS_ENDPOINT = browser.url.href.replace("http:", "ws:");
    await expect(fetchPage(site.url.href)).rejects.toMatchObject({ code: "http_404", status: 404 });
  } finally {
    if (previous === undefined) delete process.env.PLAYWRIGHT_WS_ENDPOINT;
    else process.env.PLAYWRIGHT_WS_ENDPOINT = previous;
    await site.stop(true);
  }
}, 30_000);

test("respects robots.txt on a redirect before requesting the blocked page", async () => {
  setConfigForTests({ respectRobots: true, perDomainDelayMs: 0 });
  let visited = false;
  const site = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(req) {
      const path = new URL(req.url).pathname;
      if (path === "/robots.txt") return new Response("User-agent: *\nDisallow: /blocked\n");
      if (path === "/") return Response.redirect(new URL("/blocked", req.url));
      if (path === "/blocked") visited = true;
      return new Response(null, { status: 404 });
    },
  });
  try {
    await expect(fetchPage(site.url.href)).rejects.toMatchObject({ code: "robots_disallowed" });
    expect(visited).toBe(false);
  } finally {
    await site.stop(true);
  }
}, 30_000);

test("unavailable or incompatible services leave the article retryable", async () => {
  for (const response of [new Response(null, { status: 503 }), Response.json({ status: "ok" })]) {
    const broken = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => response });
    try {
      process.env.BROWSER_URL = broken.url.origin;
      const error = await fetchPage("https://example.test/").catch((err) => err);
      expect(error).toBeInstanceOf(Error);
      expect(error).not.toBeInstanceOf(FetchFailure);
    } finally {
      await broken.stop(true);
    }
  }
});

test("cancelling an active navigation frees the browser slot without caching a failure", async () => {
  const controller = new AbortController();
  const request = new Request("http://browser/render", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ url: "https://example.test/", fetchTimeoutMs: 60_000 }),
    signal: controller.signal,
  });
  const response = await handleRequest(request, async () => {
    // Leave navigation paused until the cancellation closes Chromium.
    controller.abort();
  });
  expect(controller.signal.aborted).toBe(true);
  expect(response.status).toBe(503);
}, 30_000);

test("health stays cheap and invalid or cross-origin requests cannot launch a browser", async () => {
  const health = await fetch(new URL("/healthz", browser.url));
  expect(health.status).toBe(200);
  const post = (url: string, origin?: string) =>
    fetch(new URL("/render", browser.url), {
      method: "POST",
      headers: { "content-type": "application/json", ...(origin ? { origin } : {}) },
      body: JSON.stringify({ url }),
    });
  expect((await post("file:///etc/passwd")).status).toBe(400);
  expect((await post("https://example.test/", "https://example.test")).status).toBe(403);
});
