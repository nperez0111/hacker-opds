/**
 * EPUB stylesheet.
 *
 * Inlined as a TS module rather than a bundled asset: it needs no runtime I/O,
 * survives Rolldown bundling unconditionally, and is testable outside Nitro.
 *
 * Constraints this is written against:
 *  - Colour is an accent only; links, weights and rules survive greyscale.
 *  - Readers (KOReader, Kobo, Boox) routinely override font-family, font-size
 *    and line-height. Nothing here should *depend* on those winning, so layout
 *    is driven by margins/borders instead.
 *  - Horizontal space is scarce on a 6" screen. Comment nesting uses a 1px
 *    rule + small padding instead of wide indents (see COMMENT_INDENT_MAX_DEPTH).
 *  - No @font-face, no colour profiles, no media queries: maximum compatibility.
 */

export const EPUB_CSS = `@charset "utf-8";

body {
  margin: 0.9em 5%;
  word-wrap: break-word;
  overflow-wrap: anywhere;
  padding: 0;
  line-height: 1.5;
  text-align: left;
  widows: 2;
  orphans: 2;
}

h1, h2, h3, h4, h5, h6 {
  line-height: 1.25;
  margin: 1.2em 0 0.5em;
  page-break-after: avoid;
  break-after: avoid;
}

h1 { font-size: 1.5em; }
h2 { font-size: 1.3em; }
h3 { font-size: 1.15em; }
h4, h5, h6 { font-size: 1em; }

p {
  margin: 0 0 0.8em;
  text-indent: 0;
}

a {
  color: inherit;
  text-decoration: underline;
}

hr {
  border: 0;
  border-top: 1px solid #888;
  margin: 1.5em 0;
  height: 0;
}

/* Use the reader’s own typeface for prose and a separate voice for controls. */
.brand {
  font-size: 1.24em;
  font-weight: bold;
  border-bottom: 1px solid #aaa;
  padding-bottom: 0.65em;
  margin-bottom: 1em;
}
.mark {
  display: inline-block;
  font-family: sans-serif;
  background: #d34b09;
  color: white;
  text-align: center;
  line-height: 1.45;
  width: 1.45em;
  border-radius: 0.22em;
  margin-right: 0.2em;
}
.title {
  font-size: 1.75em;
  line-height: 1.16;
  margin: 0 0 0.35em;
  hyphens: none;
}
.kicker, .thread-head, .rank, .lvl {
  font-family: monospace;
  color: #b23e07;
  font-weight: bold;
}
.kicker, .thread-head {
  font-size: 0.88em;
  letter-spacing: 0.045em;
  text-transform: uppercase;
  margin: 1em 0 0.55em;
  page-break-after: avoid;
}
.meta, .sources, .chead, .actions {
  font-family: sans-serif;
  font-size: 0.82em;
  line-height: 1.5;
  margin: 0.3em 0;
}
.actions {
  margin: 0.8em 0 1.2em;
  page-break-inside: avoid;
}
.actions a {
  display: inline-block;
  border: 1px solid #999;
  border-radius: 0.42em;
  margin: 0.15em 0.27em 0.15em 0;
  padding: 0.5em 0.76em;
  text-decoration: none;
  font-weight: bold;
}
.actions a:first-child {
  background: #242322;
  border-color: #242322;
  color: white;
}
.frontmatter { margin-bottom: 1.6em; }
.end {
  margin-top: 1.5em;
  border-top: 2px solid #b23e07;
  page-break-inside: avoid;
}
.toc-item .meta a, .time { white-space: nowrap; }
.toc {
  list-style: none;
  margin: 1em 0;
  padding: 0;
}
.toc-item, .preview {
  margin: 0;
  border-top: 1px solid #bbb;
  padding: 0.8em 0;
  page-break-inside: avoid;
  break-inside: avoid;
  line-height: 1.3;
}
.toc-item { padding-left: 2em; }
.headline, .preview a {
  display: block;
  font-size: 1.08em;
  text-decoration: none;
  font-weight: bold;
}
.rank {
  display: inline-block;
  width: 2em;
  margin-left: -2em;
  font-size: 0.92em;
}
.toc-item .meta { font-size: 0.78em; }

/* ---------- article body ---------- */

blockquote {
  margin: 0.8em 0 0.8em 1em;
  padding-left: 0.8em;
  border-left: 2px solid #999;
  font-style: italic;
}

pre {
  margin: 0.8em 0;
  padding: 0.5em;
  border: 1px solid #ccc;
  font-size: 0.8em;
  line-height: 1.35;
  white-space: pre-wrap;
  word-wrap: break-word;
  overflow-wrap: break-word;
}

code {
  font-family: monospace;
  font-size: 0.9em;
}

pre code {
  font-size: 1em;
}

code.math {
  font-style: italic;
}

img {
  max-width: 100%;
  /* Cap height too: a tall narrow image otherwise fills several screens and
     forces the reader to page through one picture. */
  max-height: 100vh;
  height: auto;
  /* Images arrive greyscale already; centring keeps figures from hugging the
     left margin when they are narrower than the text column. */
  display: block;
  margin: 0.6em auto;
}

figure {
  margin: 1em 0;
  text-align: center;
}

figcaption {
  font-size: 0.8em;
  margin-top: 0.3em;
}

table {
  border-collapse: collapse;
  font-size: 0.85em;
  margin: 1em 0;
  width: 100%;
}

th, td {
  border: 1px solid #999;
  padding: 0.3em 0.4em;
  text-align: left;
  vertical-align: top;
}

th {
  font-weight: bold;
}

ul, ol {
  margin: 0 0 0.8em;
  padding-left: 1.4em;
}

li {
  margin-bottom: 0.3em;
}

/* ---------- extraction failure stub ---------- */

.stub {
  border: 1px solid #999;
  padding: 0.8em;
  margin: 1em 0;
  font-size: 0.9em;
}

.stub .reason {
  font-weight: bold;
}

/* ---------- comments ---------- */

.comment { margin: 0 0 1.25em; }
.chead {
  margin: 0 0 0.4em;
  page-break-after: avoid;
  break-after: avoid;
}
.who { font-weight: bold; text-decoration: none; font-size: 1.08em; }
.op { color: #b23e07; }
.cbody p { margin: 0 0 0.55em; }
.cbody p:last-child { margin-bottom: 0; }

/*
 * HN quotes. Users prefix a line with a > marker and the site renders it as an
 * ordinary paragraph, so quoted text and the reply to it look identical.
 *
 * Italic text plus a heavier left bar separates the two. The bar is 3px where
 * the nesting rules below are 1px, so the two never read as the same thing,
 * and the effect survives on panels that dither a background fill into mush.
 */
.comment > .cbody p.quote {
  font-style: italic;
  border-left: 3px solid #b23e07;
  padding-left: 0.6em;
  margin-left: 0;
}

/*
 * Consecutive quoted paragraphs are one quotation, so tighten the gap between
 * them to read as a single block rather than a stack of separate ones.
 */
.comment > .cbody p.quote + p.quote {
  margin-top: -0.25em;
}

/*
 * Nesting rules. The step is 0.45em rather than 0.6em, which buys a fifth
 * visible level while still ending narrower than the old four did: d5 sits at
 * 2.25em of total left offset where the old d4 sat at 2.4em. On a 6" panel
 * every em of body width matters, and the bar carries the structure anyway --
 * the indent only has to be large enough to tell two adjacent bars apart.
 */
.d1 { border-left: 1px solid #999; padding-left: 0.45em; margin-left: 0; }
.d2 { border-left: 1px solid #999; padding-left: 0.45em; margin-left: 0.45em; }
.d3 { border-left: 1px solid #999; padding-left: 0.45em; margin-left: 0.9em; }
.d4 { border-left: 1px solid #999; padding-left: 0.45em; margin-left: 1.35em; }
.d5 { border-left: 1px solid #999; padding-left: 0.45em; margin-left: 1.8em; }

/* Cap the indent, not the visible level number. */
.dx { border-left: 1px solid #999; padding-left: 0.45em; margin-left: 1.8em; }
.thread-head {
  border-top: 2px solid;
  padding-top: 0.65em;
  margin-bottom: 1em;
}
.thread-head a {
  font-family: sans-serif;
  text-transform: none;
  letter-spacing: 0;
}
`;

/** Href used for the stylesheet inside the EPUB, relative to OEBPS/. */
export const EPUB_CSS_HREF = "style.css";

/** Manifest id for the stylesheet resource. */
export const EPUB_CSS_ID = "css";
