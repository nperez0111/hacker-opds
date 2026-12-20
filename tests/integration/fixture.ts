import { Database } from "bun:sqlite";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { handleRequest } from "../../browser/server";
import { dayWindow, yesterday } from "~/core/edition";
import { makeTempDataDir } from "../helpers/data-dir";

export const fixtureId = 999_999_999;
export const fixtureText = "The amber lantern illuminates the reading room";

// Leave the book and article caches empty. The standalone reader must ask
// Chromium for the prose, extract it, render the cover and package the book.
export function startFixture() {
  const dir = makeTempDataDir("reader-integration-");
  const browser = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    idleTimeout: 60,
    fetch: (req) => handleRequest(req),
  });
  const site = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: () =>
      new Response(
        `<main><article></article></main><script>
          document.querySelector("article").innerHTML =
            "<p>${fixtureText}, where every book is carefully kept for another generation.</p>".repeat(8);
        </script>`,
        { headers: { "content-type": "text/html" } },
      ),
  });
  const { date, startUnix, endUnix } = dayWindow(yesterday());
  const db = new Database(join(dir, "hacker-opds.sqlite"));
  try {
    db.run(
      `INSERT INTO editions (date, tz, start_unix, end_unix, closed_at, ingested_at, story_count, state)
       VALUES (?, 'Europe/Amsterdam', ?, ?, ?, ?, 1, 'ingested')`,
      [date, startUnix, endUnix, endUnix, endUnix],
    );
    db.run(
      `INSERT INTO stories (id, edition_date, rank, title, url, domain, author, points, num_comments, created_at_i)
       VALUES (?, ?, 1, 'The Library', ?, ?, 'reader', 100, 0, ?)`,
      [fixtureId, date, site.url.href, site.url.hostname, startUnix + 600],
    );
  } finally {
    db.close();
  }
  return {
    env: { DATA_DIR: dir, BROWSER_URL: browser.url.origin },
    async stop() {
      await Promise.all([site.stop(true), browser.stop(true)]);
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
