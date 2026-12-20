import { describe, expect, test } from "bun:test";
import { parseXml } from "./helpers/xml";
import { defuddleHtml, failedArticle, hasContent, textPostArticle } from "~/core/extract";
import type { DefuddleResult } from "~/core/extract";
import type { StoryRow } from "~/core/edition";

function expectWellFormed(fragment: string) {
  const doc = `<?xml version="1.0" encoding="UTF-8"?><root>${fragment}</root>`;
  parseXml(doc, "XHTML fragment");
}

function page(body: string, head = ""): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<title>Fixture Title</title>${head}</head><body>${body}</body></html>`;
}

/** Defuddle drops low-scoring nodes, so fixtures need real prose to survive. */
const PROSE = Array.from(
  { length: 6 },
  (_, i) =>
    `<p>Paragraph ${i + 1}. The quick brown fox jumps over the lazy dog, and then
     continues running through the field for a considerable distance while the
     narrator describes the scene in unnecessary but content-bearing detail.</p>`,
).join("\n");

const story = (over: Partial<StoryRow> = {}): StoryRow =>
  ({
    id: 1,
    edition_date: "2026-08-16",
    rank: 1,
    title: "A Story",
    url: "https://example.com/a",
    domain: "example.com",
    author: "alice",
    points: 100,
    num_comments: 10,
    created_at_i: 1_755_302_400,
    story_text: null,
    is_text_post: 0,
    ...over,
  }) as StoryRow;

describe("defuddleHtml", () => {
  test("extracts article content as well-formed xhtml", async () => {
    const html = page(`<article><h1>Fixture Title</h1>${PROSE}</article>`);
    const r = await defuddleHtml(html, "https://example.com/a");

    expect(r.xhtml).toContain("quick brown fox");
    expect(r.wordCount).toBeGreaterThan(50);
    expectWellFormed(r.xhtml);
  });

  test("produces markdown alongside xhtml", async () => {
    const html = page(`<article>${PROSE}</article>`);
    const r = await defuddleHtml(html, "https://example.com/a");

    expect(r.markdown.length).toBeGreaterThan(50);
    expect(r.markdown).toContain("quick brown fox");
    expect(r.markdown).not.toContain("<p>");
  });

  test("reads metadata from meta tags", async () => {
    const html = page(
      `<article>${PROSE}</article>`,
      `<meta name="author" content="Jane Roe">
       <meta property="article:published_time" content="2026-08-01T10:00:00Z">
       <meta property="og:site_name" content="Example Journal">`,
    );
    const r = await defuddleHtml(html, "https://example.com/a");

    expect(r.title).toBe("Fixture Title");
    expect(r.author).toBe("Jane Roe");
    expect(r.site).toBe("Example Journal");
    expect(r.published).toContain("2026-08-01");
  });

  test("strips scripts, styles and navigation chrome", async () => {
    const html = page(`
      <nav><a href="/x">Nav link</a></nav>
      <article>${PROSE}</article>
      <script>window.tracker = 'BEACON_TOKEN';</script>
      <style>.ad { color: red }</style>
      <footer>FOOTER_MARKER</footer>`);
    const r = await defuddleHtml(html, "https://example.com/a");

    expect(r.xhtml).not.toContain("BEACON_TOKEN");
    expect(r.xhtml).not.toContain("<script");
    expect(r.xhtml).not.toContain("<style");
    expect(r.xhtml).toContain("quick brown fox");
  });

  test("resolves relative links and images against the article url", async () => {
    const html = page(
      `<article>${PROSE}<p><a href="/next">next</a></p>
       <p><img src="../img/diagram.png" alt="Diagram"></p></article>`,
    );
    const r = await defuddleHtml(html, "https://example.com/posts/a");

    expect(r.xhtml).toContain("https://example.com/next");
    expect(r.xhtml).toContain("https://example.com/img/diagram.png");
    expectWellFormed(r.xhtml);
  });

  test("preserves code blocks", async () => {
    const html = page(
      `<article>${PROSE}<pre><code class="language-js">const x = 1 &amp;&amp; 2;</code></pre></article>`,
    );
    const r = await defuddleHtml(html, "https://example.com/a");

    expect(r.xhtml).toContain("<pre>");
    expect(r.xhtml).toContain("const x = 1");
    expectWellFormed(r.xhtml);
  });

  test("returns empty xhtml for a document with no content", async () => {
    const r = await defuddleHtml(page("<div></div>"), "https://example.com/a");
    expect(r.xhtml).toBe("");
  });

  test("survives malformed html", async () => {
    const html = `<html><body><article><p>unclosed ${PROSE}<div><span></article>`;
    const r = await defuddleHtml(html, "https://example.com/a");
    expectWellFormed(r.xhtml);
  });

  test("recovers a minified article without explicit html, head or body tags", async () => {
    const html = `<!doctype html><meta charset="utf-8"><title>Minified blog</title>
      <article>${PROSE}<p><a href="notes">Notes</a></p></article>`;
    const r = await defuddleHtml(html, "https://example.com/blog/post");
    expect(r.title).toBe("Minified blog");
    expect(r.xhtml).toContain("https://example.com/blog/notes");
    expect(r.markdown).toContain("Paragraph 6");
    expectWellFormed(r.xhtml);
  });

  test("keeps the original forum post even when replies dominate the page", async () => {
    const html = page(`<div itemtype="https://schema.org/DiscussionForumPosting">
      <div class="crawler-post"><div itemprop="articleBody">
        <p>Our comments will close in February. Save your posts now.</p>
      </div></div>
      <div class="crawler-post" itemprop="comment">${PROSE}</div>
      <div itemtype="http://schema.org/Comment">${PROSE}</div>
      <section id="comments">${PROSE}</section></div>`);
    const r = await defuddleHtml(html, "https://forum.example.com/t/closure/1");
    for (const body of [r.xhtml, r.markdown]) {
      expect(body).toContain("Our comments will close");
      expect(body).not.toContain("quick brown fox");
    }
    expect(r.wordCount).toBeLessThan(20);
  });

  test("drops in-article related-story lists without losing the news", async () => {
    const html = page(`<article><div class="articlesByTag toplist">
      <h3>READ MORE</h3>${PROSE}</div><p>Today's actual report.</p></article>`);
    const r = await defuddleHtml(html, "https://example.com/news");
    expect(r.xhtml).toContain("actual report");
    expect(r.markdown).not.toContain("quick brown fox");
  });

  test("recovers the Bluesky noscript post without the surrounding profile and prompts", async () => {
    const html = page(`<noscript><div id="bsky_post_summary">
      <p id="bsky_did">did:plc:abc</p>
      <p id="bsky_post_text">Short &amp; sweet.</p>
      </div><p>Enable JavaScript to use Bluesky.</p></noscript>`);
    const r = await defuddleHtml(html, "https://bsky.app/profile/example.org/post/abc");
    expect(r.markdown).toBe("Short & sweet.");
    expect(r.wordCount).toBe(3);
    expectWellFormed(r.xhtml);
  });

  test("distinguishes a simulator from an essay with an embedded simulator", async () => {
    const demo = `<canvas></canvas><button>Restart simulation</button><input type="range">`;
    const url = "https://example.com/demo";
    const app = await defuddleHtml(page(`<main>${demo}</main>`), url);
    expect(app.interactive).toBe(true);
    expect(hasContent(app)).toBe(false);
    const essay = await defuddleHtml(page(`<article>${demo}${PROSE}</article>`), url);
    expect(essay.xhtml).toContain("quick brown fox");
    expect(essay.xhtml).not.toContain("Restart simulation");
    expect(essay.interactive).toBeFalsy();
  });

  test("recovers visible prose beside an embed, never just the SEO description", async () => {
    const lead =
      "This photograph was assembled from many exposures taken from different perspectives.";
    const head = `<meta property="og:description" content="${lead} ...">`;
    const embed = `<iframe src="https://example.com/viewer"></iframe>`;
    const html = page(
      `<main>${embed}<aside><p>${lead} <a href="/more">Full story</a>
      <script>TRACKER</script></p></aside></main>`,
      head,
    );
    const r = await defuddleHtml(html, "https://example.com/scene");
    expect(r.xhtml).toContain("https://example.com/more");
    expect(r.markdown).toContain("Full story");
    expect(r.markdown).not.toContain("TRACKER");
    expectWellFormed(r.xhtml);
    const shell = await defuddleHtml(page(embed, head), "https://example.com/scene");
    expect(hasContent(shell)).toBe(false);
    expect(shell.markdown).toBe("");
  });
});

describe("textPostArticle", () => {
  test("renders story text as the article chapter", () => {
    const a = textPostArticle(
      story({
        url: null,
        is_text_post: 1,
        story_text: "<p>What are you working on?<p>Tell us below.",
        title: "Ask HN: What are you working on?",
      }),
    );

    expect(a.state).toBe("text_post");
    expect(a.error_code).toBeNull();
    expect(a.xhtml).toContain("What are you working on?");
    expect(a.word_count).toBeGreaterThan(0);
    expectWellFormed(a.xhtml);
  });

  test("closes hacker news' unclosed paragraph tags", () => {
    const a = textPostArticle(story({ url: null, story_text: "<p>one<p>two<p>three" }));
    expect(a.xhtml.match(/<\/p>/g)).toHaveLength(3);
    expectWellFormed(a.xhtml);
  });

  test("handles a missing body", () => {
    const a = textPostArticle(story({ url: null, story_text: null }));
    expect(a.xhtml).toBe("");
    expect(a.word_count).toBe(0);
  });

  test("carries hacker news attribution", () => {
    const a = textPostArticle(story({ url: null, story_text: "<p>hi</p>", author: "bob" }));
    expect(a.author).toBe("bob");
    expect(a.site).toBe("Hacker News");
  });
});

describe("failedArticle", () => {
  test("records the failure reason without content", () => {
    const a = failedArticle(42, "robots_disallowed");
    expect(a.story_id).toBe(42);
    expect(a.state).toBe("failed");
    expect(a.error_code).toBe("robots_disallowed");
    expect(a.xhtml).toBe("");
    expect(a.word_count).toBe(0);
  });

  test("carries an http status when there was one", () => {
    expect(failedArticle(42, "http_404", 404).http_status).toBe(404);
  });
});

describe("hasContent", () => {
  function parsed(over: Partial<DefuddleResult> = {}): DefuddleResult {
    return {
      xhtml: "",
      markdown: "",
      title: null,
      author: null,
      published: null,
      site: null,
      language: null,
      wordCount: 0,
      ...over,
    };
  }

  test("accepts real prose", () => {
    expect(hasContent(parsed({ xhtml: "<p>Some actual words.</p>", wordCount: 3 }))).toBe(true);
  });

  test("rejects an empty string", () => {
    expect(hasContent(parsed({ xhtml: "" }))).toBe(false);
  });

  // The regression: story 49314744 stored two whitespace characters and was
  // recorded as state='ok', producing a blank chapter that indexed nothing.
  test("rejects whitespace-only content", () => {
    expect(hasContent(parsed({ xhtml: "\n " }))).toBe(false);
    expect(hasContent(parsed({ xhtml: "   \t\n  " }))).toBe(false);
  });

  test("rejects markup that contains no text", () => {
    expect(hasContent(parsed({ xhtml: "<div><p></p><span> </span></div>" }))).toBe(false);
  });

  // Zero words but real images is a comic or a photo essay, not a failure.
  test("accepts image-only content despite a zero word count", () => {
    expect(hasContent(parsed({ xhtml: '<p><img src="https://x/a.png"/></p>' }))).toBe(true);
    expect(hasContent(parsed({ xhtml: '<img alt="missing" />' }))).toBe(false);
  });

  test("rejects app shells and subscription lists but preserves short real posts", () => {
    for (const xhtml of [
      "<p>wasmdroid: loading…</p>",
      "You need to enable JavaScript to run this app.",
      `You signed in with another tab or window. <a>Reload</a> to refresh your session.
       You switched accounts on another tab or window. Reload to refresh your session.
       <p>Dismiss alert</p>`,
      `<ul><li>Global news &#x26; analysis</li><li>FirstFT: the day's biggest stories</li>
       <li>FT Digital Edition: our digitised print edition</li></ul>`,
    ]) {
      expect(hasContent(parsed({ xhtml }))).toBe(false);
    }
    expect(hasContent(parsed({ xhtml: "<p>Loading… is a poor progress indicator.</p>" }))).toBe(
      true,
    );
  });

  test("accepts text even when defuddle reported no word count", () => {
    expect(hasContent(parsed({ xhtml: "<p>Words here.</p>", wordCount: 0 }))).toBe(true);
  });
});
