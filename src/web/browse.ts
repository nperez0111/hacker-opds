// Masks inherit the label's colour and pressed state in both themes.
function icon(path: string, fill = "none") {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${fill}" stroke="black" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

const bookmark = "M5 5Q5 3 7 3H17Q19 3 19 5V21L12 16L5 21Z";
const dark = `
  --bg: #18191c;
  --fg: #f6f3ed;
  --fg-soft: #b1b1b6;
  --rule-soft: #35363a;
  --surface: #242529;
  --orange: #ff884b;
  --far: #844832;
  --near: #c16236;
  --trees: #ff9456;
`;

const ink = `
  color-scheme:light;
  --bg:white;
  --fg:black;
  --accent-bg:black;
  --accent-fg:white;
  --rule:black;
  --fg-soft:black;
  --orange:black;
  --surface:white;
  --rule-soft:black;
  --far:#ccc;
  --near:#777;
  --trees:black;
`;

export const BROWSE_CSS = `
:root {
  --bg: #fcfbf7;
  --fg: #242322;
  --fg-soft: #636263;
  --rule-soft: #deddd7;
  --surface: #f2f1eb;
  --orange: #bf4307;
  --far: #ffc290;
  --near: #f38140;
  --trees: #943d1c;
  --ui: -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif;
  --mono: "SFMono-Regular", Consolas, "Liberation Mono", monospace;
  --rank: 52px;
}
:root[data-theme="dark"] { ${dark} }
@media (prefers-color-scheme: dark) {
  :root[data-theme="auto"] { ${dark} }
}
.masthead, .site-foot, .meta, .page-sub, .offline-note, .story-meta,
.tools, .facts, .btn, .search-form, .edition-count, .settings {
  font: 0.75rem/1.5 var(--ui);
}
.masthead {
  display:flex;
  align-items:center;
  flex-wrap:wrap;
  padding:0;
  border-bottom:1px solid var(--rule-soft);
  margin-bottom:1.75rem;
}
.wordmark a {
  display:flex;
  align-items:center;
  gap:11px;
  font:700 23px/1.2 Georgia,serif;
  letter-spacing:-.7px;
}
.wordmark a::before {
  content:"Y";
  font:500 24px/35px var(--ui);
  width:35px;
  text-align:center;
  border-radius:7px;
  color:white;
  background:#fa6416;
}
.masthead nav {
  flex:1;
  align-items:center;
  margin-left:clamp(28px,5vw,78px);
  gap:28px;
}
.masthead nav a {
  color:var(--fg-soft);
  font:500 15px var(--ui);
  text-transform:none;
  letter-spacing:0;
  text-decoration:none;
  height:78px;
  border-bottom:3px solid transparent;
  padding-top:3px;
}
.masthead nav a[aria-current], .filters button[aria-pressed=true] {
  color:var(--orange);
  border-color:var(--orange);
  font-weight:650;
}
.masthead nav a[href="/search"] { display:none }
.quick-search, .masthead nav a[href="/search"] {
  --icon:${icon("M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5")};
}
.quick-search {
  margin-left:auto;
  position:relative;
  display:flex;
  align-items:center;
  color:var(--fg-soft);
}
.quick-search input {
  font:14px var(--ui);
  background:var(--surface);
  color:var(--fg);
  border:1px solid var(--rule-soft);
  border-radius:8px;
  width:210px;
  padding:10px 32px 10px 37px;
}
.quick-search input::placeholder { color:var(--fg-soft) }
.quick-search kbd, .quick-search::before { position:absolute; pointer-events:none; }
.quick-search::before { left:12px }
.quick-search kbd { right:10px; padding:0 5px; border:1px solid var(--rule-soft); border-radius:4px }
.quick-search:focus-within kbd { display:none }
.masthead nav a[href="#settings"] {
  --icon:${icon("M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0")};
  gap:6px;
}
[data-connection-status] { width:100%; color:var(--orange) }
.edition-head {
  display:flex;
  align-items:center;
  justify-content:space-between;
  border-bottom:1px solid var(--rule-soft);
  margin:-10px 0 0;
  gap:1rem;
  min-height:130px;
}
.eyebrow {
  font:700 13px var(--mono);
  letter-spacing:1.8px;
  text-transform:uppercase;
  color:var(--orange);
  margin:0 0 9px;
}
.eyebrow::before { content:""; display:inline-block; width:25px; border-top:2px solid; vertical-align:middle; margin-right:10px }
.page-title, .story-head h1 { font-size:1.9rem; letter-spacing:-.035em; line-height:1.22; text-wrap:balance }
.edition-head h1 { font-size:clamp(1.45rem,3.2vw,2.1rem); margin:0 0 12px; text-wrap:pretty }
.landscape { width:41%; flex:none; align-self:flex-end; color:var(--orange) }
.tools, .filters, .filters button, .sorting, .download, .facts, .facts > * {
  display:flex;
  align-items:center;
}
.tools { gap:22px; min-height:65px; font-size:15px; color:var(--fg-soft) }
.filters { gap:26px; margin-right:auto }
.filters button {
  font:inherit;
  background:none;
  color:inherit;
  cursor:pointer;
  border:0;
  padding:3px 0 0;
  border-bottom:3px solid transparent;
  height:65px;
  gap:8px;
}
.filters span { background:var(--surface); padding:1px 7px; border-radius:6px; font-size:13px }
.sorting { position:relative; --icon:${icon("M3 6h18M3 12h12M3 18h6")} }
.sorting::before { position:absolute; pointer-events:none }
.sorting::after { content:""; width:6px; height:6px; border:solid currentColor; border-width:0 1.5px 1.5px 0; transform:rotate(45deg); position:absolute; right:3px; top:19px; pointer-events:none }
.sorting select {
  appearance:none;
  -webkit-appearance:none;
  background:transparent;
  color:inherit;
  font:inherit;
  border:0;
  padding:0 21px 0 24px;
  cursor:pointer;
  min-height:48px;
  field-sizing:content;
}
.sorting option { background:var(--bg) }
.download { gap:7px; text-decoration:none; min-height:48px; --icon:${icon("M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5")} }
.stories > li, .editions > li, .stories > li:first-child, .editions > li:first-child { border-width:1px }
[data-reader-row] { position:relative; display:flex; align-items:center; gap:12px }
[data-edition] > li {
  display:grid;
  grid-template-columns:minmax(0,1fr) auto;
  gap:7px 10px;
  padding:20px 0;
}
.story-link { flex:1; min-width:0; gap:0; padding:18px 0; overflow-wrap:anywhere }
[data-edition] .story-link { padding:0; min-height:0 }
[data-edition] .story-link::after { position:absolute; inset:0; content:"" }
.story-title, .edition-date { text-decoration:none; letter-spacing:-.015em }
.story-title { font-size:1.06rem }
.rank { min-width:var(--rank); color:var(--orange); font:500 16px var(--mono) }
.facts { grid-column:1; padding-left:var(--rank); gap:3px 18px; flex-wrap:wrap; font-size:.7rem; color:var(--fg-soft) }
.facts > * { gap:5px }
.source { overflow-wrap:anywhere }
.points::before { content:""; border:5px solid transparent; border-bottom:8px solid var(--orange); margin-top:-6px }
.discussion { position:relative; text-decoration:none; padding:8px 0; margin:-8px 0; --icon:${icon("M5 4h14q2 0 2 2v10q0 2-2 2H10l-6 4v-4q-1 0-1-2V6q0-2 2-2Z")} }
.duration { --icon:${icon("M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2")} }
[data-reader-row] .reader-actions { position:relative; grid-column:2; grid-row:1/3; margin:0; gap:0 }
[data-reader-row] .btn { color:var(--fg-soft); padding:0; border:none; min-width:48px; background:transparent }
[data-reader-save] { --icon:${icon(bookmark)} }
[data-reader-save][aria-pressed=true] { --icon:${icon(bookmark, "black")} }
[data-reader-read] { --icon:${icon("M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0M8 12l3 3 5-6")} }
[data-reader-read][aria-pressed=true] { --icon:${icon("M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0Z M6 12l5 5 7-9-2-2-5 7-3-3Z", "black")} }
[data-reader-row] .btn[aria-pressed=true], .btn[aria-pressed=true], .settings-state { color:var(--orange) }
[data-read=true] .story-title { color:var(--fg-soft); font-weight:400 }
[data-reader-row] [data-reader-state] { display:none }
@supports (mask-image: none) or (-webkit-mask-image: none) {
  .quick-search::before, .masthead a[href="#settings"]::before, .download::before,
  .masthead a[href="/search"]::before,
  .sorting::before, .discussion::before, .duration::before, [data-reader-row] .btn::before,
  .reading-tools .reader-actions .btn::before {
    content:"";
    width:18px;
    height:18px;
    background:currentColor;
    -webkit-mask:var(--icon) center / contain no-repeat;
    mask:var(--icon) center / contain no-repeat;
  }
  .discussion::before, .duration::before { width:15px; height:15px }
  [data-reader-row] .btn::before, .masthead a[href="#settings"]::before { width:21px; height:21px }
  [data-reader-row] .btn, .masthead nav a[href="#settings"] { font-size:0; width:48px; justify-content:center }
  .reading-tools .reader-actions .btn { font-size:0; width:48px; padding:0; justify-content:center; border:0 }
  .reading-tools .reader-actions .btn::before { width:23px; height:23px }
}
.tools [hidden], [data-reader-row][hidden] { display:none }
.site-foot, .story-head, .comments, .settings, .search-form { border-width:1px; border-color:var(--rule-soft) }
.search-input, .btn, .empty, .stub { border:1px solid var(--rule-soft); border-radius:8px }
.btn { padding:.45rem .8rem; font-weight:600 }
.settings { max-width:40rem; margin-inline:auto; padding-bottom:1rem }
.settings-title { font-size:1.55rem; letter-spacing:-.03em }
.settings-options { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,245px),1fr)); gap:10px }
.settings-options li, .settings-options > li:first-child { border:0 }
.settings-option {
  height:100%; align-content:start; align-items:center;
  padding:12px; border:1px solid var(--rule-soft); border-radius:8px;
}
.settings-option-name { order:0 }
.settings-state { order:1; font:700 11px var(--ui); letter-spacing:.08em }
.settings-option-detail { order:2 }
.settings-group { margin:1.2rem 0 .45rem; color:var(--orange); font:700 13px var(--mono); letter-spacing:.09em }
.settings-done { margin-top:1rem }
.settings-close { width:100%; justify-content:center }
.settings-exit { float:right; margin-top:2px }
.section-head { margin:1.7rem 0 1rem }
.section-head .page-sub { margin:.6rem 0 0; font-size:.82rem }
.site-foot a { text-decoration:none }
.site-foot a:hover { text-decoration:underline }
.edition-link { display:grid; grid-template-columns:1fr auto; align-items:center; gap:4px 1rem; padding:.85rem 0 }
.edition-link .edition-date { font:600 .8rem/1.5 var(--ui); color:var(--orange); letter-spacing:0 }
.lead-story { grid-column:1/-1; font-size:1.02rem; line-height:1.35; font-weight:700; overflow-wrap:anywhere }
.edition-count::after { content:" ›"; margin-left:6px; font-size:1rem }
.queue-empty { background:var(--surface); padding:2rem 1rem }
.queue-empty strong { font-size:1.2rem }
.queue-empty p { font:.83rem/1.55 var(--ui); margin:.4rem 0 1rem }
.search-form { display:grid; grid-template-columns:1fr auto; margin-bottom:1rem; padding-bottom:1rem }
.search-label { grid-column:1/-1 }
.search-form .search-input { min-width:0; height:52px; font-size:max(16px,.9rem) }
.search-form .btn { height:52px; margin:0; padding:0 1rem }
.masthead .quick-search:has(+ a):is(:focus-within) input { outline:2px solid var(--orange) }
.masthead nav a[href="/search"][aria-current] + .quick-search { display:none }
[data-reader-library] [data-reader-state] { display:block }
.article a, .cbody a { text-decoration-thickness:1px; text-underline-offset:.16em }
.article blockquote, .cbody blockquote { border-color:var(--orange); padding-left:.8rem }
.article pre, .cbody pre { background:var(--surface); border-radius:6px; border-width:1px; line-height:1.45 }
.article h2, .article h3 { letter-spacing:-.02em; text-wrap:pretty }
.article img { height:auto }
.story-head .actions, .story-head .reader-actions, .story-head p { margin:.6rem 0 }
.settings-option-name { text-decoration:none; font-size:.9rem }
.settings-option[aria-current] { border-color:var(--orange); background:var(--surface); padding-right:.6rem }
.settings-option-detail { font-size:.75rem }
.story-head .page-sub { margin-bottom:.2rem }
.story-head, .end-mark, .comments { max-width:var(--measure); margin-inline:auto }
.story-head { padding-bottom:.4rem; margin-bottom:1rem }
.story-kicker, .reading-tools, .discussion-links, .story-options {
  display:flex; flex-wrap:wrap; align-items:center; gap:0 12px; font: .8rem/1.4 var(--ui)
}
.story-kicker, .discussion-links { justify-content:space-between }
.story-kicker strong, .end-mark {
  color:var(--orange); font:700 .72rem/1.4 var(--ui); letter-spacing:.09em; text-transform:uppercase
}
.story-kicker a, .discussion-links a, .thread-jump a {
  display:inline-flex; align-items:center; min-height:48px
}
.story-kicker { margin:-.5rem 0 .25rem }
.story-head .page-sub { font-size:.84rem; margin-bottom:.65rem }
.reading-tools .reader-actions { margin:0; gap:0 }
.reading-tools .jump { margin-right:auto; gap:8px; background:var(--surface); padding:0 14px }
.reading-tools .jump::after { content:"↓"; font-size:1.1em }
.story-more summary, .stub summary { font:.8rem/48px var(--ui); cursor:pointer }
.story-more[open] { width:100% }
.story-more[open] summary { text-align:right }
.story-options { gap:8px }
.story-options > div { width:100% }
html[data-sw="ready"] .story-options > div[data-offline-ui] { display:block }
.article pre { white-space:pre-wrap; overflow-wrap:anywhere }
.article table { display:block; overflow-x:auto }
.article, .cbody, .story-head, .discussion-title { overflow-wrap:anywhere }
.article .stub { padding:1rem; font-family:var(--ui); font-size:.9rem }
.stub p:last-child { margin-bottom:0 }
.end-mark { display:flex; align-items:center; gap:1rem; margin-block:2rem }
.end-mark::before, .end-mark::after { content:""; flex:1; border-top:2px solid }
.comments { border-top:3px solid var(--fg); padding-top:1rem; margin-top:1.75rem }
.end-mark + .comments { border-top:none; padding-top:0; margin-top:0 }
.discussion-title { font:.85rem/1.4 var(--ui); color:var(--fg-soft) }
.comments h2 { font:700 1.4rem/1.25 var(--ui); margin:.35rem 0 }
.comments > .meta { margin:.3rem 0 }
.discussion-links { margin:.7rem 0; justify-content:start; gap:8px }
.discussion-links a:last-child { margin-left:auto }
.discussion-links button { font:inherit; font-weight:600; color:inherit; background:var(--surface); border:1px solid var(--rule-soft); border-radius:7px; min-height:48px; padding:0 13px; cursor:pointer }
.discussion-links button:disabled { visibility:hidden }
html[data-thread-jump-ready] .discussion-links a:first-child { display:none }
.thread-jump a { min-width:48px; text-decoration:none }
.thread-jump a + a { padding-left:1rem; border-left:1px solid var(--rule-soft) }
.thread-jump a + a::before { content:"↑"; margin-right:6px }
.thread-jump a:first-child { font-weight:750; color:var(--orange) }
.thread-jump span { margin-left:auto; color:var(--fg-soft) }
.thread-jump a + a { margin-left:.4rem }
.thread-jump .thread-jump-btn { font-size:16px; border:1px solid var(--rule-soft); border-radius:8px; background:var(--surface); color:var(--fg) }
.thread-jump .thread-jump-btn:last-child { background:var(--fg); color:var(--bg); border-color:var(--fg) }
.thread { padding-top:.6rem }
.thread + .thread { margin-top:.75rem; padding-top:.25rem; border-top:2px solid var(--fg) }
.thread { scroll-margin-top:var(--bar) }
.comment, .cbody :target { scroll-margin-top:calc(var(--bar) + 2 * var(--tap)) }
.comments .comment > .chead {
  height:var(--tap); padding:0;
  font:.8rem/var(--tap) var(--ui);
  border-bottom:1px solid var(--rule-soft);
  list-style:none
}
.chead::-webkit-details-marker { display:none }
.chead::before { content:"+"; display:inline-block; text-align:center; font:600 19px/21px var(--ui); width:21px; border:1.5px solid; border-radius:5px; margin-right:9px; color:var(--orange); vertical-align:middle }
[open] > .chead::before { content:"−"; line-height:21px }
.comments { --bar:0px; --chead-h:var(--tap) }
html[data-thread-jump-ready] .comments { --bar:60px }
.comments .comment > .chead { top:var(--bar) }
.comments .kids .chead { top:calc(var(--bar) + var(--tap)) }
.comments .kids .kids .chead { position:static; top:auto }
.comments .comment:not([open]) > .chead { height:auto; min-height:48px; line-height:46px }
.fold-preview { display:none }
.comment:not([open]) > .chead .fold-preview {
  display:block; font-weight:400; line-height:1.45; margin:-5px 0 10px;
  text-overflow:ellipsis; overflow:hidden; clear:both
}
.thread:has(> .comment:not([open])) + .thread { margin-top:0; border-top:none; padding-top:0 }
.thread:has(> .comment:not([open])) > .comment { margin:0 }
.comments .comment:not([open]) { margin-bottom:.3rem }
.chead .kidcount { float:right }
.chead .who { color:var(--fg); font-weight:750 }
.chead .op::after { content:" OP"; color:var(--orange) }
.chead .kidcount { font-weight:500 }
.comments .comment:not([open]) > .chead { background:var(--surface); padding-inline:8px }
.cbody { font:.92rem/1.55 var(--ui); padding:.55rem 0 .4rem }
@media (max-width:575px) {
  .reading-tools { gap:5px }
  .reading-tools .jump { padding:.35rem .5rem }
  .thread-jump span { display:none }
  .thread-jump a + a { margin-right:auto }
  html[data-thread-jump-ready] .thread-jump { font-size:15px; gap:5px }
  .thread-jump a + a { padding-left:8px }
  .discussion-links { font-size:15px; gap:6px }
  .discussion-links button { padding:0 8px }
  .comments .comment > .chead { font-size:.78rem }
}
.story-head [data-reader-state] { display:none }
[data-reader-status][data-success] {
  position:absolute;
  width:1px;
  height:1px;
  overflow:hidden;
  clip:rect(0,0,0,0);
}
.tools { flex-wrap:wrap }
.filters button { min-width:48px; justify-content:center }
.masthead nav a { min-width:48px; justify-content:center }
.discussion { min-height:48px; padding:0; margin:-12px 0 }
@media (hover:hover) {
  .story-link:hover .story-title, .edition-link:hover, .discussion:hover, .download:hover,
  .masthead nav a:hover, .filters button:hover, .sorting:hover { color:var(--orange) }
  .btn:not(.btn-primary):hover { background:var(--surface) }
}
@media (max-width:1050px) {
  .masthead nav { gap:18px; margin-left:26px }
  .quick-search input { width:175px }
}
@media (max-width:899px) {
  .masthead { margin-bottom:1rem }
  .masthead-top { padding-top:18px }
  .masthead nav { flex-basis:100%; margin:0; gap:22px }
  .masthead nav a { height:56px }
  .edition-head { min-height:105px }
  .landscape { width:34% }
  .edition-head h1 { font-size:1.35rem }
  .filters { gap:16px }
  .tools { gap:12px; font-size:15px; min-height:54px }
  .filters button { height:54px }
  [data-edition] > li { padding:15px 0 }
  .facts { column-gap:12px; font-size:.75rem }
  :root { --rank:38px }
}
@media (max-width:899px) {
  body { padding-inline:16px }
  .masthead { position:relative }
  .masthead nav { justify-content:space-between; gap:6px }
  .masthead nav a[href="/search"] { display:flex; gap:6px }
  .quick-search { display:none }
  .masthead nav a[href="#settings"] { position:absolute; top:8px; right:-10px }
  .edition-head { min-height:100px; padding-top:14px; gap:8px }
  .edition-head h1 { font-size:1.28rem }
  .eyebrow { font-size:11px }
  .landscape { width:33% }
  [data-reader-row] .reader-actions { margin-right:-9px }
  .facts { gap:5px 11px }
}
@media (min-width:600px) and (max-width:899px) {
  .masthead-top { padding:0 }
  .wordmark a { font-size:20px; gap:8px }
  .masthead nav { flex-basis:auto; justify-content:flex-end; gap:clamp(6px,1.35vw,12px); margin-left:auto }
  .masthead nav a { height:68px }
  .masthead nav a[href="#settings"] { position:static; margin-right:-9px }
  .masthead nav a[href="/search"] { font-size:0; gap:0 }
  .masthead nav a[href="/search"]::before { width:21px; height:21px }
  .edition-head { padding-top:4px }
  .landscape { width:38% }
}
@media (max-width:740px) {
  .points .unit { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0,0,0,0) }
}
@media (max-width:575px) {
  .masthead-top { padding-top:12px }
  .masthead nav a { height:50px }
  .masthead nav a[href="#settings"] { top:5px }
  .masthead nav a[href="/search"]::before { display:none }
  .edition-head { min-height:86px; padding-top:10px }
  .edition-head h1 { font-size:1.16rem }
  .landscape { width:35% }
  .tools { gap:0 4px; min-height:54px }
  .filters { gap:clamp(6px,3vw,16px) }
  .filters button { height:54px; gap:5px }
  .filters [data-unread-count] { display:none }
  .sorting::before { left:12px; width:23px; height:23px }
  .sorting::after { right:5px }
  .sorting select { width:52px; padding:0; color:transparent }
  .sorting option { color:var(--fg) }
  .sorting:has(option:not(:first-child):checked) { color:var(--orange); border-bottom:3px solid }
  .download { font-size:0; width:48px; justify-content:center; gap:0; margin-right:-9px }
  .download::before { width:21px; height:21px }
  [data-edition] > li { padding:15px 0; column-gap:0 }
  [data-reader-row] .reader-actions { flex-direction:column; margin-right:-10px }
  [data-reader-row] .btn { min-height:48px }
  [data-edition] .reader-actions { margin-block:-10px }
  .story-title { font-size:.97rem }
  .rank { font-size:14px }
  :root { --rank:31px }
  .source { flex-basis:100% }
  .facts { font-size:.7rem }
  .discussion { margin:-9px 0 }
  .story-head h1 { font-size:1.5rem }
}
@media (max-width:360px) {
  .filters span { display:none }
  .reading-tools .jump::after { display:none }
  .wordmark a { font-size:20px }
}
@media (scripting:enabled) {
  /* Hold space until the deferred enhancements initialise. */
  .tools .filters[hidden], [data-reader-row] .reader-actions[hidden] { display:flex; visibility:hidden }
  [data-thread-jump][hidden] { display:block; height:60px; visibility:hidden }
  .discussion-links button[hidden] { display:inline-block; visibility:hidden }
}
@media (monochrome), (update:slow) {
  :root[data-theme="auto"] { ${ink} }
  .stories > li, .stories > li:first-child { border-width:2px }
}
:root[data-theme="ink"] { ${ink} }
[data-theme="ink"] .wordmark a::before { background:black }
[data-theme="ink"] .stories > li, [data-theme="ink"] .btn,
[data-theme="ink"] .edition-head, [data-theme="ink"] .masthead { border-width:2px }
[data-theme="ink"] .facts { font-size:.8rem }
[data-theme="ink"] .discussion { text-decoration:underline }
[data-theme="ink"] .btn::before { width:25px; height:25px }
[data-theme="ink"] .landscape path:nth-child(2) { fill:black }
[data-theme="ink"] .filters button[aria-pressed=true] { border-bottom-width:5px }
`;
