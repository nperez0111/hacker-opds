import { limitConcurrency } from "~/core/concurrency";
import robotsParser from "robots-parser";
import { config, userAgent } from "~/config";
import { chromium, type Page, type Route } from "playwright-core";

export type FetchErrorCode =
  | "robots_disallowed"
  | "timeout"
  | "network_error"
  | "too_many_redirects"
  | "unsupported_content_type"
  | "too_large"
  | `http_${number}`;

export class FetchFailure extends Error {
  constructor(
    readonly code: FetchErrorCode,
    readonly status?: number,
  ) {
    super(code);
  }
}

const HTML_TYPES = ["text/html", "application/xhtml+xml"];
const MAX_REDIRECTS = 5;

const browserSlot = limitConcurrency(1);

// The offline fixture harness intercepts browser traffic as well as Bun fetch.
let replay: ((route: Route) => Promise<void>) | undefined;
export function setBrowserReplayForTests(handler: typeof replay) {
  replay = handler;
}

/** Per-host serialisation: each host waits out perDomainDelayMs between hits. */
const hostChain = new Map<string, Promise<void>>();
function politeSlot<T>(host: string, fn: () => Promise<T>): Promise<T> {
  const prev = hostChain.get(host) ?? Promise.resolve();
  const run = prev.then(fn, fn);
  hostChain.set(
    host,
    run.then(
      () => Bun.sleep(config().perDomainDelayMs),
      () => Bun.sleep(config().perDomainDelayMs),
    ),
  );
  return run;
}

const robotsCache = new Map<string, Promise<ReturnType<typeof robotsParser> | null>>();

async function robotsFor(origin: string) {
  let p = robotsCache.get(origin);
  if (!p) {
    p = (async () => {
      try {
        const url = `${origin}/robots.txt`;
        const res = await fetch(url, {
          headers: { "user-agent": userAgent() },
          signal: AbortSignal.timeout(10_000),
        });
        // 4xx means no restrictions; 5xx is ambiguous, treat as permissive.
        if (!res.ok) return null;
        return robotsParser(url, await res.text());
      } catch {
        return null;
      }
    })();
    robotsCache.set(origin, p);
  }
  return p;
}

export async function isAllowed(url: string): Promise<boolean> {
  if (!config().respectRobots) return true;
  try {
    const u = new URL(url);
    const robots = await robotsFor(u.origin);
    return robots?.isAllowed(url, userAgent()) !== false;
  } catch {
    return true;
  }
}

export interface FetchedPage {
  html: string;
  finalUrl: string;
  status: number;
  contentType: string;
}

function checkResponse(status: number, headers: Record<string, string>) {
  if (status < 200 || status >= 300) throw new FetchFailure(`http_${status}`, status);
  const type = headers["content-type"] ?? "";
  if (!HTML_TYPES.includes(type.split(";")[0]!.trim().toLowerCase())) {
    throw new FetchFailure("unsupported_content_type", status);
  }
  if (Number(headers["content-length"]) > config().maxFetchBytes) {
    throw new FetchFailure("too_large", status);
  }
  return type;
}

// Playwright routes only see the first URL in a redirect chain. Intercept
// document requests in Chromium so each hop gets the same policy checks.
async function guardNavigation(page: Page) {
  const session = await page.context().newCDPSession(page);
  const { frameTree } = await session.send("Page.getFrameTree");
  let hops = 0;
  let failure: FetchFailure | undefined;
  session.on("Fetch.requestPaused", async (event) => {
    const { requestId, responseStatusCode: status } = event;
    const abort = () => session.send("Fetch.failRequest", { requestId, errorReason: "Aborted" }).catch(() => {});
    if (event.frameId !== frameTree.frame.id) return abort();
    try {
      if (status === undefined) {
        const url = new URL(event.request.url);
        if (hops++ > MAX_REDIRECTS) throw new FetchFailure("too_many_redirects");
        if (!(await isAllowed(url.href))) throw new FetchFailure("robots_disallowed");
        await politeSlot(url.host, () => session.send("Fetch.continueRequest", { requestId }));
      } else {
        const headers = Object.fromEntries((event.responseHeaders ?? []).map(h => [h.name.toLowerCase(), h.value]));
        if (!(status >= 300 && status < 400 && headers.location)) checkResponse(status, headers);
        await session.send("Fetch.continueRequest", { requestId });
      }
    } catch (err) {
      failure = err instanceof FetchFailure ? err : new FetchFailure("network_error");
      await abort();
    }
  });
  await session.send("Fetch.enable", { patterns: [
    { resourceType: "Document", requestStage: "Request" },
    { resourceType: "Document", requestStage: "Response" },
  ] });
  return () => failure;
}

async function render(page: Page, url: string): Promise<FetchedPage> {
  const { fetchTimeoutMs, maxFetchBytes } = config();
  if (replay) await page.context().route("**/*", replay);
  const failure = replay ? () => undefined : await guardNavigation(page);
  const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: fetchTimeoutMs })
    .catch(err => { throw failure() ?? err; });
  if (!response) throw failure() ?? new FetchFailure("network_error");
  const status = response.status();
  const contentType = checkResponse(status, response.headers());
  // Give client-rendered posts time to replace their loading shell, without
  // waiting indefinitely for analytics, streaming requests or an interactive demo.
  await page.waitForFunction(() => {
    const root = document.querySelector("article, main, [role=main]") ?? document.body;
    return Array.from(root.querySelectorAll("p, pre")).some(node => (node.textContent?.trim().length ?? 0) >= 80);
  }, undefined, { timeout: 4000, polling: 150 }).catch(err => {
    if (err.name !== "TimeoutError") throw err;
  });
  if (failure()) throw failure();
  const html = await page.content();
  if (Buffer.byteLength(html) > maxFetchBytes) throw new FetchFailure("too_large", status);
  return { html, finalUrl: page.url(), status, contentType };
}

export async function fetchPage(url: string): Promise<FetchedPage> {
  if (!/^https?:\/\//i.test(url)) throw new FetchFailure("unsupported_content_type");
  return browserSlot(async () => {
    const endpoint = process.env.PLAYWRIGHT_WS_ENDPOINT;
    const browser = endpoint
      ? await chromium.connect(endpoint, { timeout: config().fetchTimeoutMs })
      : await chromium.launch({ chromiumSandbox: process.platform === "linux" });
    try {
      const page = await browser.newPage({ serviceWorkers: "block", acceptDownloads: false,
        locale: "en-US", userAgent: userAgent() });
      return await render(page, url);
    } catch (err) {
      if (err instanceof FetchFailure) throw err;
      throw new FetchFailure((err as Error).name === "TimeoutError" ? "timeout" : "network_error");
    } finally {
      await browser.close();
    }
  });
}
