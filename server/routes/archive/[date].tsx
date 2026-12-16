import { defineHandler } from "nitro/h3";
import { editionExists, getEditionStories, today } from "~/core/edition";
import { Shell, pageAttrs } from "~/web/layout";
import { readPreferences } from "~/web/settings";
import { longDate } from "~/web/format";
import { rssEditionPath } from "~/rss/channel";
import { editionPage } from "~/web/edition-cache";
import { EditionView, NotFoundView } from "~/web/views";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * `GET /archive/<YYYY-MM-DD>` - one past edition.
 *
 * Editions are immutable once built, so this can be cached hard. That is what
 * makes the service worker's cache-first strategy for this path correct rather
 * than merely convenient.
 *
 * A typo returns 404 rather than an empty edition page, so neither a browser
 * nor the worker caches a page for a day that will never exist.
 */
export default defineHandler((event) => {
  const prefs = readPreferences(event);
  const date = event.context.params?.date ?? "";
  const known = DATE.test(date) && editionExists(date);

  if (!known) {
    return (
      <html {...pageAttrs({ prefs, status: 404, cacheControl: "no-store" })}>
        <Shell title="No such edition" prefs={prefs} path="/archive">
          <NotFoundView message={`There is no edition for ${date}.`} />
        </Shell>
      </html>
    );
  }

  const day = today();
  return editionPage(`/archive/${date}`, day, prefs, (saveSize) => {
    const stories = getEditionStories(date);
    return (
      <html
        {...pageAttrs({ prefs, cacheControl: "public, max-age=86400" })}
      >
        <Shell
          title={longDate(date)}
          prefs={prefs}
          path="/archive"
          description={`The top ${stories.length} Hacker News stories of ${longDate(date)}.`}
          feed={{ href: rssEditionPath(date), title: `Hacker News \u2014 ${longDate(date)}` }}
        >
          <EditionView
            date={date}
            today={day}
            stories={stories}
            save={saveSize(date)}
          />
        </Shell>
      </html>
    );
  });
});
