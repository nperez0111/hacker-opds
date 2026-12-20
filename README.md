# hacker-opds

The top 30 Hacker News stories of each day, turned into EPUBs and served over
OPDS, RSS and the web — for reading on an e-ink device instead of a phone.

Each story becomes a book containing the extracted article text and the entire
comment tree. Each day becomes a digest containing all thirty. Point KOReader,
Kobo, Boox or Calibre at the OPDS catalogue and the day's reading is already
waiting on the device.

![The day's edition on the web](docs/screenshots/hn-opds-home.png)

## Why

Hacker News is a good reading list and a bad reading surface. The article is on
someone else's site behind their layout, the discussion is somewhere else again,
and both are on a backlit screen that is very good at interrupting you.

This takes the same content and makes it finishable: article and comments in one
file, on a device with no notifications, that you can read outside.

## What it does

- **Selects** the top 30 stories posted in a calendar day, ranked by points,
  using the Algolia HN search API.
- **Extracts** the article with [defuddle](https://github.com/kepano/defuddle),
  embedding images (resized, re-encoded, cached across builds).
- **Fetches the comment tree** by parsing Hacker News' own item page — one
  request per story, complete coverage including collapsed subtrees, in exact
  display order.
- **Builds an EPUB** per story and one digest per day, byte-deterministically,
  so the SHA-256 can be served as a strong ETag with `immutable`.
- **Publishes** the result as an OPDS 1.2 catalogue, RSS feeds with full article
  bodies, and a website designed for e-ink.

The previous day's edition is published at local midnight. Its ranking is a
stable snapshot, marked provisional for the configured lag and then finalized
without replacing stories or EPUBs. If ingestion is delayed, the homepage shows
the latest available edition with its actual date. Editions are kept for 90 days.

## Screenshots

### The catalogue

The first tile is the day's complete edition. Each story also has its own book.
Both covers use the website's pixel mountains and orange sun, with dark type
on ivory. Story headlines resize to fit.

### Inside a book

In the daily edition, tap a headline to read the article or its comment count
to go straight to the discussion. From the article, you can skip to the next
story or return to your place in the contents.

Single-story books open with a reading time estimate, links to the original
article and Hacker News, and previews of up to three of the busiest threads.

![Browser preview of the daily cover, contents and single-story overview](docs/screenshots/epub-edition.png)

In the discussion, follow a reply back to its parent or move between threads.
Comment headers show depth and flag the original submitter. Quoted passages
are set apart from replies.

![Browser preview of a story cover, article and discussion](docs/screenshots/epub-reading.png)

### On the device

Point KOReader at `/opds` once and the catalogue is there permanently.

![Adding the catalogue in KOReader](docs/screenshots/koreader-opds-setup.png)

![Browsing the catalogue in KOReader](docs/screenshots/koreader-opds-library.png)

Covers are generated at 1000×1600 — the aspect Kindle and Kobo expect — so a
downloaded book looks like a book on the shelf rather than a grey placeholder.

![A generated cover on the device](docs/screenshots/koreader-epub-cover-page.png)

![The discussion on the device](docs/screenshots/koreader-epub-comments-section.png)

### On the web

The website is server-rendered HTML that works with **no JavaScript and no CSS**.
Comment threads collapse through native `<details>`, with sticky headers that
stack by depth so the ancestry of whatever you are reading stays on screen and
any level can be collapsed from where you are. Reading font and light/dark theme
are stored in a cookie and switched by plain links, so the first byte already
carries the right theme — no flash, which on e-ink is a full panel refresh.

## Running it

### Docker

Use the provided Compose file for the reader and its private browser service:

```bash
docker compose up -d
```

Compose uses the deployment's `TZ` value for both the container clock and
`EDITION_TZ`, defaulting to `Europe/Amsterdam`. Set it in the shell, in
Portainer's stack environment, or in a `.env` file before deploying:

```bash
TZ=America/New_York docker compose up -d
```

The reader sends `POST /render` to the private browser service with the story
URL, user agent and fetch limits. The service runs Playwright and returns the
rendered HTML, final URL, HTTP status and content type. Each uncached external
story gets a fresh headless Chromium process, one at a time, closed after
rendering. The reader handles extraction, EPUBs and storage. A failed browser
service leaves the build eligible for retry.

Keep the browser private: it accepts URLs without authentication. It has no
archive mount or published port. The container runs as `bun` with Chromium's
namespace sandbox disabled for Docker's default seccomp profile. Both images build on
`oven/bun:1-alpine`. The browser runs the locked Playwright driver under Bun
with Alpine's Chromium headless shell. CI tests them together because Alpine
updates Chromium independently of Playwright. The browser image uses the
same registry package as the reader with a `browser-` tag prefix (`browser-main`
alongside `main`).

Upgrade both images together. Existing Portainer stacks can keep the old
`PLAYWRIGHT_WS_ENDPOINT` address and `curl` check on `/`: the reader converts
the address to HTTP. New stacks use `BROWSER_URL=http://browser:3000` and
`GET /healthz`. Remove any old browser command override and `stdin_open`.

The reader runs as a non-root
user, stores everything under `/data`, and ships a healthcheck that reads
`/healthz` rather than trusting the status code (the endpoint answers 200 even
when degraded, by design).

Multi-arch images (`linux/amd64`, `linux/arm64`) are published to GHCR on every
push to `main`, signed with cosign and carrying build provenance attestations.

### From source

Use the latest [Bun](https://bun.sh) 1.x (see `.bun-version`). The built-in
development checks require Bun 1.5 or newer.

```bash
bun install
bun --bun playwright-core install --with-deps --only-shell chromium
bun dev              # http://localhost:3000
```

`bun dev` starts the reader and a private renderer on `127.0.0.1:3001`.
Use `bun run dev:reader` with `BROWSER_URL` to use an existing renderer.
For `bun run start`, `bun run start:aot` or `bun run ingest --build` without
the dev server, keep `bun run browser` running in another terminal or set
`BROWSER_URL` to a running service.

Nothing appears until an edition is ingested. Editions close six hours after the
day ends, so start with yesterday:

```bash
bun run ingest                 # yesterday, in the configured timezone
bun run ingest 2026-08-16      # a specific day
bun run ingest 2026-08-16 --build   # ingest, then build every EPUB and the digest
```

Without `--build` the hourly prewarm task picks the edition up — it sweeps up to
30 unbuilt stories per run, so a few days of backfill clear over a morning — or
you can just request a book and it will build on demand. `--build` only writes the day's
digest if every story succeeded — a digest with a hole in it would otherwise be
cached and served as though it were complete.

For production:

```bash
bun run build
bun run start
```

### Try Bun's ahead-of-time compiler

With Bun 1.5 or newer, compile the production reader and run it locally:

```bash
bun run build:aot
bun run start:aot
```

`bun run compile:server` writes `.output/reader`. This executable embeds the Bun runtime,
the server, the native SVG renderer, and the maintenance commands. You can move
it to a compatible host without installing Bun or copying `node_modules`.
Rebuild for each CPU, OS and libc. Run `bun run test:aot` with Chromium installed
to test the binary against a temporary archive and a local JavaScript article.
Use `TEST_AOT=1 bun run test:integration` to check an existing archive.

`scripts/compile-server.ts` trims runtime APIs the reader doesn't use, keeping
SQLite, native addons and all locales. The exclusions override Bun's detection.
Review them when adding dependencies. CI tests the Alpine binary from the AOT
image, including article extraction, SVG rendering and EPUB downloads.

To try it with the Compose archive, set
`READER_IMAGE=ghcr.io/nperez0111/hacker-opds:aot-main` and run `docker compose up -d`.
Alternatively, build both images locally:

```bash
docker build --target aot -t hacker-opds:aot .
docker build -f Dockerfile.browser -t hacker-opds:browser .
READER_IMAGE=hacker-opds:aot BROWSER_IMAGE=hacker-opds:browser docker compose up -d
```

The AOT image contains one application binary, `/usr/local/bin/reader`, plus
the Alpine loader and shared libraries, CA certificates, time zone data and
user records. It still uses the separate browser service. Let Compose inherit
the image health check (`reader health`); remove any old `bun -e` override.

This uses the same data volume as the regular reader. Run `docker compose up -d`
without the image overrides to switch back. AOT is experimental; the default
Docker build and `main` tag still run the JavaScript bundle.

## Endpoints

### Website

| Path              |                                                             |
| ----------------- | ----------------------------------------------------------- |
| `/`               | Yesterday's edition in `EDITION_TZ`                         |
| `/archive`        | Every edition still in retention                            |
| `/archive/{date}` | One edition                                                 |
| `/story/{id}`     | Article and full comment tree                               |
| `/search?q=`      | Full-text search over titles and article bodies             |
| `/saved`          | Device-local save-for-later queue with offline availability |
| `/settings`       | Reading font and theme                                      |
| `/offline`        | Service worker fallback                                     |

### Catalogue and feeds

| Path                                      |                                                             |
| ----------------------------------------- | ----------------------------------------------------------- |
| `/opds`                                   | OPDS 1.2 root (navigation)                                  |
| `/opds/today`                             | The latest edition                                          |
| `/opds/archive`, `/opds/archive/{date}`   | Past editions                                               |
| `/opds/search?q=`, `/opds/opensearch.xml` | OpenSearch                                                  |
| `/rss`                                    | The 50 newest stories, full article bodies, EPUB enclosures |
| `/rss/archive/{date}`                     | One edition as RSS                                          |

### Files

| Path                                                 |                                                   |
| ---------------------------------------------------- | ------------------------------------------------- |
| `/epub/story/{id}.epub`                              | One story                                         |
| `/epub/edition/{date}.epub`                          | The whole day                                     |
| `/cover/story/{id}.png`, `/cover/edition/{date}.png` | Generated covers                                  |
| `/healthz`                                           | Process identity and a lightweight database check |
| `/healthz?details=1`                                 | Also count editions, stories, articles and builds |
| `/robots.txt`                                        | Disallows everything — see below                  |

## Configuration

Environment variables have no prefix. `src/defaults.ts` is the single source of
truth; everything below can be overridden.

### Editions

| Variable              | Default            |                                            |
| --------------------- | ------------------ | ------------------------------------------ |
| `EDITION_TZ`          | `Europe/Amsterdam` | The zone a "day" is measured in            |
| `EDITION_LAG_HOURS`   | `6`                | When the midnight snapshot is marked final |
| `EDITION_STORY_LIMIT` | `30`               | Stories per edition                        |
| `RETENTION_DAYS`      | `90`               | How long editions are kept                 |

### Output

| Variable                   | Default                      |                                         |
| -------------------------- | ---------------------------- | --------------------------------------- |
| `PUBLIC_BASE_URL`          | _(derived from the request)_ | Set only if the derived origin is wrong |
| `DATA_DIR`                 | `./.data`                    | SQLite database and blobs               |
| `RSS_ITEM_LIMIT`           | `50`                         | Stories in the site-wide feed           |
| `SEARCH_RESULT_LIMIT`      | `25`                         | Results per page                        |
| `COMMENT_INDENT_MAX_DEPTH` | `5`                          | Indent cap; deeper comments flush left  |
| `DIGEST_THREADS_PER_STORY` | `20`                         | Threads per story in the daily digest   |
| `DIGEST_COMMENT_MAX_DEPTH` | `4`                          | Comment depth cap in the digest         |

`PUBLIC_BASE_URL` is worth understanding: OPDS feeds carry absolute URLs, so a
catalogue that advertises `localhost` loads fine on the e-reader and then fails
on every download. By default the origin is taken from the request, which is
always reachable by definition. Set this only when a proxy hides the real one.

### Images

| Variable               | Default   |                              |
| ---------------------- | --------- | ---------------------------- |
| `IMAGE_MAX_WIDTH`      | `800`     | Downscale target             |
| `IMAGE_QUALITY`        | `72`      | JPEG quality                 |
| `MAX_EPUB_IMAGE_BYTES` | `4194304` | Skip images larger than this |

### Politeness

| Variable               | Default                 |                                                               |
| ---------------------- | ----------------------- | ------------------------------------------------------------- |
| `FETCH_CONCURRENCY`    | `4`                     | Parallel story builds; browser renders are serial             |
| `BROWSER_URL`          | `http://127.0.0.1:3001` | Private renderer base URL; Compose uses `http://browser:3000` |
| `FETCH_TIMEOUT_MS`     | `20000`                 |                                                               |
| `PER_DOMAIN_DELAY_MS`  | `1000`                  | Gap between hits on one domain                                |
| `HN_REQUEST_DELAY_MS`  | `2000`                  | Gap between HN item pages (serialised)                        |
| `HN_MAX_WAIT_MS`       | `1800000`               | How long a background build waits out a throttle              |
| `HN_ON_DEMAND_WAIT_MS` | `20000`                 | The same, when a reader is waiting                            |
| `MAX_FETCH_BYTES`      | `5242880`               |                                                               |
| `RESPECT_ROBOTS`       | `false`                 | See below                                                     |
| `USER_AGENT_CONTACT`   | _(empty)_               | Contact URL or email in the User-Agent                        |

Set `USER_AGENT_CONTACT` if you run this anywhere public. It costs nothing and
it is the difference between a site owner emailing you and blocking you.

### Runtime

| Variable     | Default    |                                                                            |
| ------------ | ---------- | -------------------------------------------------------------------------- |
| `PORT`       | `3000`     |                                                                            |
| `TZ`         | _(system)_ | Cron schedules use process local time                                      |
| `LOG_LEVEL`  | `info`     | Log level: `trace`, `debug`, `info`, `warn`, `error`, `fatal`, or `silent` |
| `LOG_PRETTY` | `false`    | NDJSON off, human-readable on                                              |
| `GIT_SHA`    | _(empty)_  | Surfaced by `/healthz`                                                     |

## Scripts

```
bun install          # install dependencies from bun.lock
bun dev              # dev server, pretty logs, debug level
bun run build        # production bundle into .output/
bun run start        # run the built server
bun test             # run the offline suite with fixture replay
bun check            # type-check the app, scripts and tests
bun fmt              # format files (CI uses bun fmt --check)
bun lint             # lint the app, scripts and tests
bun run probe        # crawl the OPDS catalogue and validate it end to end
bun run ingest       # ingest an edition
bun run reindex      # rebuild the search index
bun run reset        # inspect or delete derived data
bun run health       # fetch /healthz
bun run fonts:build  # regenerate the subsetted web fonts
bun run icon:build   # redraw the favicon and the app icons
```

`fonts:build` and `icon:build` are source-generation steps, not part of `build`
or `test`: they reach for the network and rewrite a checked-in TypeScript
module, so a deploy needs neither. `icon:build` sets an "HN" ligature in Charis
SIL Bold, extracts the glyph outlines, and emits the SVG, `favicon.ico` and the
PNG rasters into `src/web/icon-files.ts`.

`reset` reports by default and only deletes when told to:

```bash
bun run reset                      # what is there
bun run reset --epubs              # drop built books, keep content
bun run reset --all --dry-run
```

`probe` is the one to reach for when something looks wrong. It walks the whole
catalogue, follows every link, downloads sample EPUBs and checks their magic
bytes and ETag revalidation:

```bash
bun run probe http://localhost:3000 --deep
```

### In a container

The standalone AOT image exposes the maintenance commands through `reader`:

```bash
docker exec hacker-opds reader ingest 2026-08-16 --build
docker exec hacker-opds reader reindex --all
docker exec hacker-opds reader reset --epubs --date 2026-08-16 --dry-run
```

In the default image, run the bundled scripts by path:

```bash
docker exec hacker-opds bun run /app/.output/server/scripts/ingest.mjs 2026-08-16
docker exec hacker-opds bun run /app/.output/server/scripts/ingest.mjs 2026-08-16 --build
docker exec hacker-opds bun run /app/.output/server/scripts/reindex.mjs --all
docker exec hacker-opds bun run /app/.output/server/scripts/reset.mjs --epubs --date 2026-08-16 --dry-run
```

`docker exec` inherits the image's `USER`, so these already run as `bun` and
write to `/data` exactly as the server does — `-u` is not needed, and `-u root`
would leave root-owned files behind for the server to trip over. They read the
container's environment too, so `DATA_DIR`, `EDITION_TZ` and the rest mean the
same thing to a script as they do to the server.

`probe` is deliberately not shipped. Its headline check is that no catalogue
link leaves the crawl origin, so aimed at `127.0.0.1` from inside the container
it would flag every correctly-formed link on any deployment that sets
`PUBLIC_BASE_URL`. It is a tool to point _at_ a deployment, not to run in one.

Doing this while the server is up is safe, with one exception. SQLite is in WAL
mode and writers wait for each other rather than failing, so an exec'd script
and the hourly prewarm can overlap freely. The coalescer that collapses
duplicate builds is per-process, so two processes can build the same book at
once — but EPUB bytes are deterministic, so that costs work rather than
correctness. The exception is two ingests of the **same** edition at the same
time: artifacts are written straight to their final path rather than through a
rename, and an ingest refreshes points and comment counts, so the two runs can
compute genuinely different bytes for one file and interleave them.

Prefer `ingest <date>` on its own. Plain ingest is one Algolia request and
touches HN not at all; `--build` fetches comment trees, and `HN_REQUEST_DELAY_MS`
is enforced _within_ a process — a second one shares neither the queue nor the
cool-off that a 403 sets, so it doubles the request rate against HN and keeps
knocking while the first process is politely waiting. Ingest the day and let
prewarm build it, or run `--build` knowing the server is idle.

If HN does start refusing, you will see it: the throttle logs at `warn`, and a
run parks as soon as the first build is deferred rather than spending the full
`HN_MAX_WAIT_MS` budget on each remaining story in turn.

## Design notes

A few decisions that are not obvious from the code, and that you would otherwise
have to rediscover.

**Comments come from HN's HTML, not its API.** Algolia's `/items/:id` omits every
subtree under a dead or deleted parent — 24 of 53 comments on one story. Algolia
comment _search_ has no ranking field, so sibling order can only be
chronological, which came out ~50% inverted against HN's real order. The
Firebase API is correct but has no bulk endpoint: 810 requests for a
760-comment thread. Parsing the item page gives complete coverage, exact
ordering, and one request.

**Rate limits are waited out, never routed around.** HN throttles item pages
aggressively and its 403 is a soft throttle page whose body is literally
`Sorry.`. Requests are serialised behind a single slot, and a throttle parks the
whole queue rather than letting thirty stories each rediscover it. Books are
built ahead of demand precisely because nothing needs them at a particular
moment, so waiting costs only time.

**EPUB output is byte-deterministic.** The clock is pinned to the story's own
submission time and every zip entry gets a fixed timestamp, so rebuilding
identical input produces identical bytes. That is what allows the SHA-256 to be
served as a strong ETag with a one-year `immutable` cache policy.

**The website works with no JavaScript and no CSS.** Comment collapsing is native
`<details>`. The theme and font switcher are plain links that set a cookie
server-side — a client-side toggle would need scripting and would cause a full
white-to-black panel flash on e-ink. The service worker, the scroll-position
correction and the "save edition offline" button are all additive: turn scripting
off and you lose caching, not access.

**Reading state stays on your device.** With JavaScript and browser storage
enabled, story pages resume your reading position (including collapsed comment
threads). Fragment links and browser Back navigation take priority over resume.
Use **Save for later** to bookmark a story in **Saved**, and **Mark read / Mark
unread** to manage its status; opening a story does not silently mark it read.
These controls work on edition and search lists too. Bookmarks do not download
pages: **Save this story offline** does that, and offline availability is checked
against the actual page cache. Downloads remain subject to the 30-day / 64 MB
cache limits. State is not synced; clearing browser data removes it.

**`robots.txt` disallows everything.** This republishes other people's writing
for one reader on one device. Letting it be crawled into a search index or a
training corpus is a different thing. `noindex` ships three ways — robots.txt,
a meta tag, and an `X-Robots-Tag` header on every response, including the EPUBs,
which have no head to put a meta tag in.

**`RESPECT_ROBOTS` is off by default.** Article fetches happen because a reader
asked for a specific link they already saw on HN, which is user-agent behaviour
rather than crawling; this system discovers nothing on its own. The caveat is
real though: the prewarm task fetches a whole edition before anyone asks, which
_is_ closer to crawling. The controls that actually protect sites — identifying
user agent, per-domain delay, concurrency cap, timeouts, size cap — stay on
either way.

## Stack

Bun · [Nitro](https://nitro.build) 3 · [h3](https://h3.dev) v2 ·
[mono-jsx](https://github.com/ije/mono-jsx) · `bun:sqlite` ·
[Playwright](https://playwright.dev) · [defuddle](https://github.com/kepano/defuddle) · linkedom · JSZip ·
[@resvg/resvg-js](https://github.com/yisibl/resvg-js) · Temporal

Fonts are [Charis SIL](https://software.sil.org/charis/),
[Literata](https://github.com/googlefonts/literata) and
[Atkinson Hyperlegible](https://www.brailleinstitute.org/freefont), all under
the SIL Open Font License — subsetted and self-hosted. See
`src/web/fonts/NOTICE.md`. The site icon is an "HN" ligature set in Charis SIL
Bold and reduced to outlines, so it carries the same licence and the same
notice.

## License

[MIT](LICENSE).

The code is mine to license. The articles and comments it renders are not — they
belong to the people who wrote them, and this only reformats them for a device
that cannot read the web comfortably.
