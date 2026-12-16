import { defineHandler } from "nitro/h3";
import { archiveIndex, today } from "~/core/edition";
import { Shell, pageAttrs } from "~/web/layout";
import { readPreferences } from "~/web/settings";
import { ArchiveView } from "~/web/views";
import { editionPage } from "~/web/edition-cache";

/**
 * `GET /archive` - every edition still inside the retention window.
 *
 * Unpaginated on purpose: retention is 90 days, so this list has a hard
 * ceiling of 90 rows. Pagination would add a control surface for a page that
 * cannot grow past one comfortable scroll.
 */
export default defineHandler((event) => {
  const prefs = readPreferences(event);
  const day = today();
  return editionPage("/archive", day, prefs, () => (
    <html {...pageAttrs({ prefs, cacheControl: "no-cache" })}>
      <Shell
        title="Archive"
        prefs={prefs}
        path="/archive"
        description="Past daily editions of the top Hacker News stories."
      >
        <ArchiveView editions={archiveIndex()} today={day} />
      </Shell>
    </html>
  ));
});
