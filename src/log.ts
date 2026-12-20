import { config } from "~/config";

// Keep numeric levels and the JSON fields existing log consumers expect.
const LEVELS = {
  trace: 10,
  debug: 20,
  info: 30,
  warn: 40,
  error: 50,
  fatal: 60,
} as const;
type Level = keyof typeof LEVELS;
type LogMethod = (fields: Record<string, unknown>, msg: string) => void;
type Logger = Record<Level, LogMethod>;

let settings: { threshold: number; pretty: boolean } | undefined;
const loggers = new Map<string | undefined, Logger>();

function loggerSettings() {
  const cfg = config();
  // Tests exercise error paths on purpose. Keep their output quiet by default.
  const level = process.env.NODE_ENV === "test" && !process.env.LOG_LEVEL ? "silent" : cfg.logLevel;
  if (level === "silent") return { threshold: Infinity, pretty: cfg.logPretty };
  if (!Object.hasOwn(LEVELS, level)) throw new Error(`unknown log level: ${level}`);
  return { threshold: LEVELS[level as Level], pretty: cfg.logPretty };
}

/** Logger for a subsystem, e.g. `log("build")`. */
export function log(mod?: string): Logger {
  const existing = loggers.get(mod);
  if (existing) return existing;

  // Read config lazily, once the runtime is up.
  const { threshold, pretty } = (settings ??= loggerSettings());
  const method =
    (name: Level): LogMethod =>
    (fields, msg) => {
      const level = LEVELS[name];
      if (level < threshold) return;

      const time = Date.now();
      if (pretty) {
        const clock = new Date(time).toTimeString().slice(0, 8);
        const ms = String(time % 1000).padStart(3, "0");
        const scope = mod ? ` (${mod})` : "";
        console.log(
          `[${clock}.${ms}] ${name.toUpperCase()}${scope}: ${msg}`,
          Bun.inspect(fields, { colors: process.stdout.isTTY }),
        );
      } else {
        console.log(JSON.stringify({ ...fields, level, time, mod, msg }));
      }
    };

  const logger: Logger = {
    trace: method("trace"),
    debug: method("debug"),
    info: method("info"),
    warn: method("warn"),
    error: method("error"),
    fatal: method("fatal"),
  };
  loggers.set(mod, logger);
  return logger;
}

/** Drops the memoised loggers so a later `log()` re-reads config. */
export function resetLoggerForTests(): void {
  settings = undefined;
  loggers.clear();
}

/**
 * Normalises a thrown value into something worth putting in a log line.
 *
 * `fetch` rejections in particular carry the useful detail on `cause`, and a
 * bare `String(err)` throws that away - which is exactly how a story build
 * failed with an unexplained "The operation timed out."
 */
export function errFields(error: unknown): Record<string, unknown> {
  if (!(error instanceof Error)) return { err: String(error) };

  const fields: Record<string, unknown> = {
    err: { name: error.name, message: error.message, stack: error.stack },
  };
  if (error.cause !== undefined) {
    const cause = error.cause;
    fields.cause = cause instanceof Error ? `${cause.name}: ${cause.message}` : String(cause);
  }
  // Our own error types carry a machine-readable discriminator.
  const code = (error as { code?: unknown }).code;
  if (typeof code === "string") fields.code = code;
  const status = (error as { status?: unknown }).status;
  if (typeof status === "number") fields.status = status;

  return fields;
}
