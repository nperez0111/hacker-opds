import robotsParser from "robots-parser";

const robotsCache = new Map<string, Promise<ReturnType<typeof robotsParser> | null>>();

async function robotsFor(origin: string, userAgent: string) {
  let p = robotsCache.get(origin);
  if (!p) {
    p = (async () => {
      try {
        const url = `${origin}/robots.txt`;
        const res = await fetch(url, {
          headers: { "user-agent": userAgent },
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

export async function robotsAllowed(url: string, userAgent: string): Promise<boolean> {
  try {
    const robots = await robotsFor(new URL(url).origin, userAgent);
    return robots?.isAllowed(url, userAgent) !== false;
  } catch {
    return true;
  }
}
