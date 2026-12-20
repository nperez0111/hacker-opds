import type { Config } from "../defaults";

/** Only send the settings needed to navigate. The browser has no reader config. */
export interface RenderRequest extends Pick<
  Config,
  "fetchTimeoutMs" | "maxFetchBytes" | "perDomainDelayMs" | "respectRobots"
> {
  url: string;
  userAgent: string;
}

export interface FetchedPage {
  html: string;
  finalUrl: string;
  status: number;
  contentType: string;
}

const failures = [
  "robots_disallowed",
  "timeout",
  "network_error",
  "too_many_redirects",
  "unsupported_content_type",
  "too_large",
] as const;
export type FetchErrorCode = (typeof failures)[number] | `http_${number}`;

export function isFetchErrorCode(code: unknown): code is FetchErrorCode {
  return (
    typeof code === "string" &&
    (failures.some((value) => value === code) || /^http_\d{3}$/.test(code))
  );
}

export class FetchFailure extends Error {
  constructor(
    readonly code: FetchErrorCode,
    readonly status?: number,
  ) {
    super(code);
  }
}

export function isWebUrl(url: unknown): url is string {
  return typeof url === "string" && /^https?:\/\//i.test(url) && URL.canParse(url);
}
