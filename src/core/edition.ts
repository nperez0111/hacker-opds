import { unlink } from "node:fs/promises";
import { storyEpubPath } from "~/build/artifacts";
import { config } from "~/config";
import { getDb, tx } from "~/db/client";
import { log } from "~/log";
import { indexStory, unindexStory } from "~/search/indexer";
import { searchTopStories } from "./algolia";
import { zonedDate, zonedInstant } from "./time";

export interface DayWindow {
  date: string;
  startUnix: number;
  endUnix: number;
}

/**
 * Calendar-day window in the edition timezone. Temporal handles DST, so on the
 * spring-forward day this window is 23h and on fall-back 25h -- which is the
 * correct definition of "stories posted that day" for a reader in that zone.
 */
export function dayWindow(date: string, tz = config().editionTz): DayWindow {
  try {
    const start = zonedDate(date, tz);
    const day = start.toPlainDate();
    const end = day.add({ days: 1 }).toZonedDateTime(start.timeZoneId);
    return {
      date: day.toString(),
      startUnix: Math.floor(start.epochMilliseconds / 1000),
      endUnix: Math.floor(end.epochMilliseconds / 1000),
    };
  } catch (cause) {
    throw new Error(`invalid edition date: ${date}`, { cause });
  }
}

/** Unix seconds at which the initial edition becomes eligible to publish. */
export function opensAt(date: string, tz = config().editionTz): number {
  return dayWindow(date, tz).endUnix;
}

/** Unix seconds at which the initial snapshot is considered final. */
export function closesAt(date: string, tz = config().editionTz): number {
  return opensAt(date, tz) + config().editionLagHours * 3600;
}

export function today(tz = config().editionTz): string {
  try {
    return zonedInstant(Date.now(), tz).toPlainDate().toString();
  } catch {
    return "Invalid DateTime";
  }
}

export function shiftDate(date: string, days: number, tz = config().editionTz) {
  try {
    return zonedDate(date, tz).add({ days }).toPlainDate().toString();
  } catch {
    return "Invalid DateTime";
  }
}

/** The previous calendar date in the edition timezone. */
export function yesterday(tz = config().editionTz): string {
  return shiftDate(today(tz), -1, tz);
}

/**
 * Editions whose calendar day has ended but which have not been
 * ingested yet, oldest first. Self-determining so the hourly task is
 * idempotent, DST-safe, and catches up after downtime.
 */
export function dueEditions(maxLookbackDays = 7): string[] {
  const c = config();
  const now = Math.floor(Date.now() / 1000);
  const db = getDb();
  const out: string[] = [];

  for (let i = 1; i <= maxLookbackDays; i++) {
    const date = shiftDate(today(c.editionTz), -i, c.editionTz);
    if (opensAt(date, c.editionTz) > now) continue;
    const row = db
      .query<{ state: string }, [string]>("SELECT state FROM editions WHERE date = ?")
      .get(date);
    if (!row || row.state === "pending") out.push(date);
  }
  return out.reverse();
}

export function hostOf(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

/**
 * What to show as the book's author.
 *
 * HN usernames carry almost no signal on a bookshelf, so linked stories are
 * attributed to their source instead. This uses the bare domain rather than
 * the full URL on purpose: e-reader libraries sort and group by author, so
 * `seangoedecke.com` collects every article from that site into one heading,
 * whereas a full URL is unique per book (it groups nothing) and gets truncated
 * in the narrow author column anyway.
 *
 * Self-posts are the exception. Ask/Show/Tell HN have no source URL and the
 * submitter genuinely wrote the text, so there the username is the honest
 * attribution.
 */
export function bookAuthor(story: Pick<StoryRow, "domain" | "author" | "url">): string {
  if (story.url && story.domain) return story.domain;
  return story.author ?? "Hacker News";
}

export interface StoryRow {
  id: number;
  edition_date: string;
  rank: number;
  title: string;
  url: string | null;
  domain: string | null;
  author: string | null;
  points: number;
  num_comments: number;
  created_at_i: number;
  story_text: string | null;
  is_text_post: number;
}

/**
 * Fetches the top stories for a closed day and records them. Idempotent:
 * re-ingesting an edition replaces its story rows. Story content (articles,
 * comments, EPUBs) is built separately.
 */
export async function ingestEdition(date: string): Promise<StoryRow[]> {
  const c = config();
  const win = dayWindow(date, c.editionTz);
  const hits = await searchTopStories(win.startUnix, win.endUnix, c.editionStoryLimit);

  const rows: StoryRow[] = hits.map((h, i) => {
    const url = h.url || null;
    return {
      id: Number(h.objectID),
      edition_date: win.date,
      rank: i + 1,
      title: h.title ?? "(untitled)",
      url,
      domain: hostOf(url),
      author: h.author,
      points: h.points ?? 0,
      num_comments: h.num_comments ?? 0,
      created_at_i: h.created_at_i,
      story_text: h.story_text ?? null,
      is_text_post: url ? 0 : 1,
    };
  });

  const db = getDb();
  let dropped: number[] = [];
  tx(() => {
    db.query(
      `INSERT INTO editions (date, tz, start_unix, end_unix, closed_at, ingested_at, story_count, state)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(date) DO UPDATE SET
         tz=excluded.tz, start_unix=excluded.start_unix, end_unix=excluded.end_unix,
         closed_at=excluded.closed_at, ingested_at=excluded.ingested_at,
         story_count=excluded.story_count, state=excluded.state`,
    ).run(
      win.date,
      c.editionTz,
      win.startUnix,
      win.endUnix,
      closesAt(win.date, c.editionTz),
      Math.floor(Date.now() / 1000),
      rows.length,
      Math.floor(Date.now() / 1000) >= closesAt(win.date, c.editionTz) ? "ingested" : "provisional",
    );

    // Only drop stories that fell out of the new top-N. Deleting the whole
    // edition and reinserting would cascade away `articles` and `comments`,
    // discarding every extracted article and fetched comment tree on a routine
    // re-ingest -- and the `builds` rows would survive as 'ready', so
    // `buildStoryEpub` would keep serving stale blobs it could no longer
    // rebuild from. The upsert below already refreshes points and ranks.
    const keep = rows.map((r) => r.id);
    // `id NOT IN (NULL)` is NULL, not true, so an empty keep-set would match no
    // rows and silently drop nothing. The empty case needs its own query.
    dropped =
      keep.length === 0
        ? db
            .query<{ id: number }, [string]>("SELECT id FROM stories WHERE edition_date = ?")
            .all(win.date)
            .map((r) => r.id)
        : db
            .query<{ id: number }, string[]>(
              `SELECT id FROM stories WHERE edition_date = ?
                 AND id NOT IN (${keep.map(() => "?").join(",")})`,
            )
            .all(win.date, ...keep.map(String))
            .map((r) => r.id);

    for (const id of dropped) {
      db.query("DELETE FROM builds WHERE kind = 'story' AND build_key = ?").run(String(id));
      // The index has no foreign key to cascade through - a virtual table
      // cannot have one - so a dropped story would otherwise stay searchable
      // and answer with a link to a page that no longer exists.
      unindexStory(id);
      db.query("DELETE FROM stories WHERE id = ?").run(id);
    }

    const ins = db.query(
      `INSERT INTO stories (id, edition_date, rank, title, url, domain, author,
                            points, num_comments, created_at_i, story_text, is_text_post)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         edition_date=excluded.edition_date, rank=excluded.rank, title=excluded.title,
         url=excluded.url, domain=excluded.domain, author=excluded.author,
         points=excluded.points, num_comments=excluded.num_comments,
         story_text=excluded.story_text, is_text_post=excluded.is_text_post`,
    );
    for (const r of rows) {
      ins.run(
        r.id,
        r.edition_date,
        r.rank,
        r.title,
        r.url,
        r.domain,
        r.author,
        r.points,
        r.num_comments,
        r.created_at_i,
        r.story_text,
        r.is_text_post,
      );
      // Titles are searchable from the moment an edition is ingested, hours
      // before anything is extracted or built. This also republishes a title
      // that HN edited between passes, which the upsert above has just
      // changed underneath the index.
      indexStory(r.id);
    }
  });

  // Blobs are unlinked after the transaction commits: a failed unlink should
  // leave an unreferenced file behind, never a ledger row pointing at nothing.
  for (const id of dropped) {
    try {
      await unlink(storyEpubPath(id));
    } catch {
      // Already gone, or never built. Either way there is nothing to reclaim.
    }
  }

  log("ingest").info(
    {
      date: win.date,
      stories: rows.length,
      dropped: dropped.length,
      tz: c.editionTz,
    },
    `ingested ${rows.length} stories for ${win.date}`,
  );

  return rows;
}

/** Finalize a stable snapshot after the configured lag, without changing its books. */
export function finalizeDueEditions(): string[] {
  const c = config();
  const db = getDb();
  const dates = db
    .query<{ date: string }, []>(
      "SELECT date FROM editions WHERE state = 'provisional' ORDER BY date",
    )
    .all()
    .map((row) => row.date);
  const now = Math.floor(Date.now() / 1000);
  const due = dates.filter((date) => closesAt(date, c.editionTz) <= now);
  for (const date of due) {
    db.query("UPDATE editions SET state = 'ingested' WHERE date = ? AND state = 'provisional'").run(
      date,
    );
  }
  return due;
}

/**
 * A story row carrying the length of its extracted article.
 *
 * A separate type rather than a `word_count` column on `StoryRow`, because
 * `StoryRow` is the shape of a `SELECT *` from `stories` and several call sites
 * build one as a literal - `searchHitAsStory` in `~/opds/catalog` is the one
 * that would break first. Keeping the table's shape and the list's shape as two
 * types means the join is visible in the signature of the function that does
 * it, and a caller that never needed the length is not made to invent one.
 *
 * Null means extraction has not run or produced nothing usable, which is a
 * different thing from an article of zero words and is displayed differently:
 * no figure at all rather than "0 min".
 */
export interface StoryListRow extends StoryRow {
  word_count: number | null;
}

/**
 * The stories of one edition, in rank order, with article lengths attached.
 *
 * A left join rather than a second query keyed by story id. Thirty stories is
 * thirty round trips through the statement cache to save one join on a table
 * that is already keyed by `story_id`, and the two-query version has a failure
 * mode this one cannot have: a story whose article lands between the queries
 * appears in one result and not the other.
 */
export function getEditionStories(date: string): StoryListRow[] {
  return getDb()
    .query<StoryListRow, [string]>(
      `SELECT s.*, a.word_count AS word_count
         FROM stories s
         LEFT JOIN articles a ON a.story_id = s.id
        WHERE s.edition_date = ?
        ORDER BY s.rank`,
    )
    .all(date);
}

/**
 * The newest stories we hold, regardless of which edition they belong to.
 *
 * Ordered by submission time rather than by (edition, rank) because that is the
 * order the consumer of this list - a syndication feed - will re-sort into
 * anyway: `pubDate` is the story's own `created_at_i`. Sorting here to match
 * means the `LIMIT` drops the items a reader would have seen at the bottom of
 * the list, not an arbitrary slice of them.
 *
 * The two orderings never actually interleave, since an edition is a calendar
 * day window and stories cannot straddle one; the difference is only that rank
 * stops deciding the order within a day.
 *
 * The join excludes editions still marked pending, matching `listEditions` and
 * `latestEdition`, so a half-ingested day cannot surface in the feed.
 */
export function recentStories(limit: number): StoryRow[] {
  return getDb()
    .query<StoryRow, [number]>(
      `SELECT s.* FROM stories s
         JOIN editions e ON e.date = s.edition_date
        WHERE e.state != 'pending'
        ORDER BY s.created_at_i DESC
        LIMIT ?`,
    )
    .all(limit);
}

export function getStory(id: number): StoryRow | null {
  return getDb().query<StoryRow, [number]>("SELECT * FROM stories WHERE id = ?").get(id) ?? null;
}

export function latestEdition(): string | null {
  const row = getDb()
    .query<{ date: string }, []>(
      "SELECT date FROM editions WHERE state != 'pending' ORDER BY date DESC LIMIT 1",
    )
    .get();
  return row?.date ?? null;
}

export function editionExists(date: string): boolean {
  return Boolean(
    getDb()
      .query<{ present: number }, [string]>(
        "SELECT 1 AS present FROM editions WHERE date = ? AND state != 'pending'",
      )
      .get(date),
  );
}

/** One row of the archive index. `built_at` is null until the edition closes. */
export interface EditionSummary {
  date: string;
  story_count: number;
  built_at: number | null;
}

/** Give each day a recognisable headline without loading 90 story lists. */
export function archiveIndex() {
  return getDb()
    .query<EditionSummary & { headline: string | null }, []>(
      `SELECT date, story_count, built_at,
         (SELECT title FROM stories WHERE edition_date = e.date ORDER BY rank LIMIT 1) AS headline
       FROM editions e WHERE state != 'pending' ORDER BY date DESC LIMIT 1000`,
    )
    .all();
}

export function listEditions(limit = 100, offset = 0): EditionSummary[] {
  return getDb()
    .query<EditionSummary, [number, number]>(
      `SELECT date, story_count, built_at FROM editions
       WHERE state != 'pending' ORDER BY date DESC LIMIT ? OFFSET ?`,
    )
    .all(limit, offset);
}
