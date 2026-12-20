/**
 * Light/dark selection, done server-side.
 *
 * The obvious implementation is a button that flips a class and writes
 * localStorage. It is rejected here for two reasons.
 *
 * First, it needs scripting, and the whole point of this site is that it works
 * on a reader whose browser may have JavaScript disabled or broken.
 *
 * Second, even where scripting works it produces a flash: the server sends the
 * default theme, the browser paints it, then script corrects it. On an LCD that
 * flash is a frame. On e-ink it is a full white-to-black panel refresh, which
 * is the single most unpleasant thing a page can do on that hardware.
 *
 * A cookie read during rendering means the first byte already carries the right
 * theme, and no script is involved at any point.
 */
import type { H3Event } from "nitro/h3";
import { cookieValue, PREFERENCE_MAX_AGE, preferenceCookie } from "~/web/cookie";

export type Theme = "auto" | "light" | "dark" | "ink";

export const THEME_COOKIE = "theme";

/** One year. The preference is not sensitive and re-asking is pure friction. */
export const THEME_COOKIE_MAX_AGE = PREFERENCE_MAX_AGE;

export function isTheme(value: string): value is Theme {
  return value === "auto" || value === "light" || value === "dark" || value === "ink";
}

/**
 * The theme this request asked for, or "auto" for anything unrecognised.
 *
 * Takes the raw header rather than an `H3Event` so it stays a pure function.
 * See `~/web/cookie` for what "unrecognised" covers - it includes a cookie too
 * corrupt to decode, which must not be allowed to throw here.
 */
export function themeFromCookieHeader(header: string | null): Theme {
  const value = cookieValue(header, THEME_COOKIE);
  return value !== null && isTheme(value) ? value : "auto";
}

export function readTheme(event: H3Event): Theme {
  return themeFromCookieHeader(event.req.headers.get("cookie"));
}

/**
 * The theme the toggle should move to next.
 *
 * Three states in a fixed cycle rather than a two-way switch, because "auto"
 * has to remain reachable: a reader who follows the system setting and taps the
 * control once should be able to get back without clearing a cookie.
 */
export function nextTheme(current: Theme): Theme {
  if (current === "auto") return "dark";
  if (current === "dark") return "light";
  return "auto";
}

/** Label for the toggle: names the current state, not the destination. */
export function themeLabel(current: Theme): string {
  if (current === "ink") return "E-ink";
  if (current === "dark") return "Dark";
  if (current === "light") return "Light";
  return "Auto";
}

/**
 * Rejects anything that is not a path on this site.
 *
 * The toggle round-trips through a redirect carrying the page to return to,
 * which is an open redirect unless the target is constrained. A leading double
 * slash is the case worth naming: "//evil.example" is a protocol-relative URL,
 * not a local path, and browsers will follow it off-origin.
 */
export function safeReturnPath(value: string | null, fallback = "/"): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return fallback;
  if (value.includes("\\")) return fallback;
  /*
   * The result goes straight into a Location header. A query string arrives
   * percent-decoded from searchParams, so "%0d%0a" reaches here as a real
   * CRLF; the Headers constructor rejects that with a TypeError, turning a
   * crafted link into a 500 rather than a redirect. Control characters have no
   * business in a path either way.
   */
  // eslint-disable-next-line no-control-regex -- Reject control characters in redirect paths.
  if (/[\u0000-\u001f\u007f]/.test(value)) return fallback;
  return value;
}

export function themeCookie(theme: Theme): string {
  return preferenceCookie(THEME_COOKIE, theme);
}
