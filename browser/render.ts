import { limitConcurrency } from "../src/core/concurrency";
import { FetchFailure, type FetchedPage, type RenderRequest } from "../src/core/render";
import { robotsAllowed } from "../src/core/robots";
import { chromium, type Browser, type Page, type Route } from "playwright-core";

const HTML_TYPES = ["text/html", "application/xhtml+xml"];
const MAX_REDIRECTS = 5;

const browserSlot = limitConcurrency(1);

/** Per-host serialisation: each host waits out perDomainDelayMs between hits. */
const hostChain = new Map<string, Promise<void>>();
function politeSlot<T>(host: string, delay: number, fn: () => Promise<T>): Promise<T> {
  const prev = hostChain.get(host) ?? Promise.resolve();
  const run = prev.then(fn, fn);
  hostChain.set(
    host,
    run.then(
      () => Bun.sleep(delay),
      () => Bun.sleep(delay),
    ),
  );
  return run;
}

function checkResponse(status: number, headers: Record<string, string>, maxFetchBytes: number) {
  if (status < 200 || status >= 300) throw new FetchFailure(`http_${status}`, status);
  const type = headers["content-type"] ?? "";
  if (!HTML_TYPES.includes(type.split(";")[0]!.trim().toLowerCase())) {
    throw new FetchFailure("unsupported_content_type", status);
  }
  if (Number(headers["content-length"]) > maxFetchBytes) {
    throw new FetchFailure("too_large", status);
  }
  return type;
}

// Playwright routes only see the first URL in a redirect chain. Intercept
// document requests in Chromium so each hop gets the same policy checks.
async function guardNavigation(page: Page, options: RenderRequest) {
  const session = await page.context().newCDPSession(page);
  const { frameTree } = await session.send("Page.getFrameTree");
  let hops = 0;
  let failure: Error | undefined;
  session.on("Fetch.requestPaused", async (event) => {
    const { requestId, responseStatusCode: status } = event;
    const abort = () =>
      session.send("Fetch.failRequest", { requestId, errorReason: "Aborted" }).catch(() => {});
    if (event.frameId !== frameTree.frame.id) return abort();
    try {
      if (status === undefined) {
        const url = new URL(event.request.url);
        if (hops++ > MAX_REDIRECTS) throw new FetchFailure("too_many_redirects");
        if (options.respectRobots && !(await robotsAllowed(url.href, options.userAgent))) {
          throw new FetchFailure("robots_disallowed");
        }
        await politeSlot(url.host, options.perDomainDelayMs, () =>
          session.send("Fetch.continueRequest", { requestId }),
        );
      } else {
        const headers = Object.fromEntries(
          (event.responseHeaders ?? []).map((h) => [h.name.toLowerCase(), h.value]),
        );
        if (!(status >= 300 && status < 400 && headers.location))
          checkResponse(status, headers, options.maxFetchBytes);
        await session.send("Fetch.continueRequest", { requestId });
      }
    } catch (err) {
      failure = err instanceof Error ? err : new Error(String(err));
      await abort();
    }
  });
  await session.send("Fetch.enable", {
    patterns: [
      { resourceType: "Document", requestStage: "Request" },
      { resourceType: "Document", requestStage: "Response" },
    ],
  });
  return () => failure;
}

export type Replay = (route: Route) => Promise<void>;

async function render(
  browser: Browser,
  options: RenderRequest,
  replay?: Replay,
): Promise<FetchedPage> {
  const { url, fetchTimeoutMs, maxFetchBytes } = options;
  const page = await browser.newPage({
    serviceWorkers: "block",
    acceptDownloads: false,
    locale: "en-US",
    userAgent: options.userAgent,
  });
  if (replay) await page.context().route("**/*", replay);
  const failure = replay ? () => undefined : await guardNavigation(page, options);
  const response = await page
    .goto(url, { waitUntil: "domcontentloaded", timeout: fetchTimeoutMs })
    .catch((err) => {
      // Only a known navigation failure belongs in the article cache. CDP,
      // browser and extraction errors must reach the caller as retryable.
      if (failure()) throw failure();
      if (browser.isConnected() && !page.isClosed()) {
        if (err.name === "TimeoutError") throw new FetchFailure("timeout");
        if (err.message.includes("net::ERR_")) throw new FetchFailure("network_error");
      }
      throw err;
    });
  if (!response) throw failure() ?? new FetchFailure("network_error");
  const status = response.status();
  const contentType = checkResponse(status, response.headers(), maxFetchBytes);
  // Give client-rendered posts time to replace their loading shell, without
  // waiting indefinitely for analytics, streaming requests or an interactive demo.
  await page
    .waitForFunction(
      () => {
        const root = document.querySelector("article, main, [role=main]") ?? document.body;
        return Array.from(root.querySelectorAll("p, pre")).some(
          (node) => (node.textContent?.trim().length ?? 0) >= 80,
        );
      },
      undefined,
      { timeout: 4000, polling: 150 },
    )
    .catch((err) => {
      if (err.name !== "TimeoutError") throw err;
    });
  if (failure()) throw failure();
  const html = await page.content();
  if (Buffer.byteLength(html) > maxFetchBytes) throw new FetchFailure("too_large", status);
  return { html, finalUrl: page.url(), status, contentType };
}

export async function renderPage(
  options: RenderRequest,
  signal: AbortSignal,
  replay?: Replay,
): Promise<FetchedPage> {
  // Budget for launch, navigation and DOM settling. The reader allows another
  // five seconds for shutdown. Some calls (including page.content) have no timeout.
  const deadline = AbortSignal.any([
    signal,
    AbortSignal.timeout(options.fetchTimeoutMs * 2 + 10_000),
  ]);
  return browserSlot(async () => {
    deadline.throwIfAborted();
    const browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
      chromiumSandbox: process.platform === "linux" && process.env.CHROMIUM_SANDBOX !== "false",
      timeout: options.fetchTimeoutMs,
    });
    const cancelled = Promise.withResolvers<never>();
    const onAbort = () => cancelled.reject(deadline.reason);
    try {
      deadline.throwIfAborted();
      deadline.addEventListener("abort", onAbort, { once: true });
      return await Promise.race([render(browser, options, replay), cancelled.promise]);
    } finally {
      deadline.removeEventListener("abort", onAbort);
      // Closing interrupts in-flight Playwright calls. A hung browser must
      // never hold the service's only slot, even during cleanup.
      await Promise.race([browser.close(), Bun.sleep(5_000)]);
    }
  });
}
