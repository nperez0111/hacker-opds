import { config, userAgent } from "~/config";
import { limitConcurrency } from "./concurrency";
import {
  FetchFailure,
  isFetchErrorCode,
  isWebUrl,
  type FetchedPage,
  type RenderRequest,
} from "./render";

export { FetchFailure, type FetchErrorCode, type FetchedPage } from "./render";

// Wait here before starting the HTTP timeout. Several story builds may queue
// behind one Chromium process, even when only one reader is running.
const browserSlot = limitConcurrency(1);

function renderEndpoint(): URL {
  // Portainer can pull both new images while retaining the old stack environment.
  const legacy = process.env.PLAYWRIGHT_WS_ENDPOINT?.replace(/^ws(s?):/, "http$1:");
  return new URL("/render", process.env.BROWSER_URL || legacy || "http://127.0.0.1:3001");
}

export async function fetchPage(url: string): Promise<FetchedPage> {
  if (!isWebUrl(url)) throw new FetchFailure("unsupported_content_type");
  return browserSlot(async () => {
    const { fetchTimeoutMs, maxFetchBytes, perDomainDelayMs, respectRobots } = config();
    const request: RenderRequest = {
      url,
      userAgent: userAgent(),
      fetchTimeoutMs,
      maxFetchBytes,
      perDomainDelayMs,
      respectRobots,
    };
    const res = await fetch(renderEndpoint(), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request),
      redirect: "error",
      // Separate budgets for launch and navigation, plus DOM settling and shutdown.
      signal: AbortSignal.timeout(fetchTimeoutMs * 2 + 15_000),
    });

    // Only an explicit article failure can be cached. A broken or mismatched
    // sidecar must leave the build eligible for retry.
    if (res.status === 422) {
      const { code, status } = (await res.json()) as { code?: unknown; status?: number };
      if (isFetchErrorCode(code) && (status === undefined || Number.isInteger(status))) {
        throw new FetchFailure(code, status);
      }
    }
    if (res.status !== 200) throw new Error(`Browser service returned HTTP ${res.status}`);
    const page = (await res.json()) as FetchedPage;
    if (
      typeof page?.html !== "string" ||
      !isWebUrl(page.finalUrl) ||
      !Number.isInteger(page.status) ||
      page.status < 200 ||
      page.status >= 300 ||
      typeof page.contentType !== "string"
    ) {
      throw new Error("Invalid browser response");
    }
    return page;
  });
}
