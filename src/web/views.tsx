/**
 * Page bodies.
 *
 * These are the `<main>` contents only. Routes own the literal `<html>`
 * element, because mono-jsx turns *only* a literal `<html>` in the returned
 * expression into a Response - a component that returns one yields an inert
 * VNode with no status and no headers.
 *
 * Everything here is server-rendered, static markup. No component holds state,
 * nothing is hydrated, and every interactive affordance is a link or a form
 * that works with scripting switched off. The service worker layers offline
 * caching on top; it is never load-bearing.
 */
import type { EditionSummary, StoryListRow, StoryRow } from "~/core/edition";
import type { CommentRow } from "~/core/comments";
import type { ArticleRecord } from "~/core/extract";
import type { SearchResults } from "~/search/query";
import type { EditionSaveSize } from "~/web/size";
import { CACHE_MAX_AGE_DAYS } from "~/web/offline";
import {
  byteSize,
  longDate,
  plural,
  readingTime,
  relativeDay,
  shortDate,
  storyMetaParts,
  submittedAt,
} from "~/web/format";
import { HN_ITEM, articleByline, articleHtml, commentsHtml } from "~/web/story";
import { Landscape } from "~/web/landscape";

const DOT = " \u00b7 ";

/** The glyph the repo owner asked for, and the words that make it mean something. */
const SAVED_GLYPH = "\u2193";
const SAVED_LABEL = "Saved on this device";

/**
 * The marker on a story that is already in the offline cache.
 *
 * Server-rendered and shipped hidden, because whether a page is on the device
 * is knowable only from the Cache API and only in the browser. The page-side
 * script in `~/web/sw` finds these by their `data-saved-mark` attribute -
 * whose value is the URL to look up - and takes the `hidden` attribute off the
 * ones it finds. A reader with no worker, no Cache API or no scripting sees
 * nothing, which is correct: they have nothing saved.
 *
 * A bare arrow is meaningless to anyone who has not been told what it means,
 * so it carries its meaning three ways.
 *
 * `role="img"` with an `aria-label` is the accessible name. The alternative
 * was a visually hidden span beside an `aria-hidden` glyph, which is the older
 * idiom and was written first; it was replaced because `aria-label` on a
 * `role="img"` is the pattern that exists for exactly this - a glyph standing
 * in for a word - and because the span version was three elements and 190
 * bytes rather than one and 145, repeated thirty times on a page rendered by a
 * device where the DOM is the expensive part. Since the marker sits inside the
 * row's anchor, that name becomes part of the link's: a screen reader
 * announces the story and then says it is on the device, which is the whole
 * point.
 *
 * `title` is for the sighted reader who wondered what the arrow meant and
 * rested a pointer on it. It is not sufficient on its own - a title is
 * unreachable by touch, and an e-reader is a touch device - which is why the
 * edition page also prints the legend in words under the save button.
 */
function SavedMark(props: { href: string }) {
  return (
    <span
      class="saved"
      role="img"
      aria-label={SAVED_LABEL}
      title={SAVED_LABEL}
      data-saved-mark={props.href}
      hidden
    >
      {SAVED_GLYPH}
    </span>
  );
}

/** Local-only controls stay hidden when storage or JavaScript is unavailable. */
function ReaderActions(props: { id: number; title: string }) {
  return (
    <div class="reader-actions" data-reader-story={props.id} data-reader-title={props.title} hidden>
      <button class="btn" type="button" data-reader-save>
        Save for later
      </button>
      <button class="btn" type="button" data-reader-read>
        Mark read
      </button>
    </div>
  );
}

function ReaderStatus() {
  return <p class="meta" data-reader-status role="status" aria-live="polite"></p>;
}

/**
 * One row of the story list.
 *
 * The whole row is a single anchor rather than a title link with metadata
 * beside it. An e-reader's touch layer is imprecise and its stylus optional,
 * so the target is the entire block - roughly 4x the area of the title alone.
 *
 * The marker is the row's third flex child rather than something appended to
 * the title, so it occupies a column of its own down the right edge of the
 * list. Inside the title it would reflow the headline when it appeared and
 * would be lost in the middle of a wrapped line; in a column it is scannable
 * from the top of the page, which is what a reader deciding what to open
 * offline is actually doing.
 */
function StoryRowItem(props: { story: StoryListRow; index: number }) {
  const { story, index } = props;
  const href = `/story/${story.id}`;
  const duration = readingTime(story.word_count ?? 0, "short");
  return (
    <li
      data-reader-row={story.id}
      data-comments={story.num_comments}
      data-time={story.created_at_i}
    >
      <a class="story-link" href={href}>
        <span class="rank">{String(index + 1).padStart(2, "0")}</span>
        <span class="story-body">
          <span class="story-title">{story.title}</span>
        </span>
        <SavedMark href={href} />
      </a>
      <div class="facts">
        <span class="source">{story.domain || "Hacker News"}</span>
        <span class="points">
          <span>
            {story.points}
            <span class="unit">{story.points === 1 ? " point" : " points"}</span>
          </span>
        </span>
        <a class="discussion" href={`${href}#comments`}>
          {plural(story.num_comments, "comment")}
        </a>
        {duration ? <span class="duration">{duration}</span> : null}
      </div>
      <ReaderActions id={story.id} title={story.title} />
    </li>
  );
}

export interface EditionViewProps {
  date: string;
  today: string;
  stories: StoryListRow[];
  /**
   * What the save button is about to spend, estimated from the database by
   * `~/web/size`. Required rather than optional: a button that asks for four
   * megabytes without saying so is the thing this exists to stop, and an
   * optional prop is a button that silently goes back to not saying so the
   * first time a new route forgets it.
   */
  save: EditionSaveSize;
  /** Present only on the front page, where "Today" needs an exact date under it. */
  subtitle?: string;
}

export function EditionView(props: EditionViewProps) {
  const { date, stories, save, subtitle } = props;
  // Handed to the service worker as a JSON array. With no worker registered the
  // button stays hidden by CSS, so this costs a disabled reader nothing.
  const saveUrls = JSON.stringify([`/archive/${date}`, ...stories.map((s) => `/story/${s.id}`)]);

  return (
    <>
      <header class="edition-head">
        <div>
          <p class="eyebrow">Daily edition</p>
          <h1 class="page-title">{longDate(date)}</h1>
        </div>
        <Landscape />
      </header>
      {subtitle ? <p class="page-sub">{subtitle}</p> : null}
      {stories.length ? (
        <div class="tools">
          <div class="filters" hidden data-filters role="group" aria-label="Filter stories">
            <button type="button" data-filter="all" aria-pressed="true">
              All stories <span>{stories.length}</span>
            </button>
            <button type="button" data-filter="unread" aria-pressed="false">
              Unread <span data-unread-count hidden></span>
            </button>
            <button type="button" data-filter="read" aria-pressed="false">
              Read
            </button>
          </div>
          <label class="sorting" hidden>
            <select aria-label="Sort stories" data-sort>
              <option value="rank">Top ranked</option>
              <option value="comments">Most discussed</option>
              <option value="time">Newest first</option>
            </select>
          </label>
          <a
            class="download"
            href={`/epub/edition/${date}.epub`}
            title={`Download this edition (${plural(stories.length, "story", "stories")}, EPUB)`}
          >
            EPUB
          </a>
        </div>
      ) : null}
      <ReaderStatus />

      {stories.length === 0 ? (
        <p class="empty">This edition has no stories yet.</p>
      ) : (
        <ol class="stories" data-edition>
          {stories.map((story, i) => (
            <StoryRowItem story={story} index={i} />
          ))}
        </ol>
      )}

      <p class="empty" data-no-matches hidden role="status"></p>

      {/*
        The label states the download, not the storage, and the note under it
        states both. Two different questions are being asked of that number -
        "can I afford this right now, on this radio" and "will this fill my
        reader" - and they differ by about 3.4x, because the reverse proxy
        compresses and the worker's fetch decodes transparently: what crosses
        the network is compressed and what lands in the cache is not. The one
        that belongs on the button is the one that decides whether to press it.

        "up to", because the worker skips whatever is already cached and every
        page opened has been cached as it was read, so the true cost is this
        number or less and never more.
      */}
      <p class="actions" data-offline-ui hidden>
        <button class="btn" type="button" data-save-edition={saveUrls}>
          Save the whole edition (up to {byteSize(save.wireBytes)})
        </button>
        <span class="meta" data-save-status></span>
      </p>
      <p class="offline-note" data-offline-ui hidden>
        {SAVED_GLYPH} marks stories available offline. Opened pages stay on this device for{" "}
        {CACHE_MAX_AGE_DAYS} days. The full edition uses about {byteSize(save.storageBytes)}.
      </p>
    </>
  );
}

export interface ArchiveViewProps {
  editions: (EditionSummary & { headline?: string | null })[];
  today: string;
}

export function ArchiveView(props: ArchiveViewProps) {
  const { editions, today } = props;
  return (
    <>
      <header class="section-head">
        <p class="eyebrow">Daily editions</p>
        <h1 class="page-title">Archive</h1>
      </header>

      {editions.length === 0 ? (
        <p class="empty">No editions have been built yet.</p>
      ) : (
        <ul class="editions">
          {editions.map((edition) => (
            <li>
              <a class="edition-link" href={`/archive/${edition.date}`}>
                <span class="edition-date">
                  {[relativeDay(edition.date, today), shortDate(edition.date)]
                    .filter(Boolean)
                    .join(DOT)}
                </span>
                <span class="edition-count">{plural(edition.story_count, "story", "stories")}</span>
                {edition.headline ? <span class="lead-story">{edition.headline}</span> : null}
              </a>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export interface StoryViewProps {
  story: StoryRow;
  article: ArticleRecord | null;
  threads: CommentRow[][];
  indentMaxDepth: number;
}

export function StoryView(props: StoryViewProps) {
  const { story, article, threads, indentMaxDepth } = props;
  const byline = articleByline(article);
  const words = article?.word_count ?? 0;
  const minutes = readingTime(words);
  const commentCount = threads.reduce((n, t) => n + t.length, 0);

  const body = articleHtml(story, article);
  const available = article && article.state !== "failed" && article.xhtml.trim();
  const label = story.is_text_post ? "Post" : "Article";

  return (
    <>
      {/* The id is the target of "Back to top" at the foot of the discussion.
          The page shell belongs to another module, so the story page anchors
          its own top rather than assuming one exists further out. */}
      <header class="story-head" id="top" data-reading-story={story.id}>
        <div class="story-kicker">
          <strong>
            {label}
            {minutes ? DOT + minutes : ""}
          </strong>
          {story.url ? (
            <a href={story.url} rel="noreferrer">
              Original ↗
            </a>
          ) : null}
        </div>
        <h1 class="page-title">{story.title}</h1>
        {byline.length > 0 ? <p class="page-sub">{byline.join(DOT)}</p> : null}
        <p class="meta" data-reader-state={story.id} hidden></p>
        <div class="reading-tools">
          <a class="btn jump" href="#comments">
            {commentCount > 0 ? `Comments (${commentCount})` : "Comments"}
          </a>
          <ReaderActions id={story.id} title={story.title} />
          <details class="story-more">
            <summary>More</summary>
            <div class="story-options">
              <a class="btn" href={`/epub/story/${story.id}.epub`}>
                Download EPUB
              </a>
              <a class="btn" href={`${HN_ITEM}${story.id}`} rel="noreferrer">
                Discussion on HN ↗
              </a>
              <div data-offline-ui hidden>
                <p class="meta saved-line" data-saved-mark={`/story/${story.id}`} hidden>
                  <span class="saved-glyph" aria-hidden="true">
                    {SAVED_GLYPH}
                  </span>{" "}
                  {SAVED_LABEL}
                </p>
                <p
                  class="meta"
                  data-offline-status={`/story/${story.id}`}
                  data-offline-ui
                  hidden
                  role="status"
                ></p>
                <p class="actions" data-offline-ui hidden>
                  <button
                    class="btn"
                    type="button"
                    data-save-edition={JSON.stringify([`/story/${story.id}`])}
                  >
                    Save this story offline
                  </button>
                  <span class="meta" data-save-status role="status" aria-live="polite"></span>
                </p>
              </div>
            </div>
          </details>
        </div>
        <ReaderStatus />
      </header>

      <article class="article">{html(body)}</article>
      {available ? <div class="end-mark">End of {label.toLowerCase()}</div> : null}

      <section class="comments" id="comments">
        <div class="discussion-title">{story.title}</div>
        <h2>{commentCount > 0 ? plural(commentCount, "comment") : "Comments"}</h2>
        <p class="meta">
          {[
            plural(threads.length, "thread"),
            plural(story.points, "point"),
            submittedAt(story),
          ].join(DOT)}
        </p>
        <div class="discussion-links">
          <a href="#top">↑ {label}</a>
          {threads.length > 0 ? (
            <button type="button" data-fold hidden>
              Collapse all
            </button>
          ) : null}
          {commentCount > threads.length ? (
            <button type="button" data-replies hidden>
              Hide replies
            </button>
          ) : null}
          <a href={`${HN_ITEM}${story.id}`} rel="noreferrer">
            Live on HN ↗
          </a>
        </div>
        {threads.length > 0 ? <ThreadJump label={label} /> : null}
        {html(commentsHtml(story, threads, { indentMaxDepth }))}
        <p class="actions">
          <a class="btn jump" href="#top">
            Back to top
          </a>
        </p>
        <ReaderActions id={story.id} title={story.title} />
      </section>
    </>
  );
}

/** Accessible names for the two halves of the floating control. */
export const THREAD_PREV_LABEL = "Previous comment thread";
export const THREAD_NEXT_LABEL = "Next comment thread";

/**
 * One arrow.
 *
 * An inline SVG rather than a text arrow because this one is a glyph on its own
 * in the middle of a circle, at a size where a font's own arrow would sit off
 * centre by a hairline that is visible at this scale. The saved marker uses a
 * text arrow precisely because it sits *in* a line of text and has to share its
 * metrics.
 *
 * Stroked rather than filled, and with round caps, so it stays even-weighted at
 * any size the reader's type setting produces. The two paths are mirrors of
 * each other about the horizontal, so the pair reads as one control turned
 * around rather than as two unrelated icons.
 */
function ThreadArrow(props: { back: boolean; label: string }) {
  return (
    <button
      class="thread-jump-btn"
      type="button"
      data-thread-jump-to={props.back ? "prev" : "next"}
      aria-label={props.label}
      title={props.label}
    >
      <svg
        class="thread-jump-icon"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2.5"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d={props.back ? "M12 20V5" : "M12 4v15"} />
        <path d={props.back ? "M5 12l7-7 7 7" : "M5 12l7 7 7-7"} />
      </svg>
    </button>
  );
}

/**
 * The floating thread control: back a thread, on a thread.
 *
 * One pinned box holding two buttons rather than two pinned boxes, because the
 * cost this control is rationed for is the repaint of the region under a fixed
 * layer, and that is a cost per layer, not per button. It also means the pair
 * cannot drift apart as the reader's type size changes.
 *
 * Back first in the source, which is both the reading order and the tab order,
 * and matches the left-to-right arrangement the stylesheet gives them. Neither
 * button is ever disabled: knowing whether there is a thread above you is a
 * question about scroll position, and answering it continuously would mean a
 * scroll listener measuring every thread on a device that has just told us,
 * through the media query, only that it can repaint - not that it is fast. A
 * tap with nowhere to go does nothing, which is what running out should feel
 * like at either end.
 */
function ThreadJump({ label }: { label: string }) {
  return (
    <div class="thread-jump" data-thread-jump hidden>
      <a href="#comments">Comments</a>
      <a href="#top">{label}</a>
      <span>Thread</span>
      <ThreadArrow back={true} label={THREAD_PREV_LABEL} />
      <ThreadArrow back={false} label={THREAD_NEXT_LABEL} />
    </div>
  );
}

export interface SearchViewProps {
  results: SearchResults;
}

/** Path plus query string for a page of results at `offset`. */
function searchHref(query: string, offset: number): string {
  const params = new URLSearchParams({ q: query });
  if (offset > 0) params.set("offset", String(offset));
  return `/search?${params.toString()}`;
}

export function SearchView(props: SearchViewProps) {
  const { query, hits, total, limit, offset } = props.results;
  const first = offset + 1;
  const last = offset + hits.length;

  return (
    <>
      <header class="section-head">
        <p class="eyebrow">Story archive</p>
        <h1 class="page-title">Search</h1>
      </header>
      <ReaderStatus />

      {/*
       * A plain GET form, and nothing else.
       *
       * No script, no autocomplete, no live results. On an e-reader every
       * keystroke that repaints the panel is a visible flash, and a browser
       * four major versions behind is a browser where a clever search box is a
       * dead search box. A GET form is also the only kind whose result has a
       * URL, which is what makes a search bookmarkable, shareable and cacheable
       * by the service worker.
       *
       * action is written out rather than left to default to the current URL:
       * submitting from /search?q=old would otherwise carry the old query
       * string forward as a hidden default.
       */}
      <form class="search-form" method="GET" action="/search" role="search">
        <label class="search-label" for="q">
          Search titles and article text
        </label>
        {/*
         * maxLength matches the ceiling the query layer imposes, so the field
         * cannot accept text that will be silently truncated on the server.
         * Autocomplete is left on: the browser's own history of what was typed
         * here before is worth a great deal on a device with an on-screen
         * keyboard, and it costs nothing.
         */}
        <input
          class="search-input"
          type="search"
          id="q"
          name="q"
          value={query}
          maxLength={256}
          enterKeyHint="search"
        />
        <button class="btn btn-primary" type="submit">
          Search
        </button>
      </form>

      {query === "" ? (
        <p class="meta">Search across daily editions. Comments are not indexed.</p>
      ) : total === 0 ? (
        <p class="empty">Nothing in the archive matches {query}.</p>
      ) : (
        <>
          <p class="meta">
            {total > hits.length
              ? `${first}\u2013${last} of ${plural(total, "result")}`
              : plural(total, "result")}
          </p>

          <ol class="stories">
            {hits.map((hit) => (
              <li data-reader-row={hit.id}>
                <a class="story-link" href={`/story/${hit.id}`}>
                  <span class="story-body">
                    <span class="story-title">{hit.title}</span>
                    <span class="story-meta" data-reader-state={hit.id} hidden></span>
                    <span class="story-meta">
                      {[
                        ...storyMetaParts(
                          {
                            domain: hit.domain,
                            is_text_post: hit.url ? 0 : 1,
                            points: hit.points,
                            num_comments: hit.num_comments,
                          },
                          hit.word_count,
                        ),
                        /* The date stays last, after the reading time. It is
                           the one fact here that the edition list never shows,
                           because on an edition list every row shares a date;
                           putting it at the end keeps the first four facts in
                           the same order on both surfaces. */
                        shortDate(hit.edition_date),
                      ].join(DOT)}
                    </span>
                    {hit.snippet ? <span class="story-snippet">{hit.snippet}</span> : null}
                  </span>
                  {/* The same marker as the edition list. A search result is
                      the same destination reached another way, and a glyph
                      that means one thing on one list and nothing on another
                      is worse than no glyph. */}
                  <SavedMark href={`/story/${hit.id}`} />
                </a>
                <ReaderActions id={hit.id} title={hit.title} />
              </li>
            ))}
          </ol>

          {total > limit ? (
            <p class="actions">
              {offset > 0 ? (
                <a class="btn" href={searchHref(query, Math.max(0, offset - limit))}>
                  Previous
                </a>
              ) : null}
              {last < total ? (
                <a class="btn" href={searchHref(query, offset + limit)}>
                  Next
                </a>
              ) : null}
            </p>
          ) : null}
        </>
      )}
    </>
  );
}

export function SavedView() {
  return (
    <>
      <header class="section-head">
        <p class="eyebrow">On this device</p>
        <h1 class="page-title">Saved for later</h1>
        <p class="page-sub">
          Bookmarks are stored in this browser. Download stories separately for offline reading.
        </p>
      </header>
      <noscript>
        <p>Enable JavaScript to use your saved stories.</p>
      </noscript>
      <p class="empty" data-reader-unavailable hidden>
        Browser storage is unavailable. Saved stories cannot be loaded.
      </p>
      <ReaderStatus />
      <div class="empty queue-empty" data-reader-empty hidden>
        <strong>No bookmarks yet</strong>
        <p>Tap the bookmark beside a headline to save it here.</p>
        <a class="btn btn-primary" href="/">
          Browse today’s stories
        </a>
      </div>
      <ul class="stories" data-reader-library></ul>
    </>
  );
}

export function OfflineView() {
  return (
    <>
      <h1 class="page-title">Offline</h1>
      <p class="page-sub">This page has not been saved to your device.</p>
      <p class="offline-note">
        Pages you have already opened stay available offline for {CACHE_MAX_AGE_DAYS} days. To keep
        a whole edition, open it while connected and use <strong>Save the whole edition</strong>.
      </p>
      <p class="actions">
        <a class="btn btn-primary" href="/">
          Today
        </a>
        <a class="btn" href="/archive">
          Archive
        </a>
      </p>
    </>
  );
}

export function NotFoundView(props: { message: string }) {
  return (
    <>
      <h1 class="page-title">Not found</h1>
      <p class="page-sub">{props.message}</p>
      <p class="actions">
        <a class="btn btn-primary" href="/">
          Today
        </a>
        <a class="btn" href="/archive">
          Archive
        </a>
      </p>
    </>
  );
}
