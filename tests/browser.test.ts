import { expect, test } from "bun:test";
import { fetchPage, setBrowserReplayForTests } from "~/core/fetcher";
import { defuddleHtml } from "~/core/extract";

test("extracts client-rendered prose instead of the loading shell or discussion", async () => {
  setBrowserReplayForTests(async route => {
    if (!route.request().isNavigationRequest()) return route.abort();
    await route.fulfill({
      contentType: "text/html",
      body: `<main>Loading…</main><script>
        setTimeout(() => {
          document.querySelector("main").innerHTML =
            "<article>" + "<p>Rendering after navigation reveals this essay about the design of small electronic paper readers.</p>".repeat(6) +
            "</article><section id='comments'>" + "<p>Unrelated discussion</p>".repeat(40) + "</section>";
        }, 200);
      </script>`,
    });
  });
  try {
    const page = await fetchPage("https://example.test/essay");
    const result = await defuddleHtml(page.html, page.finalUrl);
    expect(result.xhtml).toContain("Rendering after navigation");
    expect(result.xhtml).not.toContain("Unrelated discussion");
  } finally {
    setBrowserReplayForTests(undefined);
  }
}, 15_000);
