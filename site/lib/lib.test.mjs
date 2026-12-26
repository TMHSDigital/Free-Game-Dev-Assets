#!/usr/bin/env node
/**
 * Tests for the site's build modules. Run: node site/lib/lib.test.mjs
 * Each task appends a section; the report block stays last.
 */
import {
  commercialLabel,
  entryPageUrl,
  esc,
  isRealDate,
  STATUS_NOTES,
  verifiedAge,
} from "./shared.mjs";
import { atomFeed, catalogCsv } from "./exports.mjs";
import { batchEntries, displayOrder, nextBatchLimit } from "./rendering.mjs";

let passed = 0;
const failures = [];

// A test that throws (rather than failing an assertion) ends the run. Report
// what had already failed and where the run stopped, so one crash does not
// hide the failures before it.
let lastLabel = "(none yet)";
process.on("uncaughtException", (err) => {
  console.error(`lib.test crashed after ${passed} passing assertions; the last one was "${lastLabel}".`);
  for (const f of failures) console.error(`  - ${f}`);
  console.error(err && err.stack ? err.stack : err);
  process.exit(1);
});

// Sections (#203): each self-contained block runs as one. A section that
// throws is reported as a failure and the run goes on, so one crash does not
// hide the rest. TEST_ONLY=<words> runs only the sections whose name contains
// them (the few assertions outside any section still run).
const ONLY = String(process.env.TEST_ONLY || "").toLowerCase();
let sectionsRun = 0;
async function section(name, fn) {
  if (ONLY && !name.toLowerCase().includes(ONLY)) return;
  sectionsRun += 1;
  try {
    await fn();
  } catch (err) {
    const where = err && err.stack ? err.stack.split("\n").slice(0, 3).join(" | ") : String(err);
    failures.push(`section "${name}" threw: ${where}`);
  }
}

function eq(label, actual, expected) {
  lastLabel = label;
  if (actual === expected) passed += 1;
  else failures.push(`${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}
function has(label, text, needle) {
  lastLabel = label;
  if (String(text).includes(needle)) passed += 1;
  else failures.push(`${label}: expected to contain ${JSON.stringify(needle)}`);
}
function lacks(label, text, needle) {
  lastLabel = label;
  if (!String(text).includes(needle)) passed += 1;
  else failures.push(`${label}: expected not to contain ${JSON.stringify(needle)}`);
}
function throws(label, fn, needle) {
  lastLabel = label;
  try {
    fn();
    failures.push(`${label}: expected an error`);
  } catch (err) {
    if (!needle || String(err.message).includes(needle)) passed += 1;
    else failures.push(`${label}: error did not mention ${JSON.stringify(needle)}; got ${err.message}`);
  }
}

/* shared ----------------------------------------------------------------- */
for (const date of ["2026-01-01", "2026-12-31", "2026-04-30", "2024-02-29", "2000-02-29", "0000-02-29", "0099-12-31"]) {
  eq(`isRealDate accepts ${date}`, isRealDate(date), true);
}
for (const date of ["2025-13-01", "2026-02-30", "2025-02-29", "1900-02-29", "2100-02-29", "2026-04-31", "2026-00-01", "2026-01-00", "2026-01-32", "0099-02-29", "2026-1-01", "2026-01-1", "2026-01-01\n", " 2026-01-01", "2026-01-01T00:00:00Z", "", null, undefined, 20260101]) {
  eq(`isRealDate rejects ${JSON.stringify(date)}`, isRealDate(date), false);
}
eq("esc escapes all five characters", esc(`<a href="x">'&'</a>`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
eq("commercialLabel true", commercialLabel(true), "commercial OK");
eq("commercialLabel varies", commercialLabel("varies"), "per-file review");
eq("commercialLabel unknown", commercialLabel("unknown"), "commercial ?");
eq("commercialLabel false", commercialLabel(false), "non-commercial");
eq("verifiedAge fresh", verifiedAge("2026-09-01", Date.parse("2026-09-24T00:00:00Z")).bucket, "fresh");
eq("verifiedAge missing", verifiedAge(null, Date.now()).bucket, "unknown");
for (const date of ["2025-13-01", "2026-02-30", "2025-02-29", "1900-02-29", "2026-04-31"]) {
  eq(`verifiedAge rejects ${date}`, verifiedAge(date, Date.parse("2026-09-24T00:00:00Z")).bucket, "unknown");
}
eq("entryPageUrl trims the site slash", entryPageUrl({ siteUrl: "https://x.test/site/" }, "a-b"), "https://x.test/site/entry/a-b/");
has("STATUS_NOTES covers needs-review", STATUS_NOTES["needs-review"], "open");

/* markdown: inline --------------------------------------------------------- */
import { renderInline } from "./markdown.mjs";
const passLink = (href) => ({ href, external: /^https?:/.test(href) });
eq("plain text is escaped", renderInline(`a < b & "c"`, passLink), "a &lt; b &amp; &quot;c&quot;");
eq("bold", renderInline("a **b** c", passLink), "a <strong>b</strong> c");
eq("italic", renderInline("a *b* c", passLink), "a <em>b</em> c");
eq("underscores stay literal", renderInline("Rig_Medium and qCC_db", passLink), "Rig_Medium and qCC_db");
eq("code is literal", renderInline("use `**x** <y>`", passLink), "use <code>**x** &lt;y&gt;</code>");
eq("external link", renderInline("[Site](https://a.test/x)", passLink), '<a href="https://a.test/x" rel="noopener noreferrer">Site</a>');
throws("an image inside a line is rejected (#340)", () => renderInline("text ![alt](https://x.org/a.png) more", passLink), "an image is not supported");
eq("an image inside a code span stays literal", renderInline("`![alt](a.png)`", passLink), "<code>![alt](a.png)</code>");
eq("an escaped ! before a link is text", renderInline("Yes\\![t](https://a.test/)", passLink), 'Yes!<a href="https://a.test/" rel="noopener noreferrer">t</a>');
eq("relative link uses the resolver", renderInline("[k](k.md)", () => ({ href: "../k/", external: false })), '<a href="../k/">k</a>');
eq("code inside link text", renderInline("[`docs/provenance.md`](../../docs/provenance.md)", () => ({ href: "https://gh.test/p", external: true })), '<a href="https://gh.test/p" rel="noopener noreferrer"><code>docs/provenance.md</code></a>');
eq("bold inside link text", renderInline("[**x**](https://a.test)", passLink), '<a href="https://a.test" rel="noopener noreferrer"><strong>x</strong></a>');
eq("bare url keeps trailing period outside", renderInline("see https://a.test/x.", passLink), 'see <a href="https://a.test/x" rel="noopener noreferrer">https://a.test/x</a>.');
eq("bare url in parentheses", renderInline("(https://a.test/x)", passLink), '(<a href="https://a.test/x" rel="noopener noreferrer">https://a.test/x</a>)');
eq("backslash escape", renderInline("\\*not italic\\*", passLink), "*not italic*");
eq("html in text is escaped", renderInline("<script>alert(1)</script>", passLink), "&lt;script&gt;alert(1)&lt;/script&gt;");
eq("non-ASCII survives", renderInline("Johannes Sjölund", passLink), "Johannes Sjölund");

/* markdown: blocks --------------------------------------------------------- */
import { deprecationReason, renderBlocks, sectionMarkdown, splitEntryBody } from "./markdown.mjs";
const rb = (md) => renderBlocks(md, { file: "t.md", resolveLink: passLink });
eq("paragraph joins lines", rb("a\nb"), "<p>a b</p>");
eq("h1 is dropped", rb("# Title\n\nText"), "<p>Text</p>");
eq("h2 gets an id", rb("## Notes"), '<h2 id="notes">Notes</h2>');
eq("flat list", rb("- a\n- b"), "<ul><li>a</li><li>b</li></ul>");
eq("nested list", rb("- a\n  - b\n- c"), "<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul>");
eq("list item continuation", rb("- a\n  more"), "<ul><li>a more</li></ul>");
eq("list then paragraph", rb("- a\n\nText"), "<ul><li>a</li></ul>\n<p>Text</p>");
eq("italic at line start is not a list", rb("*Measured:* 5"), "<p><em>Measured:</em> 5</p>");
throws("table rejected", () => rb("| a | b |"), "t.md:1: a table row");
throws("fence rejected", () => rb("x\n```"), "t.md:2: a code fence");
throws("blockquote rejected", () => rb("> q"), "a blockquote");
throws("image rejected", () => rb("![i](x.png)"), "an image");
throws("raw html rejected", () => rb("<div>x</div>"), "raw HTML");
throws("h3 rejected", () => rb("### Sub"), "a heading below level 2");
throws("ordered list rejected", () => rb("1. one"), "an ordered list");
throws("firstLine offsets line numbers", () => renderBlocks("ok\n> q", { file: "t.md", resolveLink: passLink, firstLine: 10 }), "t.md:11:");
const body = "# T\n\nLead one.\n\nLead two.\n\n## Notes\n\n- n1\n- Deprecated: gone\n\n## Evidence\n\n- e1";
eq("split lead", splitEntryBody(body).lead, "# T\n\nLead one.\n\nLead two.\n");
eq("split rest starts at first h2", splitEntryBody(body).rest.split("\n")[0], "## Notes");
eq("split restFirstLine", splitEntryBody(body).restFirstLine, 7);
eq("sectionMarkdown Notes", sectionMarkdown(body, "Notes"), "- n1\n- Deprecated: gone");
eq("sectionMarkdown missing", sectionMarkdown(body, "Nope"), null);
eq("deprecationReason starts a sentence", deprecationReason(body), "Gone");

/* links -------------------------------------------------------------------- */
import { makeLinkResolver, caseMismatch } from "./links.mjs";
const idByPath = new Map([["catalog/2d/kenney-ui-pack.md", "kenney-ui-pack"], ["catalog/audio/kenney-ui-audio.md", "kenney-ui-audio"]]);
const files = new Map([["docs/provenance.md", "file"], ["catalog/2d/README.md", "file"], ["catalog/video", "dir"]]);
const resolve = makeLinkResolver({ entryPath: "catalog/2d/kenney-ui-pack.md", idByPath, repo: "https://github.com/o/r", kindOf: (p) => files.get(p) || null });
eq("links: case mismatch names the component", caseMismatch("docs/Licenses.md", "docs/licenses.md"), "Licenses.md vs licenses.md");
eq("links: directory case counts", caseMismatch("Docs/a.md", "docs/a.md"), "Docs vs docs");
eq("links: same path is not a mismatch", caseMismatch("docs/licenses.md", "docs\\licenses.md"), null);
eq("links: a different file is not a case mismatch", caseMismatch("docs/a.md", "docs/b.md"), null);
eq("links: a drive letter ends the comparison", caseMismatch("e:/r/docs/a.md", "E:/r/docs/a.md"), null);
eq("sibling entry", resolve("kenney-ui-pack.md").href, "../kenney-ui-pack/");
eq("entry in another category", resolve("../audio/kenney-ui-audio.md").href, "../kenney-ui-audio/");
eq("entry link is internal", resolve("../audio/kenney-ui-audio.md").external, false);
eq("docs go to GitHub blob", resolve("../../docs/provenance.md").href, "https://github.com/o/r/blob/main/docs/provenance.md");
eq("category README goes to GitHub", resolve("README.md").href, "https://github.com/o/r/blob/main/catalog/2d/README.md");
eq("directory goes to GitHub tree", resolve("../video/").href, "https://github.com/o/r/tree/main/catalog/video");
eq("hash is kept", resolve("../../docs/provenance.md#fonts").href, "https://github.com/o/r/blob/main/docs/provenance.md#fonts");
eq("external untouched", resolve("https://a.test/x").href, "https://a.test/x");
eq("external flagged", resolve("https://a.test/x").external, true);
throws("missing target fails", () => resolve("nope.md"), 'link target "nope.md" does not exist');
throws("escaping the repo fails", () => resolve("../../../outside.md"), "does not exist");
// #83: one scheme rule everywhere, and the unsupported scheme is named.
throws("ftp link names its scheme", () => resolve("ftp://a.test/x"), 'unsupported scheme "ftp:"');
throws("data link names its scheme", () => resolve("data:text/plain,hi"), 'unsupported scheme "data:"');
throws("javascript link names its scheme", () => resolve("javascript:alert(1)"), 'unsupported scheme "javascript:"');
eq("mailto is external", resolve("mailto:a@b.test").external, true);

/* entry page --------------------------------------------------------------- */
import { entryPageHtml, jsonLd, scriptJson } from "./entry-page.mjs";
const site = { siteUrl: "https://x.test/s/", title: "Free Game Dev Assets", tagline: "T", repo: "https://github.com/o/r" };
const base = { id: "e1", name: 'A "quoted" <Name>', url: "https://src.test/", category: "2d", license: "CC-BY-4.0", license_spdx: "CC-BY-4.0", commercial: true, attribution_required: true, attribution_string: 'Art by "X" </script>', formats: ["PNG"], verified: "2026-09-01", status: "active", path: "catalog/2d/e1.md", summary: "Sum </script> <b>" };
const page = (over = {}) => entryPageHtml({ entry: { ...base, ...over }, leadHtml: "<p>Lead</p>", restHtml: '<h2 id="notes">Notes</h2>', deprecatedReasonHtml: null, prev: null, next: { id: "e2", name: "Next one" }, site, categoryLabel: "2D", stamp: "2026-09-24", total: 319, hasCard: true, now: Date.parse("2026-09-24T00:00:00Z") });
const p = page();
has("title is escaped", p, "<title>A &quot;quoted&quot; &lt;Name&gt; · CC-BY-4.0</title>");
has("og:title keeps the license and site name", p, '<meta property="og:title" content="A &quot;quoted&quot; &lt;Name&gt; (CC-BY-4.0) | Free Game Dev Assets" />');
has("description leads with license, stance and credit", p, '<meta name="description" content="CC-BY-4.0, commercial use OK, credit required. Sum &lt;/script&gt; &lt;b&gt;" />');
has("canonical", p, '<link rel="canonical" href="https://x.test/s/entry/e1/" />');
eq("one h1", (p.match(/<h1[\s>]/g) || []).length, 1);
has("credit line escaped", p, "Art by &quot;X&quot; &lt;/script&gt;");
has("entry script with a credit line", p, '<script type="module" src="../../entry.js"></script>');
has("entry script without one, for the back link", page({ attribution_string: undefined }), '<script type="module" src="../../entry.js"></script>');
lacks("no copy button without a credit line", page({ attribution_string: undefined }), "copy-attribution");
has("breadcrumb catalog link can return to the results", p, '<a href="../../#catalog" data-back-to-results>Catalog</a>');
has("note when credit is required but not canned", page({ attribution_string: undefined }), "no canned credit line");
has("breadcrumb category link", p, "../../category/2d/");
has("next link", p, 'href="../e2/" rel="next"');
has("report link prefills the entry", p, "template=correction.yml");
lacks("active is indexable", p, 'content="noindex"');
has("deprecated is noindex", page({ status: "deprecated" }), '<meta name="robots" content="noindex" />');
has("deprecated banner", page({ status: "deprecated" }), 'class="deprecated-banner"');
const ldBlock = p.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1];
lacks("json-ld cannot close its script", ldBlock, "</script");
eq("json-ld parses with a license URL", JSON.parse(ldBlock).mainEntity.license, "https://spdx.org/licenses/CC-BY-4.0.html");
eq("json-ld omits license without spdx", jsonLd({ ...base, license: "custom", license_spdx: undefined }, site).mainEntity.license, undefined);
eq("scriptJson escapes <", scriptJson({ a: "</script>" }), '{"a":"\\u003c/script>"}');

/* page checks -------------------------------------------------------------- */
import { checkPage } from "./page-checks.mjs";
const { CSP_META } = await import("./shared.mjs");
const okPage = `<html><head>${CSP_META}<title>T</title><link rel="canonical" href="https://x/" /></head><body><h1>A</h1><p><code>**x**</code></p><a href="../e2/">n</a><a href="https://a.test">x</a><script>var a = "**";</script></body></html>`;
const kinds = new Map([["entry/e2", "dir"], ["", "dir"]]);
const opts = { file: "entry/e1/index.html", kindOf: (p) => kinds.get(p) || null };
eq("clean page passes", checkPage(okPage, opts).length, 0);
await section("page checks: ARIA attributes", async () => {
  const { checkAria } = await import("./page-checks.mjs");
  eq("aria: real attributes and ids pass", checkAria('<h2 id="t">T</h2><nav aria-labelledby="t" aria-hidden="true"></nav>', "p").length, 0);
  has("aria: a misspelled attribute fails", checkAria('<h2 id="t">T</h2><nav aria-labeledby="t"></nav>', "p").join(), "aria-labeledby is not an ARIA attribute");
  has("aria: a label naming no id fails", checkAria('<nav aria-labelledby="gone"></nav>', "p").join(), 'aria-labelledby="gone" names no id');
  has("aria: checkPage runs it", checkPage(okPage.replace("<h1", '<nav aria-labeledby="x"></nav><h1'), opts).join(), "aria-labeledby is not an ARIA attribute");
  // theme.js sets its attributes by name, where no page check can read them.
  for (const f of ["theme.js", "app.js", "shortlist.js", "views.js"]) {
    lacks(`aria: ${f} spells aria-labelledby`, (await import("node:fs")).readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8"), "aria-labeledby");
  }
});
await section("block at line 201", async () => {
  const withLinks = (links) => okPage.replace("<h1>A</h1>", `<h1 id="top">A</h1>${links}`);
  const fopts = { ...opts, idsOf: (p) => (p === "entry/e2/index.html" ? new Set(["preview-images"]) : null) };
  eq("fragment: a same-page id passes", checkPage(withLinks('<a href="#top">t</a><a href="#">x</a>'), fopts).length, 0);
  has("fragment: a missing same-page id fails", checkPage(withLinks('<a href="#nowhere">t</a>'), fopts).join(), "link #nowhere names no id on this page");
  eq("fragment: a cross-page id passes", checkPage(withLinks('<a href="../e2/#preview-images">p</a>'), fopts).length, 0);
  has("fragment: a missing cross-page id fails", checkPage(withLinks('<a href="../e2/#no-such-anchor">p</a>'), fopts).join(), "names no id on entry/e2/index.html");
  eq("fragment: an encoded id is decoded", checkPage(withLinks('<a href="#t%6Fp">t</a>'), fopts).length, 0);
  eq("fragment: unknown target ids are not guessed", checkPage(withLinks('<a href="../../#search">s</a>'), fopts).length, 0);
});
has("leaked bold", checkPage(okPage.replace("<h1>A</h1>", "<h1>A</h1>**b**"), opts).join(), "double asterisk");
has("leaked link", checkPage(okPage.replace("<h1>A</h1>", "<h1>A</h1>[a](b)"), opts).join(), "markdown link");
has("leaked backtick", checkPage(okPage.replace("<h1>A</h1>", "<h1>A</h1>`x`"), opts).join(), "backtick");
has("two h1", checkPage(okPage.replace("<h1>A</h1>", "<h1>A</h1><h1>B</h1>"), opts).join(), "expected one h1, found 2");
has("no canonical", checkPage(okPage.replace(/<link rel="canonical"[^>]*>/, ""), opts).join(), "missing canonical");
has("no content security policy", checkPage(okPage.replace(CSP_META, ""), opts).join(), "missing the Content-Security-Policy meta tag");
has("empty title", checkPage(okPage.replace("<title>T</title>", "<title></title>"), opts).join(), "missing or empty title");
has("dangling link", checkPage(okPage.replace("../e2/", "../e3/"), opts).join(), "../e3/ does not resolve");
has("link leaving the site", checkPage(okPage.replace("../e2/", "../../../x/"), opts).join(), "leaves the site");
eq("query and hash are ignored", checkPage(okPage.replace("../e2/", "../../?cat=2d#catalog"), opts).length, 0);
has("page check rejects a data: href", checkPage(okPage.replace("../e2/", "data:text/html,x"), opts).join(), 'unsupported scheme "data:"');
has("page check rejects a long title", checkPage(okPage.replace("<title>T</title>", `<title>${"t".repeat(61)}</title>`), opts).join(), "title is 61 characters, over 60");
has("page check rejects a long description", checkPage(okPage.replace("<head>", `<head><meta name="description" content="${"d".repeat(161)}" />`), opts).join(), "description is 161 characters, over 160");
eq("page check measures unescaped text", checkPage(okPage.replace("<title>T</title>", `<title>${"&amp;".repeat(20)}</title>`), opts).length, 0);
has("page check rejects a javascript: href", checkPage(okPage.replace("../e2/", "javascript:void(0)"), opts).join(), 'unsupported scheme "javascript:"');
eq("page check accepts mailto", checkPage(okPage.replace("../e2/", "mailto:a@b.test"), opts).length, 0);

/* llms ------------------------------------------------------------------- */
import { llmsFullTxt, llmsTxt } from "./llms.mjs";
const cats = { "2d": { label: "2D" }, audio: { label: "Audio" } };
const llmsEntries = [
  { ...base, id: "a1", name: "Alpha", category: "2d", status: "active", attribution_required: false, commercial: true, license: "CC0" },
  { ...base, id: "d1", name: "Gone", category: "2d", status: "deprecated" },
];
const lt = llmsTxt({ entries: llmsEntries, site, categories: cats });
has("llms: data section names the per-entry JSON", lt, "/entry/<id>/index.json");
has("llms header", lt, "# Free Game Dev Assets\n\n> T");
has("llms entry line", lt, "- [Alpha](https://x.test/s/entry/a1/): CC0; commercial OK; no credit required; active");
lacks("llms skips deprecated", lt, "Gone");
lacks("llms skips empty categories", lt, "## Audio");
const lf = llmsFullTxt({ entries: llmsEntries, site, categories: cats, bodies: new Map([["a1", "# A\n\nLead\n\n## Notes\n\n- catch one\n\n## Evidence\n\n- e"]]) });
has("full carries notes", lf, "- catch one");
lacks("full leaves evidence out", lf, "## Evidence");
has("full carries the source", lf, "Source: https://src.test/");

/* final review fixes ------------------------------------------------------- */
import { unquoteScalar } from "./shared.mjs";
eq("escaped double quote", renderInline('a \\"q\\" b', passLink), "a &quot;q&quot; b");
eq("escaped comma", renderInline("x\\,y", passLink), "x,y");
eq("yaml double-quoted escapes", unquoteScalar('"Music \\"{t}\\" by a\\\\b"'), 'Music "{t}" by a\\b');
eq("yaml single-quoted escape", unquoteScalar("'it''s'"), "it's");
eq("yaml unquoted passes through", unquoteScalar("plain"), "plain");
const longLead = `Lead ${"word ".repeat(60)}with [k](k.md) at the end.`;
const lfLinks = llmsFullTxt({
  entries: [{ ...llmsEntries[0], summary: "Short…" }],
  site,
  categories: cats,
  bodies: new Map([["a1", `# A\n\n${longLead}\n\n## Notes\n\n- see [o](../audio/o.md) and [d](../../docs/p.md)\n- read [\`docs/p.md\`](../../docs/p.md); \`[x](y)\` stays literal`]]),
  resolverFor: () => (href) =>
    href.endsWith("o.md") ? { href: "../o/", external: false } : href.endsWith("k.md") ? { href: "../k/", external: false } : { href: "https://github.com/o/r/blob/main/docs/p.md", external: true },
});
has("full uses the whole lead", lfLinks, "word with [k](https://x.test/s/entry/k/) at the end.");
lacks("full does not use the cut summary", lfLinks, "Short…");
has("full notes link to entry pages", lfLinks, "[o](https://x.test/s/entry/o/)");
has("full notes link to GitHub", lfLinks, "[d](https://github.com/o/r/blob/main/docs/p.md)");
lacks("full has no relative links", lfLinks, "](../");
has("full rewrites a link whose label is code", lfLinks, "[`docs/p.md`](https://github.com/o/r/blob/main/docs/p.md)");
has("full leaves links inside code alone", lfLinks, "`[x](y)` stays literal");

/* stacks: parse ------------------------------------------------------------ */
import { licenseTerms, namedLicense, parseStack, pickPath, STACK_SECTIONS } from "./stacks.mjs";
const stackMd = [
  "---",
  "id: s1",
  "title: Make a thing",
  'task: "A game: to sell."',
  "walked: 2026-09-20",
  "---",
  "",
  "# Make a thing",
  "",
  "Lead line one.",
  "Lead line two.",
  "",
  "## Art",
  "",
  "- **Tiles:** [Kenney Pixel Platformer](../catalog/2d/kenney-pixel-platformer.md). 200 tiles on an 18x18 grid, see [UI](../catalog/2d/kenney-ui-pack.md).",
  "- **Player:** [Hero](../catalog/2d/luizmelo-martial-hero.md). Idle, run and jump.",
  "",
  "## Audio",
  "",
  "- **Music, no credit:** [Chips](../catalog/audio/subspaceaudio-5-chiptunes.md). Five loops.",
  "",
  "## Gaps",
  "",
  "- No parallax layers yet.",
].join("\n");
const st = parseStack(stackMd, { file: "stacks/s1.md", terms: ["MIT", "CC0"] });
eq("stack id", st.meta.id, "s1");
eq("stack task unquoted", st.meta.task, "A game: to sell.");
eq("stack lead skips the h1", st.lead, "Lead line one.\nLead line two.");
eq("stack lead line", st.leadLine, 10);
eq("stack sections exclude Gaps", st.sections.map((s) => s.name).join(","), "Art,Audio");
eq("stack pick need", st.sections[0].picks[0].need, "Tiles");
eq("stack pick href", st.sections[0].picks[0].href, "../catalog/2d/kenney-pixel-platformer.md");
eq("stack pick why keeps later links", st.sections[0].picks[0].why, "200 tiles on an 18x18 grid, see [UI](../catalog/2d/kenney-ui-pack.md).");
eq("stack pick line", st.sections[0].picks[1].line, 16);
eq("stack gaps", st.gaps[0].text, "No parallax layers yet.");
eq("stack gap line", st.gaps[0].line, 24);
eq("CRLF parses the same", JSON.stringify(parseStack(stackMd.replace(/\n/g, "\r\n"), { file: "stacks/s1.md", terms: ["MIT", "CC0"] })), JSON.stringify(st));
const badStack = (edit) => () => parseStack(edit(stackMd), { file: "stacks/s1.md", terms: ["MIT", "CC0"] });
throws("unknown section", badStack((m) => m.replace("## Audio", "## Levels")), 'stacks/s1.md:18: section "Levels" is not one of');
throws("sections out of order", badStack((m) => m.replace("## Art", "## Tools")), 'stacks/s1.md:18: section "Audio" is out of order');
throws("pick without a link", badStack((m) => m.replace("[Hero](../catalog/2d/luizmelo-martial-hero.md)", "Hero")), "stacks/s1.md:16: a pick line is");
throws("pick without the bold need", badStack((m) => m.replace("- **Player:** ", "- Player: ")), "stacks/s1.md:16: a pick line is");
throws("pick without a why", badStack((m) => m.replace("). Idle, run and jump.", ").")), "stacks/s1.md:16: a pick line is");
throws("license in a why sentence", badStack((m) => m.replace("Five loops.", "Five CC0 loops.")), 'stacks/s1.md:20: the why sentence names a license ("CC0")');
throws("license phrase in a why sentence", badStack((m) => m.replace("Five loops.", "Five public domain loops.")), '("public domain")');
throws("missing walked", badStack((m) => m.replace("walked: 2026-09-20\n", "")), "frontmatter is missing walked");
throws("bad walked date", badStack((m) => m.replace("2026-09-20", "20 Sept")), "walked is not YYYY-MM-DD");
for (const date of ["2025-13-01", "2026-02-30", "2025-02-29", "1900-02-29", "2026-04-31"]) {
  throws(`impossible walked date ${date}`, badStack((m) => m.replace("2026-09-20", date)), "walked is not YYYY-MM-DD");
}
eq("leap-day walked date", parseStack(stackMd.replace("2026-09-20", "2000-02-29"), { file: "stacks/s1.md" }).meta.walked, "2000-02-29");
throws("empty pick section", badStack((m) => m.replace("- **Music, no credit:** [Chips](../catalog/audio/subspaceaudio-5-chiptunes.md). Five loops.", "")), 'section "Audio" has no picks');
throws("gaps line not a bullet", badStack((m) => m.replace("- No parallax layers yet.", "No parallax layers yet.")), "stacks/s1.md:24: a Gaps line is a bullet");
eq("license terms skip plain words", licenseTerms({ licenses: { custom: {}, MIT: { spdx: "MIT" }, CC0: { spdx: "CC0-1.0" } } }, ["OFL-1.1"]).sort().join(","), "CC0,CC0-1.0,MIT,OFL-1.1");
eq("whole words only", namedLicense("A MITRE-style layout.", ["MIT"]), null);
eq("finds a hyphenated id", namedLicense("Ships under OFL-1.1 terms.", ["OFL-1.1"]), "OFL-1.1");
eq("license in the label is not checked", parseStack(stackMd.replace("[Chips]", "[CC0 Chips]"), { file: "stacks/s1.md", terms: ["CC0"] }).sections[1].picks[0].label, "CC0 Chips");
eq("pickPath resolves from stacks/", pickPath("stacks/s1.md", "../catalog/2d/x.md"), "catalog/2d/x.md");
eq("section order constant", STACK_SECTIONS.join(","), "Art,Audio,Fonts,Tools,Gaps");
throws("license in the lead", badStack((m) => m.replace("Lead line two.", "All picks are CC0.")), 'stacks/s1.md:11: the lead names a license ("CC0")');
throws("license in a gap", badStack((m) => m.replace("- No parallax layers yet.", "- No CC0 parallax layers yet.")), 'stacks/s1.md:24: the gap names a license ("CC0")');
throws("license in the task", badStack((m) => m.replace('task: "A game: to sell."', "task: A public domain game.")), 'stacks/s1.md:4: the task names a license ("public domain")');
throws("license in the title", badStack((m) => m.replace("title: Make a thing", "title: Make a MIT thing")), 'stacks/s1.md:3: the title names a license ("MIT")');

/* stacks: owes and page ---------------------------------------------------- */
import { copyAllText, owes } from "./stacks.mjs";
import { stackJsonLd, stackPageHtml } from "./stack-page.mjs";
import { stackPageUrl } from "./shared.mjs";
const resolveDeep = makeLinkResolver({ entryPath: "stacks/s1.md", idByPath, repo: "https://github.com/o/r", kindOf: (p) => files.get(p) || null, entryBase: "../../entry/" });
eq("stack links reach entry pages two levels up", resolveDeep("../catalog/2d/kenney-ui-pack.md").href, "../../entry/kenney-ui-pack/");
eq("default entry base unchanged", resolve("kenney-ui-pack.md").href, "../kenney-ui-pack/");
eq("stackPageUrl", stackPageUrl({ siteUrl: "https://x.test/s/" }, "s1"), "https://x.test/s/stack/s1/");
const eA = { ...base, id: "a", name: "Alpha", attribution_required: true, attribution_string: 'Art by "A" <x>', status: "active", commercial: true };
const eB = { ...base, id: "b", name: "Beta", attribution_required: true, attribution_string: "Music by B", status: "active", commercial: true };
const eC = { ...base, id: "c", name: "Gamma", attribution_required: false, attribution_string: undefined, commercial: "varies", status: "needs-review" };
const eD = { ...base, id: "d", name: "Delta", attribution_required: "unknown", attribution_string: undefined, status: "active" };
const eE = { ...base, id: "e", name: "Eps", attribution_required: true, attribution_string: undefined, status: "active" };
const pickedFix = [{ need: "Tiles", entry: eA }, { need: "Music", entry: eB }, { need: "Sprites", entry: eA }, { need: "Sounds", entry: eC }, { need: "Font", entry: eD }, { need: "Icons", entry: eE }];
const ow = owes(pickedFix);
eq("credits once per entry", ow.credits.map((c) => c.entry.id).join(","), "a,b,e");
eq("an entry picked twice keeps both needs", ow.credits[0].needs.join(","), "Tiles,Sprites");
eq("a required credit with no canned line", ow.credits[2].line, null);
eq("no credit bucket", ow.noCredit.map((i) => i.entry.id).join(","), "c");
eq("per-file bucket", ow.perFile.map((i) => i.entry.id).join(","), "c");
eq("open questions bucket", ow.openQuestions.map((i) => i.entry.id).join(","), "c");
eq("unclear bucket", ow.unclear.map((i) => i.entry.id).join(","), "d");
eq("copy all joins canned lines in pick order", copyAllText(ow), 'Art by "A" <x>\nMusic by B');
await section("block at line 360", async () => {
  const { creditFields, fillInNote, creditLineHtml, FILL_IN_HEADER, creditsFile: cf } = await import("./owes.mjs");
  const tpl = { id: "t", name: "Tunes", license: "CC-BY-4.0", attribution_required: true, attribution_string: 'Music: "{title}" by {artist} ({title})' };
  const plain = { id: "p", name: "Plain", license: "CC-BY-4.0", attribution_required: true, attribution_string: "Art by P" };
  eq("credit fields: distinct, in order", creditFields(tpl.attribution_string).join(" "), "{title} {artist}");
  eq("credit fields: none in a plain line", creditFields("Art by P").length, 0);
  eq("credit fill note names every field", fillInNote(tpl.attribution_string), "Fill in {title} and {artist} before you ship.");
  eq("credit fill note is empty for a plain line", fillInNote("Art by P"), "");
  eq("credit html marks fields and escapes the rest", creditLineHtml('"{a}" <b>', (t) => t.replace(/</g, "&lt;").replace(/"/g, "&quot;")), '&quot;<mark class="credit-field">{a}</mark>&quot; &lt;b>');
  const owT = owes([{ need: "Music", entry: tpl }, { need: "Art", entry: plain }]);
  eq("copy all starts with the fill-in line when a line is a template", copyAllText(owT).split("\n")[0], FILL_IN_HEADER);
  eq("copy all has no fill-in line without templates", copyAllText(owes([{ need: "Art", entry: plain }])), "Art by P");
  const file = cf(owT, { format: "md" });
  eq("credits file names the templated entries", file.includes(`${FILL_IN_HEADER} The lines for Tunes are templates`), true);
  eq("credits file has no fill-in note without templates", cf(owes([{ need: "Art", entry: plain }])).includes(FILL_IN_HEADER), false);
});

/* entry page: maintenance and shortlist toggle ----------------------------- */
has("maintenance row on an archived entry", page({ maintenance: "archived" }), "<dt>Maintenance</dt><dd>archived: The source repository is archived");
lacks("no maintenance row by default", page(), "<dt>Maintenance</dt>");
has("engine lock row on a UE-only entry", page({ engine_lock: "unreal" }), "<dt>Engine lock</dt><dd>Licensed for use only in products built with Unreal Engine");
has("Unreal version row", page({ ue_versions: "5.4-5.8" }), "<dt>Unreal Engine</dt><dd>5.4-5.8, as stated by the source");
lacks("no engine rows by default", page(), "<dt>Engine lock</dt>");
has("entry page has a shortlist toggle", page(), 'data-shortlist="e1"');
has("entry page loads the shortlist module", page(), '<script type="module" src="../../shortlist.js"></script>');

/* entry page: every license statement (#225) ------------------------------- */
await section("entry page: every license statement (#225)", async () => {
  const nc = page({ commercial: false });
  has("non-commercial active entry: banner", nc, "<strong>Not for commercial use.</strong>");
  has("non-commercial active entry: facts row", nc, "<dt>Commercial use</dt><dd>non-commercial</dd>");
  has("non-commercial active entry: verdict", nc, "<span>non-commercial</span>");
  const ncDep = page({ commercial: false, status: "deprecated" });
  has("non-commercial deprecated entry: deprecated banner", ncDep, "<strong>Deprecated.</strong>");
  lacks("non-commercial deprecated entry: no non-commercial banner", ncDep, "Not for commercial use.");
  lacks("commercial entry: no non-commercial banner", page(), "Not for commercial use.");

  const notReq = page({ attribution_required: false, attribution_string: undefined });
  has("credit not required: facts row", notReq, "<dt>Credit</dt><dd>Not required</dd>");
  has("credit not required: verdict", notReq, "<span>Credit: Not required</span>");
  lacks("credit not required: no copy button", notReq, 'id="copy-attribution"');
  const unclear = page({ attribution_required: undefined, attribution_string: undefined });
  has("credit unclear: facts row", unclear, "<dt>Credit</dt><dd>Unclear: read the Notes</dd>");
  lacks("credit unclear: no copy button", unclear, 'id="copy-attribution"');
  const noLine = page({ attribution_required: true, attribution_string: undefined });
  has("credit required, no line: note", noLine, "Attribution is required and no canned credit line is recorded.");
  has("credit required, no line: facts row", noLine, "<dt>Credit</dt><dd>Required</dd>");
  lacks("credit required, no line: no copy button", noLine, 'id="copy-attribution"');
  const plain = page();
  has("credit line: copy button", plain, 'id="copy-attribution"');
  lacks("plain credit line: no fill-in note", plain, "credit-fill");
  lacks("plain credit line: no data-fill", plain, "data-fill=");
  const tpl = page({ attribution_string: 'Music: "{title}" by Ann' });
  has("template credit line: fill-in note", tpl, '<p class="attribution-note credit-fill">Fill in {title} before you ship. The line is a template.</p>');
  has("template credit line: data-fill on the button", tpl, 'data-fill="Fill in {title} before you ship."');
  has("template credit line: field marked", tpl, '<mark class="credit-field">{title}</mark>');

  const shipping = '<a class="facts-guide" href="../../guide/shipping/">shipping to stores</a>';
  has("cc-by family: shipping link", page({ licenseFamily: "cc-by" }), shipping);
  has("copyleft family: shipping link", page({ licenseFamily: "copyleft" }), shipping);
  lacks("cc0 family: no shipping link", page({ licenseFamily: "cc0" }), shipping);

  has("spdx differs from license: both shown", page({ license: "CC BY 4.0", license_spdx: "CC-BY-4.0" }), "<dt>License</dt><dd>CC BY 4.0 (CC-BY-4.0) ");
  has("spdx equals license: shown once", page(), "<dt>License</dt><dd>CC-BY-4.0 <a");
  has("no spdx: license alone", page({ license: "custom", license_spdx: undefined }), "<dt>License</dt><dd>custom <a");

  const pg = (prev, next) => entryPageHtml({ entry: base, leadHtml: "", restHtml: "", deprecatedReasonHtml: null, prev, next, site, categoryLabel: "2D", stamp: "2026-09-24", total: 1, hasCard: false, now: Date.parse("2026-09-24T00:00:00Z") });
  const onlyPrev = pg({ id: "e0", name: "Before" }, null);
  has("pager, prev only: prev link", onlyPrev, '<a class="btn-ghost" href="../e0/" rel="prev">');
  lacks("pager, prev only: no next link", onlyPrev, 'rel="next"');
  const onlyNext = pg(null, { id: "e2", name: "After" });
  has("pager, next only: next link", onlyNext, '<a class="btn-ghost" href="../e2/" rel="next">');
  lacks("pager, next only: no prev link", onlyNext, 'rel="prev"');
  lacks("pager, neither: no pager", pg(null, null), 'class="page-pager"');
});
/* shortlist: CREDITS file -------------------------------------------------- */
import { creditsFile } from "./owes.mjs";
const eF = { ...base, id: "f", name: "Font F", license: "SIL OFL", attributionClass: "notice", attribution_required: false, status: "active", commercial: true };
const owShort = owes([eA, eB, eC, eD, eE, eF].map((entry) => ({ need: "shortlist", entry })));
eq("notices bucket holds carry-the-license entries", owShort.notices.map((i) => i.entry.id).join(","), "f");
const md = creditsFile(owShort, { format: "md", pageUrl: (e) => `https://x.test/entry/${e.id}/`, date: "2026-09-26" });
has("md credits carry the canned line", md, '- Art by "A" <x>');
has("md credits flag a missing canned line", md, "- [Eps](https://x.test/entry/e/): no canned credit line");
has("md lists notices to keep", md, "## Notices to keep with the files");
has("md lists per-file review", md, "## Check each file");
has("md lists open questions", md, "## Open questions");
has("md lists unclear credit", md, "## Unclear credit");
has("md is dated", md, "on 2026-09-26");
const txt = creditsFile(owShort, { format: "txt", pageUrl: (e) => `https://x.test/entry/${e.id}/` });
lacks("txt has no markdown links", txt, "](");
has("txt gives the page url plainly", txt, "Gamma (CC-BY-4.0) <https://x.test/entry/c/>");
eq("an empty shortlist still makes a file", creditsFile(owes([])).startsWith("# Credits"), true);
const stackMeta = { id: "s1", title: 'Make a "thing" </script>', task: "A task <b>.", walked: "2026-09-20" };
const sp = (over = {}) =>
  stackPageHtml({
    stack: { meta: stackMeta },
    sections: [{ name: "Art", rows: [{ need: "Tiles", entry: eA, whyHtml: "Why <em>a</em>." }, { need: "Sounds", entry: eC, whyHtml: "Why c." }] }],
    gapsHtml: ["No parallax."],
    leadHtml: "<p>Lead</p>",
    owed: ow,
    site,
    stamp: "2026-09-24",
    total: 319,
    hasCard: true,
    now: Date.parse("2026-09-24T00:00:00Z"),
    ...over,
  });
const spage = sp();
has("stack title escaped", spage, "<title>Make a &quot;thing&quot; &lt;/script&gt;</title>");
has("stack canonical", spage, '<link rel="canonical" href="https://x.test/s/stack/s1/" />');
eq("stack one h1", (spage.match(/<h1[\s>]/g) || []).length, 1);
has("stack pick links its entry page", spage, 'href="../../entry/a/"');
has("stack: add-all carries every pick once (#272)", sp({ sections: [{ name: "Art", rows: [{ need: "Tiles", entry: eA, whyHtml: "" }, { need: "More", entry: eA, whyHtml: "" }, { need: "Sounds", entry: eC, whyHtml: "" }] }] }), `data-shortlist-all="${eA.id},${eC.id}"`);
has("stack: add-all names the count", spage, "Add all 2 picks to my shortlist");
has("stack: loads stack.js for the button", sp({ owed: owes([]) }), 'src="../../stack.js"');
has("stack credit line escaped", spage, "Art by &quot;A&quot; &lt;x&gt;");
has("copy all carries every canned line", spage, 'data-copy="Art by &quot;A&quot; &lt;x&gt;\nMusic by B"');
has("no canned line note", spage, "No canned credit line: see the entry.");
has("per-file note", spage, "Some files qualify, some do not.");
has("needs-review flag on the pick", spage, 'class="pick-flag"');
has("gaps rendered", spage, "<li>No parallax.</li>");
has("walked line", spage, "Stack walked 2026-09-20. Each license is only as current as its entry's verified date.");
has("copy script with canned lines", spage, '<script src="../../stack.js" defer></script>');
lacks("no script without canned lines or picks", sp({ owed: owes([{ need: "Sounds", entry: eC }]), sections: [] }), "stack.js");
const sld = spage.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1];
lacks("stack json-ld cannot close its script", sld, "</script");
eq("stack json-ld lists the picks", JSON.parse(sld).itemListElement[0].url, "https://x.test/s/entry/a/");
await section("block at line 487", async () => {
  // #220: the stack panel and the CREDITS export carry the same sections.
  const both = sp({ owed: owShort });
  has("stack lists notices to keep", both, "<h3>Notices to keep with the files</h3>");
  lacks("a notice pick is not also 'no credit needed'", both.match(/<h3>No credit needed<\/h3><p>[^<]*(?:<a[^>]*>[^<]*<\/a>[^<]*)*<\/p>/)?.[0] || "", "Font F");
  const fileHeads = [...creditsFile(owShort, { format: "md" }).matchAll(/^## (.+)$/gm)].map((m) => m[1]).sort();
  const pageHeads = [...both.matchAll(/<div class="owes-group"><h3>([^<]+)<\/h3>/g)].map((m) => m[1]).sort();
  eq("stack panel and CREDITS export have the same sections", pageHeads.join("|"), fileHeads.join("|"));
});
eq("stack json-ld name survives", stackJsonLd(stackMeta, [{ rows: [] }], site).name, 'Make a "thing" </script>');

/* stacks: links in --------------------------------------------------------- */
const pageWithStacks = entryPageHtml({ entry: base, leadHtml: "<p>Lead</p>", restHtml: "", deprecatedReasonHtml: null, prev: null, next: null, site, categoryLabel: "2D", stamp: "2026-09-24", total: 319, hasCard: true, now: Date.parse("2026-09-24T00:00:00Z"), stacks: [{ id: "s1", title: "Make <X>" }] });
has("used in links the stack", pageWithStacks, 'Used in: <a href="../../stack/s1/">Make &lt;X&gt;</a>');
lacks("no used in without stacks", p, "Used in");
const llmsStacks = [{ meta: { id: "s1", title: "Make X", task: "A task.", walked: "2026-09-01" }, picked: [{ need: "Tiles", entry: llmsEntries[0] }] }];
const lts = llmsTxt({ entries: llmsEntries, site, categories: cats, stacks: llmsStacks });
has("llms lists stacks", lts, "## Starter stacks\n\n- [Make X](https://x.test/s/stack/s1/): A task.");
lacks("llms without stacks has no stacks section", lt, "Starter stacks");
const lfs = llmsFullTxt({ entries: llmsEntries, site, categories: cats, bodies: new Map(), stacks: llmsStacks });
has("full lists each pick", lfs, "- Tiles: Alpha (https://x.test/s/entry/a1/); CC0; commercial OK; no credit required; active");
has("full lists credits", lfs, "Credits to ship: none");

/* deferred minors, batch A ------------------------------------------------- */
eq("deprecation reason is capitalized", deprecationReason("- Deprecated: the service is offline"), "The service is offline");
eq("bare url in bold", renderInline("**https://a.test/x**", passLink), '<strong><a href="https://a.test/x" rel="noopener noreferrer">https://a.test/x</a></strong>');
eq("bare url keeps a balanced paren", renderInline("see https://a.test/wiki/Foo_(bar).", passLink), 'see <a href="https://a.test/wiki/Foo_(bar)" rel="noopener noreferrer">https://a.test/wiki/Foo_(bar)</a>.');
eq("angle-bracket autolink", renderInline("<https://a.test/x>", passLink), '<a href="https://a.test/x" rel="noopener noreferrer">https://a.test/x</a>');
eq("bare url stops at a code span", renderInline("https://a.test/x`y`", passLink), '<a href="https://a.test/x" rel="noopener noreferrer">https://a.test/x</a><code>y</code>');
eq("bare url stops at curly double quotes", renderInline("on “https://a.test/x”", passLink), 'on “<a href="https://a.test/x" rel="noopener noreferrer">https://a.test/x</a>”');
eq("bare url stops at curly single quotes", renderInline("see ‘https://a.test/y’", passLink), 'see ‘<a href="https://a.test/y" rel="noopener noreferrer">https://a.test/y</a>’');
throws("malformed escape is a link error", () => resolve("bad%E0.md"), 'link target "bad%E0.md" is malformed');
eq("query on a relative link is kept", resolve("../../docs/provenance.md?plain=1").href, "https://github.com/o/r/blob/main/docs/provenance.md?plain=1");

/* deferred minors, batch B ------------------------------------------------- */
import fsTest from "node:fs";
import osTest from "node:os";
import pathTest from "node:path";
import { listStackFiles } from "./stacks.mjs";
eq("short name OFL", namedLicense("An OFL font.", []), "OFL");
eq("short name GPL", namedLicense("a GPL editor", []), "GPL");
eq("short name CC BY", namedLicense("CC BY 4.0 music", []), "CC BY");
eq("lower-case cc0", namedLicense("a cc0 pack", []), "CC0");
eq("royalty free without the hyphen", namedLicense("royalty free loops", []), "royalty free");
eq("hyphenated public-domain", namedLicense("Public-domain art", []), "public-domain");
eq("short names match whole words only", namedLicense("Wolf sprites and a gplus icon.", []), null);
eq("link targets are not scanned", parseStack(stackMd.replace("Five loops.", "Five loops, see [x](../catalog/MIT/x.md)."), { file: "stacks/s1.md", terms: ["MIT", "CC0"] }).sections[1].picks[0].why.includes("MIT"), true);
eq("a byte-order mark is ignored", parseStack(`﻿${stackMd}`, { file: "stacks/s1.md", terms: [] }).meta.id, "s1");
eq("trailing spaces on the fences are ignored", parseStack(stackMd.replace("---\nid", "---  \nid").replace("\n---\n\n#", "\n---   \n\n#"), { file: "stacks/s1.md", terms: [] }).meta.id, "s1");
const tmpRoot = fsTest.mkdtempSync(pathTest.join(osTest.tmpdir(), "stacks-"));
fsTest.mkdirSync(pathTest.join(tmpRoot, "stacks", "drafts"), { recursive: true });
for (const [f, t] of [["stacks/b.md", "B"], ["stacks/a.md", "A"], ["stacks/README.md", "R"], ["stacks/drafts/c.md", "C"]]) fsTest.writeFileSync(pathTest.join(tmpRoot, f), t);
const listed = listStackFiles(tmpRoot);
eq("listStackFiles reads the top level, sorted, without README", listed.files.map((f) => f.rel).join(","), "stacks/a.md,stacks/b.md");
eq("listStackFiles reports nested files", listed.stray.join(","), "stacks/drafts/c.md");
eq("listStackFiles keeps the text", listed.files[0].text, "A");
eq("listStackFiles without a stacks folder", listStackFiles(pathTest.join(tmpRoot, "nope")).files.length, 0);
fsTest.rmSync(tmpRoot, { recursive: true, force: true });
const lfsCredit = llmsFullTxt({ entries: llmsEntries, site, categories: cats, bodies: new Map(), stacks: [{ meta: { id: "s2", title: "Make Y", task: "A task.", walked: "2026-09-01" }, picked: [{ need: "Art", entry: { ...base, id: "b1", name: "Beta" } }] }] });
has("full carries the credit line text", lfsCredit, 'Credits to ship:\n- Beta: Art by "X" </script>');

/* deferred minors, batch C ------------------------------------------------- */
has("copy all targets a block of just the credit lines", spage, 'data-target="credits-all"');
has("that block is hidden until the fallback needs it", spage, '<pre class="attribution-string copy-all-text" id="credits-all" hidden>Art by &quot;A&quot; &lt;x&gt;\nMusic by B</pre>');

/* freshness: stats and line ------------------------------------------------ */
import { freshnessLineHtml, freshnessStats } from "./freshness.mjs";
const fNow = Date.parse("2026-09-25T12:00:00Z");
const daysAgo = (n) => new Date(fNow - n * 86400000).toISOString().slice(0, 10);
const fe = (id, name, days, over = {}) => ({ ...base, id, name, status: "active", verified: days === null ? null : daysAgo(days), ...over });
const fEntries = [
  fe("a", "Alpha", 180), fe("b", "Beta", 181), fe("c", "Gamma", 365), fe("d", "Delta", 366),
  fe("e", "Eps", 30), fe("f", "Zeta", 31), fe("g", "Eta", null), fe("h", "Theta", 400, { status: "deprecated" }),
  fe("i", "Aardvark", 366), fe("j", "Iota", 0),
];
const fs1 = freshnessStats(fEntries, fNow);
eq("freshness skips deprecated", fs1.total, 9);
eq("fresh bucket includes day 180", fs1.fresh, 4);
eq("aging bucket is 181 to 365", fs1.aging, 2);
eq("stale bucket is over 365", fs1.stale, 2);
eq("missing verified is unknown", fs1.unknown, 1);
eq("oldest ties break by name", fs1.oldest.entry.id, "i");
eq("oldest age", fs1.oldest.days, 366);
eq("recent window includes day 30, excludes 31", fs1.recent.map((r) => r.entry.id).join(","), "j,e");
eq("rows oldest first, unknown last", fs1.rows.map((r) => r.entry.id).join(","), "i,d,c,b,a,f,e,j,g");
eq("buckets match the cards", fs1.rows.every((r) => r.bucket === verifiedAge(r.entry.verified, fNow).bucket), true);
const fl = freshnessLineHtml(fs1, "2026-09-25", "freshness/");
eq("freshness line is one sentence", fl, '<strong>4 of 9</strong> licenses re-read in the last 180 days. <a href="freshness/">Every check, oldest first</a>.');
const fEmpty = freshnessStats([], fNow);
eq("empty catalog has no oldest", fEmpty.oldest, null);
eq("empty catalog line still reads", freshnessLineHtml(fEmpty, "2026-09-25", "f/"), '<strong>0 of 0</strong> licenses re-read in the last 180 days. <a href="f/">Every check, oldest first</a>.');

/* freshness: page ---------------------------------------------------------- */
import { freshnessPageHtml } from "./freshness.mjs";
const fp = freshnessPageHtml({ stats: freshnessStats([...fEntries, fe("k", 'Q "<b>"', 5)], fNow), site, stamp: "2026-09-25", total: 319, hasCard: true });
has("freshness title", fp, "<title>License freshness | Free Game Dev Assets</title>");
has("freshness canonical", fp, '<link rel="canonical" href="https://x.test/s/freshness/" />');
eq("freshness one h1", (fp.match(/<h1[\s>]/g) || []).length, 1);
has("freshness links entries one level up", fp, 'href="../entry/i/"');
has("freshness names escaped", fp, "Q &quot;&lt;b&gt;&quot;");
has("freshness line links the table", fp, '<a href="#every-check">Every check, oldest first</a>');
has("freshness table cells carry labels", fp, '<td data-label="Checked">');
eq("freshness table rows oldest first", [...fp.matchAll(/<tr class="fresh-row" data-id="([^"]+)"/g)].map((m) => m[1]).slice(0, 3).join(","), "i,d,c");
has("an undated row says so", fp, "no check date");
has("recent section present", fp, 'id="recent"');
lacks("deprecated left out of the page", fp, "Theta");

/* freshness: links in ------------------------------------------------------ */
has("entry page footer links freshness", p, '<a href="../../freshness/">License freshness</a>');
has("stack page footer links freshness", spage, '<a href="../../freshness/">License freshness</a>');
has("llms points at freshness", lt, "License freshness, every entry by check date: https://x.test/s/freshness/");

/* head: every page type carries the same baseline (#104) ------------------- */
import { baseHeadHtml } from "./shared.mjs";
await section("block at line 599", async () => {
  const homeHead = baseHeadHtml({ site, title: site.title, description: site.tagline, url: site.siteUrl, hasCard: true });
  const baseline = [
    '<link rel="sitemap" type="application/xml" href="https://x.test/s/sitemap.xml" />',
    '<link rel="alternate" type="application/atom+xml" title="Free Game Dev Assets: new sources" href="https://x.test/s/feed.xml" />',
    '<link rel="alternate" type="application/atom+xml" title="Free Game Dev Assets: recently verified" href="https://x.test/s/reverified.xml" />',
    '<meta name="theme-color" content="#151619" />',
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    '<meta name="twitter:card" content="summary_large_image" />',
    '<meta property="og:site_name" content="Free Game Dev Assets" />',
  ];
  // The site card on every page but entry pages, which have their own (#117).
  const siteCard = ['<meta property="og:image" content="https://x.test/s/og-card.png" />', '<meta property="og:image:alt" content="Free Game Dev Assets: T" />'];
  for (const [name, html] of [["home head", homeHead], ["entry page", p], ["stack page", spage], ["freshness page", fp]]) {
    for (const tag of baseline) has(`${name} has ${tag.slice(0, 40)}`, html, tag);
    if (name !== "entry page") for (const tag of siteCard) has(`${name} has ${tag.slice(0, 40)}`, html, tag);
    eq(`${name} has one canonical`, (html.match(/<link rel="canonical"/g) || []).length, 1);
  }
  has("entry page has its own card", p, '/card.png" />');
  has("entry page og:type is article", p, '<meta property="og:type" content="article" />');
  has("freshness og:type is website", fp, '<meta property="og:type" content="website" />');
  has("no card falls back to a summary card", baseHeadHtml({ site, title: "t", description: "d", url: "https://x.test/s/", hasCard: false }), '<meta name="twitter:card" content="summary" />');
  lacks("no card has no image", baseHeadHtml({ site, title: "t", description: "d", url: "https://x.test/s/", hasCard: false }), "og:image");
});

/* seo title and description (#103) ----------------------------------------- */
import { clipText, seoDescription, seoTitle } from "./shared.mjs";
eq("clip keeps short text", clipText("Short.", 60), "Short.");
eq("clip cuts at a sentence end", clipText("First sentence here. Second sentence is long and goes on.", 40), "First sentence here.");
eq("clip cuts at a word with an ellipsis when no sentence fits", clipText("one two three four five six seven eight nine", 20), "one two three four…");
eq("clip never exceeds max", clipText("x".repeat(100), 30).length <= 30, true);
eq("seo title joins name and license", seoTitle("Kenney", "CC0"), "Kenney · CC0");
eq("seo title drops the license when too long", seoTitle("A".repeat(50), "CC-BY-SA-4.0"), "A".repeat(50));
eq("seo title clips a very long name", seoTitle("word ".repeat(20).trim(), "CC0").length <= 60, true);
eq("seo description states license, stance and credit", seoDescription({ license: "CC0", commercial: true, attribution_required: false, summary: "Lots of packs. More text." }), "CC0, commercial use OK, no credit needed. Lots of packs.");
eq("seo description with varies and unknown", seoDescription({ license: "varies", commercial: "varies", attribution_required: "unknown", summary: "" }), "Mixed licenses, per file, commercial use varies per file, credit varies per file.");
eq("seo description: custom reads as prose", seoDescription({ license: "custom", commercial: true, attribution_required: false, summary: "" }), "Custom license, commercial use OK, no credit needed.");
eq("seo description: varies never promises no credit", seoDescription({ license: "varies", commercial: "varies", attribution_required: false, summary: "" }).includes("no credit needed"), false);
eq("seo description fits the limit", seoDescription({ license: "CC-BY-4.0", commercial: true, attribution_required: true, summary: "word ".repeat(60) }).length <= 160, true);

/* sitemap lastmod (#108) --------------------------------------------------- */
import { sitemapXml } from "./exports.mjs";
await section("block at line 641", async () => {
  const { commitDatesFromLog, DATED_PATHS } = await import("./exports.mjs");
  const log = "\0" + "2026-10-20\n\ndocs/fonts.md\ncatalog/2d/a.md\n\0" + "2026-09-01\n\ndocs/fonts.md\ndocs/data.md\n";
  const dates = commitDatesFromLog(log);
  eq("git dates: newest commit wins", dates.get("docs/fonts.md"), "2026-10-20");
  eq("git dates: older-only file keeps its date", dates.get("docs/data.md"), "2026-09-01");
  const siteCfg = JSON.parse(nodeFs.readFileSync(new URL("../config.json", import.meta.url), "utf8"));
  const undated = (siteCfg.guides || []).filter((g) => !DATED_PATHS.some((d) => g.path.startsWith(`${d}/`)));
  eq("git dates: every guide lives under a dated path", undated.map((g) => g.path).join(", "), "");
  const sm = sitemapXml({ site, stamp: "2026-11-03", entries: [], guides: [{ id: "fonts", path: "docs/fonts.md" }], modified: dates });
  eq("sitemap: a guide's lastmod is its doc's last commit", sm.includes("<loc>https://x.test/s/guide/fonts/</loc><lastmod>2026-10-20</lastmod>"), true);
});
await section("block at line 653", async () => {
  const sm = sitemapXml({
    site,
    stamp: "2026-10-22",
    entries: [
      { id: "old", path: "catalog/2d/old.md", verified: "2026-07-01" },
      { id: "edited", path: "catalog/2d/edited.md", verified: "2026-07-01" },
      { id: "undated", path: "catalog/2d/undated.md", verified: null },
    ],
    stacks: [{ rel: "stacks/s1.md", meta: { id: "s1", walked: "2026-09-01" } }],
    modified: new Map([["catalog/2d/edited.md", "2026-10-15"], ["catalog/2d/old.md", "2026-06-01"], ["stacks/s1.md", "2026-10-02"]]),
  });
  has("sitemap home has the build date", sm, "<loc>https://x.test/s/</loc><lastmod>2026-10-22</lastmod>");
  has("sitemap freshness has the build date", sm, "<loc>https://x.test/s/freshness/</loc><lastmod>2026-10-22</lastmod>");
  has("sitemap entry keeps verified when it is later than the commit", sm, "<loc>https://x.test/s/entry/old/</loc><lastmod>2026-07-01</lastmod>");
  has("sitemap entry takes the later commit date", sm, "<loc>https://x.test/s/entry/edited/</loc><lastmod>2026-10-15</lastmod>");
  has("sitemap entry with no dates falls back to the build date", sm, "<loc>https://x.test/s/entry/undated/</loc><lastmod>2026-10-22</lastmod>");
  has("sitemap stack takes the later commit date", sm, "<loc>https://x.test/s/stack/s1/</loc><lastmod>2026-10-02</lastmod>");
  eq("every sitemap url has a lastmod", (sm.match(/<url>/g) || []).length, (sm.match(/<lastmod>/g) || []).length);
});

/* sponsor link, not an iframe (#101) --------------------------------------- */
import { sponsorButtonHtml } from "./shared.mjs";
lacks("sponsor button is not an iframe", sponsorButtonHtml(), "<iframe");
has("sponsor button links to GitHub Sponsors", sponsorButtonHtml(), 'href="https://github.com/sponsors/TMHSDigital"');
lacks("entry page loads nothing from github.com", p.replace(/href="https:\/\/github\.com[^"]*"/g, ""), "github.com/sponsors/TMHSDigital/button");
eq("entry page has no iframe", (p.match(/<iframe/g) || []).length, 0);

/* new this month (#90) ----------------------------------------------------- */
import { newEntriesLineHtml } from "./freshness.mjs";
await section("block at line 683", async () => {
  const ne = (id, added, status = "active") => ({ id, name: id.toUpperCase(), added, status });
  const pool = [ne("old", "2026-08-01"), ne("n1", "2026-10-20"), ne("n2", "2026-10-01"), ne("n3", "2026-09-25"), ne("dead", "2026-10-21", "deprecated"), ne("undated", null)];
  const line = newEntriesLineHtml(pool, "2026-10-22", { named: 2 });
  has("new line counts the last 30 days", line, "New in the last 30 days: 3.");
  has("new line names the newest first", line, '<a href="entry/n1/">N1</a>, <a href="entry/n2/">N2</a>');
  has("new line links the rest to the added sort", line, '<a href="?sort=added#catalog">1 more</a>');
  lacks("new line skips deprecated", line, "DEAD");
  has("new line short form links the sorted list", newEntriesLineHtml(pool, "2026-10-22", { named: 0 }), 'new in the last 30 days</a>');
  eq("new line is empty when nothing is new", newEntriesLineHtml([ne("old", "2026-01-01")], "2026-10-22"), "");
});

/* freshness: review fixes -------------------------------------------------- */
has("recent window wording counts the build day", fp, "Checked on 2026-09-25 or in the 30 days before it, newest first.");
has("empty recent window wording counts the build day", freshnessPageHtml({ stats: freshnessStats([fe("a", "Alpha", 90)], fNow), site, stamp: "2026-09-25", total: 1, hasCard: false }), "None checked on 2026-09-25 or in the 30 days before it.");

/* frontmatter -------------------------------------------------------------- */
import { evidenceItems, evidenceSection, notesSection, parseFrontmatter, plainText, summaryFromBody } from "./frontmatter.mjs";
import { latestAllowedDate } from "./shared.mjs";
const fm = (lines, body = "Body.\n") => parseFrontmatter(`---\n${lines.join("\n")}\n---\n${body}`);
eq("frontmatter: unterminated double quote is an error", fm(['name: "Foo']).errors.some((e) => e === 'line 2: "name" opens a double quote that is never closed'), true);
eq("frontmatter: unterminated single quote in a list item", fm(["tags:", "  - 'a"]).errors.some((e) => e === "line 3: list item opens a single quote that is never closed"), true);
eq("frontmatter: column-0 list item is an error", fm(["tags:", "- foo: bar"]).errors.some((e) => e.startsWith('line 3: list item "- foo: bar" starts at column 0')), true);
eq("frontmatter: column-0 list item does not become a key", Object.keys(fm(["tags:", "- foo: bar"]).meta).join(","), "tags");
eq("frontmatter: key:value with no space is an error", fm(["key:value"]).errors.some((e) => e.includes("needs a space after the colon")), true);
eq("frontmatter: a colon inside a value is fine", fm(["url: https://a.example/x:y"]).meta.url, "https://a.example/x:y");
eq("frontmatter: '' inside a single-quoted scalar", fm(["name: 'Kay''s # 1'"]).meta.name, "Kay's # 1");
eq("frontmatter: '' in a single-quoted scalar raises no error", fm(["name: 'Kay''s # 1'"]).errors.length, 0);
eq("frontmatter: '' inside a flow-list item", fm(["tags: ['it''s', b]"]).meta.tags.join("|"), "it's|b");
eq("frontmatter: closed quotes stay clean", fm(['name: "Foo"', "tags:", "  - 'a'"]).errors.length, 0);
eq("frontmatter: a lone quote character is unterminated", fm(['name: "']).errors.length, 1);
const f1 = fm([
  "id: a",
  'attribution_string: "Music \\"{title}\\" by {artist}"',
  'tags: ["sci-fi, space", ui, \'it\'\'s\']',
  "formats:",
  "  - PNG",
  '  - "SVG"',
  "# a comment",
  "commercial: true",
]);
eq("frontmatter undoes quote escapes", f1.meta.attribution_string, 'Music "{title}" by {artist}');
eq("frontmatter keeps a quoted comma inside one list item", JSON.stringify(f1.meta.tags), JSON.stringify(["sci-fi, space", "ui", "it's"]));
eq("frontmatter reads a block list", JSON.stringify(f1.meta.formats), JSON.stringify(["PNG", "SVG"]));
eq("frontmatter reads booleans", f1.meta.commercial, true);
eq("frontmatter has no errors on good input", f1.errors.length, 0);
eq("frontmatter ignores a byte-order mark", parseFrontmatter("﻿---\nid: a\n---\nB")?.meta.id, "a");
// #227: prototype keys are refused, and their list items do not attach elsewhere.
await section("block at line 730", async () => {
  const p = fm(["id: x", "__proto__:", "  - evil", "name: y"]);
  has("frontmatter refuses a __proto__ key", p.errors.join("|"), 'line 3: "__proto__" is not allowed as a key');
  eq("frontmatter: meta keeps a plain prototype", Object.getPrototypeOf(p.meta), Object.prototype);
  has("frontmatter refuses a constructor key", fm(["constructor: x"]).errors.join("|"), '"constructor" is not allowed as a key');
});
// #234: a trailing comma ends a flow list; an empty item is an error.
eq("flow list: one trailing comma is dropped", JSON.stringify(fm(["tags: [a, b,]"]).meta.tags), '["a","b"]');
eq("flow list: trailing comma is not an error", fm(["tags: [a, b,]"]).errors.length, 0);
has("flow list: an empty middle item is an error", fm(["subcategories: [x, , y]"]).errors.join("|"), 'line 2: "subcategories" has an empty list item');
has("flow list: two trailing commas leave an empty item", fm(["tags: [a,,]"]).errors.join("|"), "has an empty list item");
eq("flow list: a quoted comma is not a separator", JSON.stringify(fm(['tags: ["a, b", c]']).meta.tags), '["a, b","c"]');
has("block list: an empty quoted item is an error", fm(["tags:", '  - ""', "  - b"]).errors.join("|"), "line 3: list item is empty");
eq("frontmatter with CRLF line endings", parseFrontmatter("---\r\nid: a\r\nname: B\r\n---\r\nBody")?.meta.name, "B");
has("frontmatter rejects a duplicate key", fm(["id: a", "id: b"]).errors.join(), 'line 3: key "id" is given twice');
has("frontmatter rejects a line that is not key: value", fm(["id: a", "just words"]).errors.join(), 'line 3: "just words" is not a key: value line');
eq("no frontmatter is null", parseFrontmatter("# Title\n"), null);
// #79: trailing comments. #84: a comment between a key and its block list.
const f2 = fm([
  "id: a",
  "tags: [low-poly, modular]   # describe the content",
  "name: Kay's pack # note",
  'attribution_string: "Art # by X"   # keep the hash inside the quotes',
  "langs: [c#, f#]",
  'color: "#fff"',
  "ref: a#b",
  "verified: 2026-07-19   # the day you read the license",
  "formats:",
  "  # content words only",
  "",
  "  - PNG   # a comment on an item",
  "  - SVG",
  "commercial: true # yes",
]);
eq("frontmatter strips a comment after a flow list", JSON.stringify(f2.meta.tags), JSON.stringify(["low-poly", "modular"]));
eq("frontmatter strips a comment after a bare scalar with an apostrophe", f2.meta.name, "Kay's pack");
eq("frontmatter keeps a # inside quotes", f2.meta.attribution_string, "Art # by X");
eq("frontmatter keeps C# and F#", JSON.stringify(f2.meta.langs), JSON.stringify(["c#", "f#"]));
eq("frontmatter keeps a quoted # value", f2.meta.color, "#fff");
eq("frontmatter keeps a # with no space before it", f2.meta.ref, "a#b");
eq("frontmatter strips a comment after a date", f2.meta.verified, "2026-07-19");
eq("frontmatter block list after a comment and a blank line", JSON.stringify(f2.meta.formats), JSON.stringify(["PNG", "SVG"]));
eq("frontmatter boolean before a comment", f2.meta.commercial, true);
eq("frontmatter has no errors with comments everywhere", f2.errors.join(), "");
eq("frontmatter keeps a quoted boolean as text", fm(["id: a", 'commercial: "true"']).meta.commercial, "true");
has("frontmatter flags a hashtag read as a comment", fm(["id: a", "name: Sonniss #GameAudioGDC Bundle"]).errors.join(), '"name" is cut at " #"');
eq("frontmatter keeps a quoted hashtag", fm(["id: a", 'name: "Sonniss #GameAudioGDC Bundle"']).meta.name, "Sonniss #GameAudioGDC Bundle");
has("frontmatter flags a list item cut at a hashtag", fm(["id: a", "tags:", "  - foo #bar"]).errors.join(), 'line 4: list item is cut at " #"');
has("frontmatter flags a list item that is only a hashtag", fm(["id: a", "tags:", "  - #gamedev"]).errors.join(), "line 4: list item is empty");
eq("frontmatter keeps a commented list item", JSON.stringify(fm(["id: a", "tags:", "  - foo # a note", '  - "bar #baz"']).meta.tags), JSON.stringify(["foo", "bar #baz"]));
eq("evidence stops at the next heading, whatever its letter", evidenceSection("## Evidence\n\n- e (2026-01-01)\n\n## Extras\n\n- x"), "## Evidence\n\n- e (2026-01-01)\n");
eq("notes section stops at Evidence (#289)", notesSection("Intro\n\n## Notes\n\n- [LICENSE](https://x.test/LICENSE)\n\n## Evidence\n\n- e"), "## Notes\n\n- [LICENSE](https://x.test/LICENSE)\n");
eq("notes section: none", notesSection("Intro\n\n## Evidence\n\n- e"), null);
/* Evidence bullets as data (#355). */
const evItems = evidenceItems([
  "# T", "", "- not evidence (2026-01-01): x", "", "## Evidence", "",
  '- Live [license page](https://a.test/terms) (2026-08-24): "Free for **commercial** use"',
  "- Same page (2026-08-25), FAQ: \u201cNo credit needed\u201d: see https://a.test/faq",
  "- GitHub license metadata: `MIT`",
  "- Terms (last updated 2026-10-24, read 2026-11-17): \"OK\"",
  "", "## Related", "", "- [b](b.md)",
].join("\n"));
eq("evidence: a dated bullet with a linked source", JSON.stringify(evItems[0]), JSON.stringify({ date: "2026-08-24", source: "Live license page", quote: '"Free for commercial use"', url: "https://a.test/terms" }));
eq("evidence: the part named after the date joins the source", JSON.stringify(evItems[1]), JSON.stringify({ date: "2026-08-25", source: "Same page, FAQ", quote: "\u201cNo credit needed\u201d: see https://a.test/faq" }));
eq("evidence: an undated bullet is kept as text", JSON.stringify(evItems[2]), JSON.stringify({ text: "GitHub license metadata: MIT" }));
eq("evidence: a date written another way is kept as text", JSON.stringify(evItems[3]), JSON.stringify({ text: 'Terms (last updated 2026-10-24, read 2026-11-17): "OK"' }));
eq("evidence: only the Evidence section is read", evItems.length, 4);
eq("evidence: no section is no items", evidenceItems("# T\n\nText.").length, 0);
eq("summary keeps underscores", summaryFromBody("Split by Rig_Medium and **KHR_draco**.\n\n## Notes"), "Split by Rig_Medium and KHR_draco.");
eq("summary keeps C# and link text", summaryFromBody("# T\n\nA [C#](x.md) library, `code`, *em*."), "A C# library, code, em.");
eq("plain text undoes escapes", plainText("A \\*literal\\* & <b>"), "A *literal* & <b>");
eq("summary is capped at 220", summaryFromBody("word ".repeat(80)).length, 218);

/* markdown: review fixes --------------------------------------------------- */
eq("link href keeps balanced parens", renderInline("[Foo](https://en.wikipedia.org/wiki/Foo_(bar)) next", passLink), '<a href="https://en.wikipedia.org/wiki/Foo_(bar)" rel="noopener noreferrer">Foo</a> next');
eq("misnested emphasis stays literal", renderInline("**a *b** c*", passLink), "<strong>a *b</strong> c*");
eq("italic around bold still works", renderInline("*a **b** c*", passLink), "<em>a <strong>b</strong> c</em>");
has("a line starting with an autolink is not raw HTML", rb("<https://a.test/x> is the page."), '<a href="https://a.test/x"');
throws("a line starting with a tag is still raw HTML", () => rb("<b>bold</b>"), "raw HTML");
const dupIds = rb("## Notes\n\nx\n\n## Notes\n\ny\n\n## Content\n\nz");
has("first heading keeps its id", dupIds, '<h2 id="notes">');
has("repeated heading gets a suffix", dupIds, '<h2 id="notes-2">');
has("heading avoids a template id", dupIds, '<h2 id="content-2">');

/* dates -------------------------------------------------------------------- */
eq("real date", isRealDate("2026-02-28"), true);
eq("leap day", isRealDate("2028-02-29"), true);
eq("no month 13", isRealDate("2025-13-01"), false);
eq("no 30 February", isRealDate("2026-02-30"), false);
eq("shape only is not enough", isRealDate("2026-9-1"), false);
eq("latest allowed is tomorrow in UTC", latestAllowedDate(Date.parse("2026-09-25T23:30:00Z")), "2026-09-26");

/* exports ------------------------------------------------------------------ */
const sample = [
  { id: "a", name: 'Say "hi", ok', url: "https://x.test/a", category: "2d", license: "CC0", commercial: true, formats: ["PNG", "SVG"], tags: [], added: "2026-07-20", verified: "2026-09-01", status: "active", page: "entry/a/", summary: "A & B" },
  { id: "b", name: "Old", url: "https://x.test/b", category: "2d", license: "MIT", added: "2026-07-19", verified: "2026-01-01", status: "deprecated", page: "entry/b/" },
  { id: "c", name: "New", url: "https://x.test/c", category: "3d", license: "CC0", added: "2026-09-20", verified: "2026-08-10", status: "active", page: "entry/c/", summary: "" },
];
const csv = catalogCsv(sample, "https://s.test/site/");
has("csv header", csv, "id,name,url,category");
has("csv has the added column before verified", csv, "tags,added,verified,status");
has("csv quotes commas and quotes", csv, '"Say ""hi"", ok"');
has("csv joins lists", csv, "PNG; SVG");
has("csv keeps the credit columns, then license_url (#144)", csv, "status,page,subcategories,publisher,attribution_string,license_url\r\n");
has("csv absolute page url", csv, "https://s.test/site/entry/a/");
const feed = atomFeed({ entries: sample, site: { title: "T", tagline: "t", siteUrl: "https://s.test/site/" }, generatedAt: "2026-10-01T00:00:00.000Z", kind: "verified" });
has("feed escapes summary", feed, "CC0. A &amp; B");
lacks("feed skips deprecated", feed, "entry/b/");
eq("reverified feed is by verified, newest first", feed.indexOf("entry/a/") < feed.indexOf("entry/c/"), true);
has("reverified feed names itself", feed, '<link rel="self" href="https://s.test/site/reverified.xml" />');
const newFeed = atomFeed({ entries: sample, site: { title: "T", tagline: "t", siteUrl: "https://s.test/site/" }, generatedAt: "2026-10-01T00:00:00.000Z" });
eq("new-sources feed is by added, newest first", newFeed.indexOf("entry/c/") < newFeed.indexOf("entry/a/"), true);
has("new-sources feed is the default feed.xml", newFeed, '<link rel="self" href="https://s.test/site/feed.xml" />');
has("new-sources feed uses the added date", newFeed, "<updated>2026-09-20T00:00:00Z</updated>");
has("new-sources feed title", newFeed, "<title>T: new sources</title>");
await section("block at line 828", async () => {
  const catFeed = atomFeed({ entries: sample, site: { title: "T", tagline: "t", siteUrl: "https://s.test/site/" }, generatedAt: "2026-10-01T00:00:00.000Z", category: { id: sample[0].category, label: "Cat & Co" } });
  const others = sample.filter((e) => e.category !== sample[0].category && e.status !== "deprecated");
  has("category feed names itself", catFeed, `<link rel="self" href="https://s.test/site/category/${sample[0].category}/feed.xml" />`);
  has("category feed links its page", catFeed, `<link href="https://s.test/site/category/${sample[0].category}/" />`);
  has("category feed title escapes the label", catFeed, "<title>T: new sources in Cat &amp; Co</title>");
  has("category feed keeps its own entries", catFeed, `entry/${sample[0].id}/`);
  for (const e of others) lacks(`category feed leaves out ${e.id}`, catFeed, `entry/${e.id}/`);
});

/* review fixes, 2026-10 (#59-#66) ------------------------------------------ */
import { csvField } from "./exports.mjs";
import { checkMaintenanceRepos, classify, classifyLinkedPage, reportUrl, siteOf, staleDaysFrom } from "./link-check.mjs";
import { listEntryFiles } from "./entry-files.mjs";
import nodeFs from "node:fs";
import nodeOs from "node:os";
import nodePath from "node:path";

// #59: Atom required elements.
for (const tag of ["<id>", "<title>", "<updated>", "<author><name>T</name>"]) has(`feed has ${tag}`, feed, tag);
eq("every feed entry has id, title, updated", (feed.match(/<entry>[\s\S]*?<\/entry>/g) || []).every((e) => /<id>/.test(e) && /<title>/.test(e) && /<updated>/.test(e)), true);
eq("feed respects limit", (atomFeed({ entries: sample, site: { title: "T", tagline: "t", siteUrl: "https://s.test/" }, generatedAt: "x", limit: 1 }).match(/<entry>/g) || []).length, 1);
eq("feed with no entries is still a feed", atomFeed({ entries: [], site: { title: "T", tagline: "t", siteUrl: "https://s.test/" }, generatedAt: "x" }).includes("</feed>"), true);

// #74: homepage JSON-LD.
import { homeJsonLd } from "./exports.mjs";
const ld = homeJsonLd({ site: { title: "T", tagline: "t.", siteUrl: "https://s.test/site/" }, generatedAt: "2026-10-04T12:00:00Z", total: 3 });
eq("home ld types", ld.map((x) => x["@type"]).join(","), "WebSite,Dataset");
eq("home ld search target", ld[0].potentialAction.target.urlTemplate, "https://s.test/site/?q={search_term_string}");
eq("home ld csv download", ld[1].distribution[0].contentUrl, "https://s.test/site/catalog.csv");
eq("home ld date", ld[1].dateModified, "2026-10-04");

// #62: formula-leading cells are neutralized, then quoted as usual.
for (const lead of ["=", "+", "-", "@", "\t"]) eq(`csv neutralizes ${JSON.stringify(lead)}`, csvField(`${lead}1+1`).replace(/^"/, "").startsWith("'"), true);
eq("csv leaves plain text alone", csvField("Kenney"), "Kenney");
eq("csv quotes a neutralized comma", csvField("=a,b"), `"'=a,b"`);

// #61: NUL in the input cannot loop the restore.
eq("NUL slot token in a code span", renderInline("`\u00000\u0000` x", passLink), "<code>0</code> x");
eq("bare NUL is dropped", renderInline("a\u0000b", passLink), "ab");

// #60: llms reads the same balanced-paren hrefs as the site.
const lfParens = llmsFullTxt({
  entries: [llmsEntries[0]],
  site,
  categories: cats,
  bodies: new Map([["a1", "# A\n\nSee [w](https://en.wikipedia.org/wiki/Foo_(bar)) and [r](Foo_(bar).md)."]]),
  resolverFor: () => (href) => (href.startsWith("http") ? { href, external: true } : href === "Foo_(bar).md" ? { href: "../foo/", external: false } : (() => { throw new Error(`bad href ${href}`); })()),
});
has("llms keeps an external balanced-paren href", lfParens, "[w](https://en.wikipedia.org/wiki/Foo_(bar))");
has("llms resolves a relative balanced-paren href", lfParens, "[r](https://x.test/s/entry/foo/)");

// #65: link-check classification and report escaping.
eq("site of a .co.uk host", siteOf("www.example.co.uk"), "example.co.uk");
eq("site of a plain host", siteOf("www.kenney.nl"), "kenney.nl");
eq("site of a github.io host", siteOf("user.github.io"), "user.github.io");
eq("moved between .co.uk sites", classify("https://a.co.uk/x", 200, "https://b.co.uk/x").kind, "moved");
eq("same .co.uk site is ok", classify("https://a.co.uk/x", 200, "https://www.a.co.uk/y").kind, "ok");
eq("github repo transfer is moved", classify("https://github.com/a/b", 200, "https://github.com/c/b").kind, "moved");
eq("403 is blocked", classify("https://a.test/", 403, "https://a.test/").kind, "blocked");
eq("404 is dead", classify("https://a.test/", 404, "https://a.test/").kind, "dead");
eq("report url is an inert code span", reportUrl("https://a.test/@x](y)`z"), "`https://a.test/@x](y)%60z`");

/* transient link-check failures (#275) ------------------------------------ */
await section("link-check transient classification (#275)", async () => {
  const url = "https://assets.test/pack";
  for (const status of [502, 503, 504]) {
    const result = classify(url, status, url);
    eq(`HTTP ${status} is unavailable`, result.kind, "unavailable");
    eq(`HTTP ${status} keeps its status`, result.detail, `HTTP ${status}`);
    eq(`HTTP ${status} after a redirect is still unavailable`, classify(url, status, "https://other.test/").kind, "unavailable");
  }
  for (const status of [400, 404, 405, 410, 422, 500, 501]) {
    eq(`HTTP ${status} stays dead`, classify(url, status, url).kind, "dead");
  }
  for (const status of [401, 403, 429]) {
    eq(`HTTP ${status} stays blocked`, classify(url, status, url).kind, "blocked");
  }
  eq("HTTP 200 stays ok", classify(url, 200, url).kind, "ok");
});

/* linked API endpoints answer 405 (#305) ---------------------------------- */
await section("link-check linked-page classification (#305)", async () => {
  const api = "https://mcp.assets.test/mcp";
  eq("HTTP 405 on a linked page is ok", classifyLinkedPage(api, 405, api).kind, "ok");
  eq("HTTP 405 on an entry url stays dead", classify(api, 405, api).kind, "dead");
  eq("HTTP 404 on a linked page is dead", classifyLinkedPage(api, 404, api).kind, "dead");
  eq("HTTP 503 on a linked page is unavailable", classifyLinkedPage(api, 503, api).kind, "unavailable");
  eq("HTTP 403 on a linked page is blocked", classifyLinkedPage(api, 403, api).kind, "blocked");
  eq("HTTP 200 on a linked page is ok", classifyLinkedPage(api, 200, api).kind, "ok");
});

await section("link-check transient report (#275)", async () => {
  const { execFileSync } = await import("node:child_process");
  const { pathToFileURL } = await import("node:url");
  const root = nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), "fgda-links-"));
  try {
    // Run the real CLI against a tiny catalog, with all network I/O stubbed
    // in a child process so neither the real catalog nor other tests change.
    nodeFs.cpSync(new URL("../", import.meta.url), nodePath.join(root, "site"), {
      recursive: true,
      filter: (src) => nodeFs.statSync(src).isDirectory()
        ? !["public", "dist"].includes(nodePath.basename(src))
        : src.endsWith(".mjs") || nodePath.basename(src) === "config.json",
    });
    const catalog = nodePath.join(root, "catalog");
    nodeFs.mkdirSync(catalog);
    const put = (id, url, evidence = "", heading = "Evidence") => nodeFs.writeFileSync(nodePath.join(catalog, `${id}.md`),
      `---\nid: ${id}\nurl: ${url}\nstatus: active\n---\n\n## ${heading}\n\n${evidence}\n`);
    for (const status of [502, 503, 504]) {
      put(`source-${status}`, `https://assets.test/source-${status}`, `https://assets.test/licence-${status}`, status === 504 ? "Notes" : "Evidence");
    }
    put("recovered", "https://assets.test/recovered-503");
    const preload = nodePath.join(root, "network.mjs");
    nodeFs.writeFileSync(preload, `
      import dns from "node:dns/promises";
      import { syncBuiltinESMExports } from "node:module";
      dns.lookup = async () => [{ address: "8.8.8.8", family: 4 }];
      syncBuiltinESMExports();
      const calls = new Map();
      globalThis.fetch = async (url) => {
        const u = new URL(url);
        if (u.hostname === "api.github.com") return new Response(null, { status: 503 });
        if (u.hostname !== "assets.test") throw new Error("unexpected test host");
        const n = (calls.get(url) || 0) + 1;
        calls.set(url, n);
        const status = u.pathname.includes("recovered") && n > 1 ? 200 : Number(u.pathname.match(/(\\d+)$/)[1]);
        return new Response(null, { status });
      };
    `);
    const output = nodePath.join(root, "github-output");
    const reportPath = nodePath.join(root, "report.md");
    const run = () => {
      nodeFs.writeFileSync(output, "");
      execFileSync(process.execPath, ["--import", pathToFileURL(preload).href,nodePath.join(root, "site/check-links.mjs"), "--report", reportPath], {
        env: { ...process.env, GITHUB_OUTPUT: output, GITHUB_TOKEN: "" },
        stdio: ["ignore", "pipe", "pipe"], timeout: 10000,
      });
      return nodeFs.readFileSync(reportPath, "utf8");
    };
    const transient = run();
    has("transient report: no dead sources", transient, "### Dead (0)");
    has("transient report: no dead license pages", transient, "### Pages quoted in Evidence or linked in Notes that no longer load (0)");
    has("transient report: sources and license pages could not be checked", transient, "### Could not check (6 skipped)");
    const skipped = transient.split("### Could not check")[1] || "";
    for (const status of [502, 503, 504]) {
      has(`transient report: source HTTP ${status}`, skipped, `\`https://assets.test/source-${status}\` (HTTP ${status})`);
      has(`transient report: license HTTP ${status}`, skipped, `\`https://assets.test/licence-${status}\` (HTTP ${status})`);
    }
    lacks("transient report: a successful retry is not reported", transient, "https://assets.test/recovered-503");
    eq("transient report: no sources need a look", nodeFs.readFileSync(output, "utf8"), "problems=0\n");

    for (const status of [404, 410]) {
      put(`dead-${status}`, `https://assets.test/source-${status}`, `https://assets.test/licence-${status}`);
    }
    put("api-failure", "https://github.com/o/r");
    // GitHub's page is healthy, but its API is temporarily unavailable.
    nodeFs.appendFileSync(preload, `
      const stubFetch = globalThis.fetch;
      globalThis.fetch = async (url) => new URL(url).hostname === "github.com"
        ? new Response(null, { status: 200 }) : stubFetch(url);
    `);
    const mixed = run();
    has("mixed report: 404/410 sources stay dead", mixed, "### Dead (2)");
    has("mixed report: 404/410 license pages stay dead", mixed, "### Pages quoted in Evidence or linked in Notes that no longer load (2)");
    has("mixed report: transient answers and API failures stay visible", mixed, "### Could not check (7 skipped)");
    has("mixed report: API failure keeps its reason", mixed, "GitHub API HTTP 503 for o/r");
    eq("mixed report: only dead sources and license pages need a look", nodeFs.readFileSync(output, "utf8"), "problems=4\n");
  } finally {
    nodeFs.rmSync(root, { recursive: true, force: true });
  }
});

// #64: one entry walker; hidden and scratch folders are not entries.
const tmp = nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), "entries-"));
for (const rel of ["2d/a.md", "2d/README.md", "2d/TEMPLATE.md", "2d/.hidden/b.md", "_scratch/c.md", "3d/sub/d.md", "3d/e.txt"]) {
  nodeFs.mkdirSync(nodePath.dirname(nodePath.join(tmp, rel)), { recursive: true });
  nodeFs.writeFileSync(nodePath.join(tmp, rel), "");
}
eq("entry walker skips index, template, hidden and scratch", listEntryFiles(tmp).map((f) => nodePath.relative(tmp, f).split(nodePath.sep).join("/")).join(","), "2d/a.md,3d/sub/d.md");
nodeFs.rmSync(tmp, { recursive: true, force: true });

/* client search, URL state and 404 guesses (search.mjs, #67) --------------- */
import {
  closestEntries,
  slugOf,
  missSlug,
  normalize,
  passesFilters,
  queryTests,
  readState,
  scoreFields,
  searchFields,
  similarity,
  stateQuery,
  MAX_QUERY,
} from "./search.mjs";

const kit = { id: "ui-kit", name: "UI Kit", publisher: "Kenney", tags: ["button", "first-person"], license: "CC0", category: "2d", camera_perspective: "isometric_3_4", formats: ["PNG"], subcategories: ["ui"], summary: "Panels for the earth biome." };
const kFields = searchFields(kit);
const kScore = (q) => scoreFields(kFields, queryTests(q));
eq("normalize folds hyphens and case", normalize("First-Person  UI_kit"), "first person ui kit");
eq("empty query matches everything", kScore(""), 1);
eq("word-start match", kScore("ui") > 0, true);
eq("no match inside a word (ui/build)", scoreFields(searchFields({ ...kit, name: "Build tools", tags: [], subcategories: [] }), queryTests("ui")), 0);
eq("no match inside a word (art/earth)", kScore("art"), 0);
eq("quotes around a phrase are ignored (#338)", kScore('"ui kit"') > 0, true);
eq("a comma between words is ignored (#338)", kScore("kenney, ui") > 0, true);
eq("a trailing question mark or asterisk is ignored (#338)", kScore("kit?") > 0 && kScore("kenney*") > 0, true);
eq("punctuation alone is no query word (#338)", queryTests('" , ?').length, 0);
eq("c++ keeps its pluses (#338)", scoreFields(searchFields({ ...kit, summary: "A C++ library." }), queryTests("c++")) > 0, true);
eq("a leading dot stays (.io, #338)", queryTests(".io")[0].source.includes("\.io"), true);
eq("plural query finds singular tag", kScore("buttons") > 0, true);
eq("hyphenated tag found by spaced words", kScore("first person") > 0, true);
await section("block at line 926", async () => {
  const { joinedCompounds } = await import("./search.mjs");
  const pack = { ...kit, name: "Space Pack", tags: ["sci-fi", "low-poly"], subcategories: [], summary: "Ships with sound effects and a tile-set." };
  const ps = (q) => scoreFields(searchFields(pack), queryTests(q));
  eq("compounds: hyphenated words joined", joinedCompounds("Low-poly sci_fi pack"), "lowpoly scifi");
  eq("compounds: scifi finds the sci-fi tag", ps("scifi") > 0, true);
  eq("compounds: scifi and sci-fi both match", ps("scifi") > 0 && ps("sci-fi") > 0, true);
  eq("compounds: lowpoly finds the low-poly tag", ps("lowpoly") > 0, true);
  eq("compounds: joined forms do not match inside a word", ps("cifi"), 0);
  eq("synonyms: sfx finds sound effects", ps("sfx") > 0, true);
  eq("synonyms: tilemap finds a tile-set", ps("tilemap") > 0, true);
  eq("synonyms: bgm finds music", scoreFields(searchFields({ ...pack, summary: "Chiptune music." }), queryTests("bgm")) > 0, true);
  eq("synonyms: models finds a mesh", scoreFields(searchFields({ ...pack, summary: "One mesh." }), queryTests("models")) > 0, true);
  eq("synonyms: unrelated words stay unmatched", ps("music"), 0);
});
eq("3/4 view answers top down", kScore("top down") > 0, true);
eq("every word must match", kScore("ui zzz"), 0);
eq("name hit outranks summary hit", kScore("kit") > kScore("panels"), true);
eq("regex characters are literal", kScore("c++"), 0);

const { FILTER_DEFAULTS: URL_DEF, CHOICES: URL_CHOICES, SWITCHES: URL_SWITCHES } = await import("./search.mjs");
const URL_ALLOWED = { category: ["all", "2d", "3d"], sort: ["name", "license", "verified"], perspective: ["any", "top_down"], license: ["any", "cc0"], format: ["any", "image"] };
const urlSt = readState("?cat=2d&q=pixel&sort=bogus&view=top_down&deprecated=1&review=maybe&licence=cc0", URL_DEF, URL_ALLOWED);
eq("url: known category kept", urlSt.category, "2d");
eq("url: unknown sort falls back", urlSt.sort, "name");
eq("url: q kept verbatim", urlSt.q, "pixel");
eq("url: switch 1 is on", urlSt.deprecated, true);
eq("url: switch junk keeps default", urlSt.review, true);
eq("url: license family", urlSt.license, "cc0");
eq("url: defaults not mutated", URL_DEF.category, "all");
eq("url: round trip", readState(`?${stateQuery(urlSt, URL_DEF)}`, URL_DEF, URL_ALLOWED).perspective, "top_down");
eq("url: defaults write nothing", stateQuery(URL_DEF, URL_DEF), "");
eq("url: switch off written as 0", stateQuery({ ...URL_DEF, active: false }, URL_DEF), "active=0");
eq("url: blank q not written", stateQuery({ ...URL_DEF, q: "   " }, URL_DEF), "");

/* usage events (#120) ----------------------------------------------------- */
await section("usage events from a catalog view (#120)", async () => {
  const { viewEvents } = await import("./search.mjs");
  const { CSP, ANALYTICS_ENDPOINT, headAssetsHtml, siteFooterHtml } = await import("./shared.mjs");
  eq("default view sends nothing", JSON.stringify(viewEvents(URL_DEF, URL_DEF, 400)), JSON.stringify([]));
  eq("a query with results sends nothing", JSON.stringify(viewEvents({ ...URL_DEF, q: "pixel" }, URL_DEF, 12)), JSON.stringify([]));
  eq("a query with no results is sent normalized", JSON.stringify(viewEvents({ ...URL_DEF, q: "  Voxel   TREES " }, URL_DEF, 0)), JSON.stringify(["no-results/voxel trees"]));
  eq("the query is cut to 40 characters", viewEvents({ ...URL_DEF, q: "x".repeat(90) }, URL_DEF, 0)[0].length, "no-results/".length + 40);
  eq("filters are sent without the query", JSON.stringify(viewEvents({ ...URL_DEF, q: "tree", category: "2d" }, URL_DEF, 3)), JSON.stringify(["filters/cat=2d"]));
  eq("no results with filters names both", JSON.stringify(viewEvents({ ...URL_DEF, q: "tree", category: "2d" }, URL_DEF, 0)), JSON.stringify(["filters/cat=2d", "no-results/tree [cat=2d]"]));
  eq("CSP connects only to the counter's origin", CSP.includes(`connect-src 'self' ${new URL(ANALYTICS_ENDPOINT).origin};`), true);
  eq("CSP keeps scripts same-origin", CSP.includes("script-src 'self';"), true);
  eq("every page loads count.js deferred", headAssetsHtml("../").includes('<script src="../count.js" defer></script>'), true);
  eq("the footer states what is counted", siteFooterHtml({ root: "./", stamp: "x", total: 1 }).includes("GoatCounter"), true);
});
await section("block at line 960", async () => {
  // #223: every choice and switch survives a round trip through the URL.
  const other = { category: "3d", sort: "verified", perspective: "top_down", license: "cc0", format: "image", delivery: "web", engine: "godot", fresh: "6m" };
  const allowed = Object.fromEntries(URL_CHOICES.map(([, f]) => [f, [URL_DEF[f], other[f]]]));
  const changed = { ...URL_DEF, q: "pixel art" };
  for (const [, f] of URL_CHOICES) {
    eq(`url: ${f} has a non-default test value`, typeof other[f] === "string" && other[f] !== URL_DEF[f], true);
    changed[f] = other[f];
  }
  for (const [, f] of URL_SWITCHES) changed[f] = !URL_DEF[f];
  const back = readState(`?${stateQuery(changed, URL_DEF)}`, URL_DEF, allowed);
  for (const f of Object.keys(URL_DEF)) eq(`url: round trip keeps ${f}`, back[f], changed[f]);
  eq("url: every state field is a choice, a switch or q", Object.keys(URL_DEF).sort().join(), ["q", ...URL_CHOICES.map(([, f]) => f), ...URL_SWITCHES.map(([, f]) => f)].sort().join());
  eq("url: category first, then q", stateQuery(changed, URL_DEF).split("&").slice(0, 2).map((kv) => kv.split("=")[0]).join(), "cat,q");
});

const fmtGroups = { image: { formats: ["PNG", "SVG"] } };
eq("filter: needs-review hidden when review off", passesFilters({ status: "needs-review" }, { ...URL_DEF, review: false }), false);
eq("filter: deprecated hidden by default", passesFilters({ status: "deprecated" }, URL_DEF), false);
await section("facet counts", async () => {
  const { facetCounts } = await import("./search.mjs");
  const pool = [
    { id: "a", status: "active", licenseFamily: "public-domain", commercial: true, attribution_required: false, category: "2d" },
    { id: "b", status: "active", licenseFamily: "cc-by", commercial: true, attribution_required: true, category: "2d" },
    { id: "c", status: "needs-review", licenseFamily: "cc-by", commercial: "unclear", attribution_required: true, category: "2d" },
    { id: "d", status: "deprecated", licenseFamily: "public-domain", commercial: true, attribution_required: false, category: "2d" },
    { id: "e", status: "active", licenseFamily: "public-domain", commercial: true, attribution_required: false, category: "audio" },
  ];
  const run = (state) =>
    facetCounts(pool, state, {
      passes: (e, s) => passesFilters(e, s, {}),
      inScope: (e) => state.category === "all" || e.category === state.category,
      choices: { license: { "public-domain": "", "cc-by": "" }, perspective: {}, engine: {}, format: {} },
    });
  const base = run(URL_DEF);
  eq("facets: any counts the listed pool", base.license.any, 4);
  eq("facets: per license family", `${base.license["public-domain"]},${base.license["cc-by"]}`, "2,2");
  eq("facets: switch counts the list with it on", base.noAttr, 2);
  eq("facets: commercial switch", base.commercialOnly, 3);
  eq("facets: status switch counts that status", `${base.active},${base.review},${base.deprecated}`, "3,1,1");
  const narrowed = run({ ...URL_DEF, license: "cc-by", category: "2d" });
  eq("facets: a choice ignores its own value", narrowed.license["public-domain"], 1);
  eq("facets: other filters still apply", narrowed.noAttr, 0);
});
await section("block at line 979", async () => {
  const { ENGINES: EN, engineRank: er } = await import("./search.mjs");
  eq("engine: godot hides UE-only", passesFilters({ status: "active", engine_lock: "unreal" }, { ...URL_DEF, engine: "godot" }), false);
  eq("engine: unreal keeps UE-only", passesFilters({ status: "active", engine_lock: "unreal" }, { ...URL_DEF, engine: "unreal" }), true);
  eq("engine: agnostic entries stay", passesFilters({ status: "active" }, { ...URL_DEF, engine: "godot" }), true);
  eq("engine: godot-tagged ranks first", er({ tags: ["godot"] }, "godot") - er({ tags: ["pixel"] }, "godot"), -1);
  eq("engine: url round-trips", readState("?engine=unity", URL_DEF, { engine: ["any", ...Object.keys(EN)] }).engine, "unity");
  eq("engine: written to the url", stateQuery({ ...URL_DEF, engine: "godot" }, URL_DEF), "engine=godot");
  eq("engine: unknown value ignored", readState("?engine=cryengine", URL_DEF, { engine: ["any", ...Object.keys(EN)] }).engine, "any");
  const { nativeEngines: ne, worksInEngine: wie, placementKey: pk } = await import("./search.mjs");
  const on = (formats, engine) => passesFilters({ status: "active", formats }, { ...URL_DEF, engine });
  eq("engine: godot hides an Unreal project", on(["unreal-project"], "godot"), false);
  eq("engine: godot hides an Unreal plugin with its C++", on(["unreal-plugin", "C++"], "godot"), false);
  eq("engine: unity hides a Godot addon", on(["godot-addon"], "unity"), false);
  eq("engine: unity hides a Godot project", on(["gdshader", "godot-project"], "unity"), false);
  eq("engine: unreal hides the Godot editor", on(["desktop-app", "godot-project"], "unreal"), false);
  eq("engine: godot hides a Unity-only entry", on(["unity-package"], "godot"), false);
  eq("engine: an addon stays native despite asset formats", ne({ formats: ["godot-addon", "gdextension", "EXR", "PNG"] }).join(), "godot");
  eq("engine: a sound pack with a Godot demo is agnostic", on(["WAV", "godot-project"], "unity"), true);
  eq("engine: a multi-engine export is agnostic", ne({ formats: ["unity-package", "godot-project", "JSON", "PNG"] }).length, 0);
  eq("engine: a pack for two engines stays under either", on(["unity-package", "unreal-project"], "unity"), true);
  eq("engine: godot keeps Godot addons", on(["godot-addon"], "godot"), true);
  eq("engine: no formats is agnostic", wie({}, "godot"), true);
  eq("engine: an unknown engine hides nothing", wie({ formats: ["unreal-project"] }, "pico-8"), true);
  eq("engine: native format ranks first", er({ formats: ["unreal-plugin"] }, "unreal"), 0);
  eq("placement: key changes with the engine", pk({ sort: "name", engine: "godot" }, { ranked: false, group: true, list: [] }) === pk({ sort: "name", engine: "unity" }, { ranked: false, group: true, list: [] }), false);
  eq("placement: key ignores filters under a plain sort", pk({ sort: "name", engine: "any", q: "x" }, { ranked: false, group: false, list: [{ id: "a" }] }), pk({ sort: "name" }, { ranked: false, group: false, list: [] }));
  eq("placement: a ranked key follows the list", pk({ sort: "name" }, { ranked: true, group: false, list: [{ id: "a" }, { id: "b" }] }), "rank:false:a,b");
});
eq("filter: commercial-only keeps varies", passesFilters({ status: "active", commercial: "varies" }, { ...URL_DEF, commercialOnly: true }), true);
eq("filter: commercial-only drops unknown", passesFilters({ status: "active", commercial: "unknown" }, { ...URL_DEF, commercialOnly: true }), false);
eq("filter: no-attribution needs false, not unknown", passesFilters({ status: "active", attribution_required: "unknown" }, { ...URL_DEF, noAttr: true }), false);
eq("filter: format group", passesFilters({ status: "active", formats: ["SVG"] }, { ...URL_DEF, format: "image" }, fmtGroups), true);
eq("filter: format group miss", passesFilters({ status: "active", formats: ["WAV"] }, { ...URL_DEF, format: "image" }, fmtGroups), false);

eq("404 slug from a nested miss", missSlug("/Free-Game-Dev-Assets/entry/Kenny_UI/index.html", "/Free-Game-Dev-Assets/"), "kenny-ui");
eq("404 slug survives a bad escape", missSlug("/s/entry/%E0%A4%A/", "/s/"), "e0-a4-a");
eq("404 slug drops the category/ prefix", missSlug("/s/category/audoi/", "/s/"), "audoi");
eq("404 slug drops the guide/ prefix", missSlug("/s/guide/licences/", "/s/"), "licences");
await section("block at line 1018", async () => {
  const { missSection } = await import("./search.mjs");
  eq("404 section: category", missSection("/s/category/audoi/", "/s/"), "category");
  eq("404 section: guide", missSection("/s/guide/licences/", "/s/"), "guide");
  eq("404 section: entry", missSection("/s/entry/kenny-ui/", "/s/"), "entry");
  eq("404 section: none", missSection("/s/some/other/", "/s/"), "");
  const cats = [{ id: "audio", name: "Audio" }, { id: "animation", name: "Animation" }, { id: "3d", name: "3D" }];
  eq("404: a mistyped category finds the category", closestEntries("audoi", cats)[0]?.id, "audio");
  const guides = [{ id: "licenses", name: "Licenses" }, { id: "fonts", name: "Fonts" }];
  eq("404: a British spelling finds the guide", closestEntries("licenses", guides)[0]?.id, "licenses");
});
eq("identical strings are 1", similarity("kenney", "kenney"), 1);
eq("disjoint strings are 0", similarity("abc", "xyz"), 0);
const guessPool = [
  { id: "kenney-ui-pack", name: "Kenney UI Pack", status: "active" },
  { id: "kenney-ui-old", name: "Kenney UI Old", status: "deprecated" },
  { id: "freesound", name: "Freesound", status: "active" },
];
eq("404 guesses closest first", closestEntries("kenny-ui-pack", guessPool)[0].id, "kenney-ui-pack");
eq("404 guesses drop weak matches", closestEntries("kenny-ui-pack", guessPool).some((e) => e.id === "freesound"), false);
eq("404 guesses respect limit", closestEntries("kenney-ui", guessPool, { limit: 1 }).length, 1);
// #109: the empty search state reuses the same guesses for a misspelled publisher.
eq("did you mean: misspelled publisher", closestEntries(slugOf("quaternious"), [...guessPool, { id: "quaternius", name: "Quaternius" }]).map((e) => e.name).includes("Quaternius"), true);
eq("did you mean: misspelled kenney", closestEntries(slugOf("kenny"), guessPool).some((e) => /kenney/i.test(e.name)), true);

/* check-links: flags and API failures (#82) -------------------------------- */
eq("stale-days default", staleDaysFrom(["node", "x"]).days, 365);
eq("stale-days value", staleDaysFrom(["node", "x", "--stale-days", "30"]).days, 30);
eq("stale-days=N value (#250)", staleDaysFrom(["node", "x", "--stale-days=30"]).days, 30);
has("stale-days= empty is an error", staleDaysFrom(["node", "x", "--stale-days="]).error, "whole number");
has("stale-days as the last argument is an error", staleDaysFrom(["node", "x", "--stale-days"]).error, "got nothing");
has("stale-days followed by another flag is an error", staleDaysFrom(["node", "x", "--stale-days", "--report"]).error, "--stale-days needs a whole number");
has("stale-days non-number is an error", staleDaysFrom(["node", "x", "--stale-days", "soon"]).error, '"soon"');
has("stale-days error carries usage", staleDaysFrom(["node", "x", "--stale-days", "1.5"]).error, "usage:");
await section("block at line 1052", async () => {
  const gh = (id, maintenance = null) => ({ id, url: `https://github.com/o/${id}`, maintenance });
  const ents = [gh("a"), { id: "n", url: "https://kenney.nl/" }, gh("b", "archived"), gh("c"), gh("d")];
  const expected = (data) => (data.archived ? "archived" : null);
  const calls = [];
  const fetchRepo = async (repo) => {
    calls.push(repo);
    if (repo === "o/a") return { ok: false, status: 502, data: null };
    if (repo === "o/b") return { ok: true, status: 200, data: { archived: true } };
    if (repo === "o/c") return { ok: false, status: 403, data: null };
    throw Object.assign(new Error("boom"), { name: "TimeoutError" });
  };
  const r = await checkMaintenanceRepos(ents, fetchRepo, expected);
  eq("api: only github repos are fetched, until the rate limit", calls.join(","), "o/a,o/b,o/c");
  eq("api: a matching repo is not a mismatch", r.mismatches.length, 0);
  eq("api: failures are skipped, not problems", r.skipped.map((s) => s.id).join(","), "a,c,d");
  has("api: a 5xx names the status", r.skipped[0].detail, "HTTP 502");
  has("api: the unchecked rest says why", r.skipped[2].detail, "not checked: GitHub API rate limit (HTTP 403) hit on o/c");
  const r2 = await checkMaintenanceRepos([gh("b", "archived")], async () => ({ ok: true, status: 200, data: { archived: false, pushed_at: "2020-01-02T00:00:00Z" } }), expected);
  has("api: a real mismatch is reported", r2.mismatches[0].detail, "o/b is last push 2020-01-02; maintenance is archived, expected unset");
  const r3 = await checkMaintenanceRepos([gh("d")], fetchRepo, expected);
  has("api: a thrown timeout is skipped with its name", r3.skipped[0].detail, "GitHub API TimeoutError for o/d");
});

/* monthly re-verify batch (#93) -------------------------------------------- */
import { batchIssueMarkdown, pickBatch } from "./reverify.mjs";
await section("block at line 1078", async () => {
  const rvNow = Date.parse("2026-11-01T08:00:00Z");
  const rv = (id, verified, status = "active") => ({ id, url: `https://${id}.test/`, license: "CC0", verified, status, rel: `catalog/2d/${id}.md` });
  const pool = [
    rv("fresh", "2026-10-20"),
    rv("july", "2026-07-19"),
    rv("june", "2026-06-01", "needs-review"),
    rv("gone", "2025-01-01", "deprecated"),
    rv("undated", null),
    rv("edge", "2026-06-04"), // exactly 150 days: not yet due
    rv("due", "2026-06-03"), // 151 days: due
  ];
  const picked = pickBatch(pool, { now: rvNow, size: 10 });
  eq("batch: oldest first, undated first of all", picked.map((e) => e.id).join(","), "undated,june,due");
  eq("batch: 105 days is not yet due either", picked.some((e) => e.id === "july"), false);
  eq("batch: a fresh entry is left alone", picked.some((e) => e.id === "fresh"), false);
  eq("batch: deprecated entries are never picked", picked.some((e) => e.id === "gone"), false);
  eq("batch: 150 days is not yet due", picked.some((e) => e.id === "edge"), false);
  eq("batch: by default, everything that would turn stale before the next batch", pickBatch(pool, { now: rvNow }).map((e) => e.id).join(","), "undated,june,due,edge");
  eq("batch: nothing due means an empty batch", pickBatch(pool, { now: Date.parse("2026-08-01T00:00:00Z"), size: 10 }).map((e) => e.id).join(","), "undated");
  eq("batch: explicit size caps the list", pickBatch(pool, { now: rvNow, size: 2 }).map((e) => e.id).join(","), "undated,june");
  // 100 entries read the same day, 109 days ago: they must all be re-read
  // within two more batches, so the load is spread over the three.
  const bulge = Array.from({ length: 100 }, (_, i) => rv(`e${String(i).padStart(3, "0")}`, "2026-07-15"));
  eq("batch: a bulge is spread over the batches before it expires", pickBatch(bulge, { now: rvNow }).length, 34);
  eq("batch: a bulge is picked oldest first even before it is due", pickBatch(bulge, { now: rvNow })[0].age, 109);

  // A catalog-shaped fixture with a fixed start date (#219: the test used to
  // read the live catalog and today's clock, so it failed by itself once the
  // oldest real entry aged past the window). It is run through 24 monthly
  // batches in which every picked entry is re-read on the day: nothing may
  // pass the fresh window, and no batch may need more than a third of it.
  const { VERIFIED_FRESH_DAYS } = await import("./shared.mjs");
  const simStart = Date.parse("2026-11-01T08:00:00Z");
  const daysBefore = (n) => new Date(simStart - n * 86400000).toISOString().slice(0, 10);
  let sim = [
    // a bulge read on two days, the way the first catalog pass was
    ...Array.from({ length: 60 }, (_, i) => ({ id: `bulge-a${i}`, verified: daysBefore(140), status: "active" })),
    ...Array.from({ length: 80 }, (_, i) => ({ id: `bulge-b${i}`, verified: daysBefore(110), status: i % 5 ? "active" : "needs-review" })),
    // a steady trickle over the last 150 days
    ...Array.from({ length: 280 }, (_, i) => ({ id: `steady${i}`, verified: daysBefore(i % 150), status: "active" })),
    ...Array.from({ length: 10 }, (_, i) => ({ id: `gone${i}`, verified: daysBefore(400), status: "deprecated" })),
    { id: "undated", verified: null, status: "needs-review" },
  ];
  let t = simStart;
  let worstAge = 0;
  let biggest = 0;
  for (let m = 0; m < 24; m += 1) {
    for (const e of sim) {
      if (e.status === "deprecated" || !e.verified) continue;
      worstAge = Math.max(worstAge, Math.floor((t - Date.parse(`${e.verified}T00:00:00Z`)) / 86400000));
    }
    const picked = new Set(pickBatch(sim, { now: t }).map((e) => e.id));
    biggest = Math.max(biggest, picked.size);
    const day = new Date(t).toISOString().slice(0, 10);
    sim = sim.map((e) => (picked.has(e.id) ? { ...e, verified: day } : e));
    const d = new Date(t);
    t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1, 8);
  }
  eq("batch simulation: the fixture is catalog-sized", sim.length > 400, true);
  eq("batch simulation: no live entry passes the fresh window in 24 months", worstAge <= VERIFIED_FRESH_DAYS, true);
  eq("batch simulation: a batch stays under a third of the catalog", biggest <= Math.ceil(sim.length / 3), true);
  const md = batchIssueMarkdown({ batch: pickBatch(pool, { now: rvNow, size: 2 }), repo: "https://github.com/o/r", date: "2026-11-01", total: 6 });
  has("batch issue links the entry file", md, "[`june`](https://github.com/o/r/blob/main/catalog/2d/june.md)");
  has("batch issue says what was recorded", md, "recorded as `CC0`, needs-review, verified 2026-06-01 (153 days ago)");
  has("batch issue handles no date", md, "[`undated`](https://github.com/o/r/blob/main/catalog/2d/undated.md): `https://undated.test/`, recorded as `CC0`, active, no verified date");
  has("batch issue explains the steps", md, "**How to do one**");
  has("batch issue links CONTRIBUTING absolutely (relative links 404 from an issue)", md, "[CONTRIBUTING.md](https://github.com/o/r/blob/main/CONTRIBUTING.md)");
  eq("batch issue has one checkbox per entry", (md.match(/^- \[ \] /gm) || []).length, 2);
});

/* sync-counts and new-entry text rewrites (scaffold.mjs, #67) -------------- */
import { newEntryProblem, newEntryText, syncCatalogReadme, syncConfig, syncContributors, syncReadme } from "./scaffold.mjs";

const rmText = "| **2D** | 5 | Sprites | [`catalog/2d/`](catalog/2d/) |\n| **3D** | 7 | Models | [`catalog/3d/`](catalog/3d/) |\n[Browse 12 sources](x) badge/sources-12-blue searches all 12 entries";
const rmSynced = syncReadme(rmText, { "2d": 6, "3d": 7 }, 13);
has("readme 2d row", rmSynced, "| **2D** | 6 |");
has("readme 3d row untouched", rmSynced, "| **3D** | 7 |");
has("readme browse line", rmSynced, "Browse 13 sources");
has("readme badge", rmSynced, "badge/sources-13-blue");
has("readme search line", rmSynced, "searches all 13 entries");
const rmPeople = syncContributors("a\n<!-- contributors:start (note) -->\nold\n<!-- contributors:end -->\nb", ["one", "two-2"]);
has("contributors are linked", rmPeople, '<a href="https://github.com/two-2"><img src="https://github.com/two-2.png?size=80"');
eq("contributors replace only their block", rmPeople.startsWith("a\n<!-- contributors:start (note) -->\n<p") && rmPeople.endsWith("</p>\n<!-- contributors:end -->\nb") && !rmPeople.includes("old"), true);
eq("catalog rmText row", syncCatalogReadme("| 2D | 5 | [`2d/`](2d/) | x |", { "2d": 9 }), "| 2D | 9 | [`2d/`](2d/) | x |");
eq("category row does not match a prefix category", syncCatalogReadme("| 3D | 5 | [`3d/`](3d/) |", { d: 1 }), "| 3D | 5 | [`3d/`](3d/) |");
eq("config count", syncConfig('{ "expectedEntryCount": 391 }', 392), '{ "expectedEntryCount": 392 }');

const neCats = ["2d", "3d"];
eq("new-entry: ok", newEntryProblem({ category: "2d", id: "my-pack", categories: neCats }), null);
has("new-entry: usage", newEntryProblem({ category: "2d", categories: neCats }), "usage");
has("new-entry: bad category", newEntryProblem({ category: "4d", id: "x", categories: neCats }), "not a category");
has("new-entry: bad id", newEntryProblem({ category: "2d", id: "My_Pack", categories: neCats }), "kebab-case");
has("new-entry: taken id", newEntryProblem({ category: "2d", id: "x", categories: neCats, taken: "3d" }), "catalog/3d/x.md already exists");
const neText = newEntryText("id: example\ncategory: 3d\nverified: 2026-07-19   # note\nstatus: active\n", { id: "my-pack", category: "2d", today: "2026-10-04" });
eq("new-entry text", neText, "id: my-pack\ncategory: 2d\nverified: 2026-10-04\nstatus: needs-review\n");
eq("template copy starts needs-review", newEntryText(nodeFs.readFileSync(new URL("../../catalog/TEMPLATE.md", import.meta.url), "utf8"), { id: "a", category: "2d", today: "2026-10-04" }).split(/\r?\n/).includes("status: needs-review"), true);
eq("new-entry sets added to today", newEntryText("added: 2026-07-19\nverified: 2026-07-19\n", { id: "a", category: "2d", today: "2026-10-04" }), "added: 2026-10-04\nverified: 2026-10-04\n");
await section("block at line 1173", async () => {
  // #79: the template round-trips through the scaffold to typed fields.
  const fromTemplate = parseFrontmatter(newEntryText(nodeFs.readFileSync(new URL("../../catalog/TEMPLATE.md", import.meta.url), "utf8"), { id: "a", category: "2d", today: "2026-10-04" }));
  eq("template tags parse as a list", Array.isArray(fromTemplate.meta.tags), true);
  eq("template commercial parses as a boolean", fromTemplate.meta.commercial, true);
  eq("template added parses as today", fromTemplate.meta.added, "2026-10-04");
  eq("template has no frontmatter errors", fromTemplate.errors.join(), "");
});

// Site refresh: thumbnail rules.
import { afterFailure, filmstripPick, imageUrlFromHtml, isPrivateHost, needsFetch, previewCredit, previewEligibility, publisherKey, safeImageUrl, sharedImageIds, sniffImage, webpSize } from "./thumbs.mjs";
eq("thumbs: CC0 active itch page is eligible", previewEligibility({ license: "CC0", status: "active", url: "https://kaylousberg.itch.io/block-bits" }).ok, true);
eq("thumbs: custom license refused", previewEligibility({ license: "custom", status: "active", url: "https://x.itch.io/a" }).reason, "license custom is not in the preview allowlist");
eq("thumbs: needs-review refused before license", previewEligibility({ license: "custom", status: "needs-review", url: "https://x.itch.io/a" }).reason, "status is needs-review");
eq("thumbs: github host skipped", previewEligibility({ license: "MIT", status: "active", url: "https://github.com/a/b" }).reason, "host github.com is skipped");
eq("thumbs: preview url overrides host only", previewEligibility({ license: "MIT", status: "active", url: "https://github.com/a/b", preview: "https://a.b/c.png" }).ok, true);
eq("thumbs: preview url cannot override license", previewEligibility({ license: "custom", status: "active", url: "https://a.b/", preview: "https://a.b/c.png" }).ok, false);
eq("thumbs: preview none", previewEligibility({ license: "CC0", status: "active", url: "https://a.b/", preview: "none" }).reason, "preview: none");
eq("thumbs: og:image property-first", imageUrlFromHtml('<meta property="og:image" content="https://i.x/a.png?w=1&amp;h=2">', "https://x/"), "https://i.x/a.png?w=1&h=2");
eq("thumbs: og:image content-first", imageUrlFromHtml('<meta content="/img/a.jpg" property="og:image">', "https://x.y/p/"), "https://x.y/img/a.jpg");
eq("thumbs: entities are decoded once", imageUrlFromHtml('<meta property="og:image" content="https://i.x/a.png?q=%&amp;quot;">'.replace("%", ""), "https://x/"), "https://i.x/a.png?q=&quot;");
eq("thumbs: twitter fallback", imageUrlFromHtml('<meta name="twitter:image" content="https://i/t.png">', "https://x/"), "https://i/t.png");
eq("thumbs: no image", imageUrlFromHtml("<html></html>", "https://x/"), null);
eq("thumbs: shared hash dropped at three", [...sharedImageIds({ a: { hash: "h1" }, b: { hash: "h1" }, c: { hash: "h1" }, d: { hash: "h2" }, e: { hash: "h2" } })].sort().join(), "a,b,c");
eq("thumbs: pinned never dropped", [...sharedImageIds({ a: { hash: "h1", pinned: true }, b: { hash: "h1" }, c: { hash: "h1" }, d: { hash: "h1" } })].sort().join(), "b,c,d");
// #246: hashes already recorded in manifest.shared count toward the three.
eq("thumbs: one new record matching a known shared hash is dropped", [...sharedImageIds({ d: { hash: "h" }, e: { hash: "x" } }, { a: { hash: "h" }, b: { hash: "h" }, c: { hash: "h" } })].join(), "d");
eq("thumbs: known shared ids never returned", [...sharedImageIds({ d: { hash: "h" } }, { a: { hash: "h" }, b: { hash: "h" } })].sort().join(), "d");
eq("thumbs: a shared record for an id now in thumbs is not counted twice", [...sharedImageIds({ a: { hash: "h" } }, { a: { hash: "h" }, b: { hash: "h" } })].join(), "");
await section("block at line 1201", async () => {
  // #232: a run that re-drops the same shared images changes nothing.
  const { manifestChanges } = await import("./thumbs.mjs");
  const rec = { hash: "h1", fetched: "2026-10-01" };
  eq("thumbs: no change between equal manifests", manifestChanges({ thumbs: { a: rec }, shared: { s: rec } }, { thumbs: { a: { ...rec } }, shared: { s: { ...rec } } }), 0);
  eq("thumbs: a new shared id is a change", manifestChanges({ thumbs: {} }, { thumbs: {}, shared: { s: rec } }), 1);
  eq("thumbs: a removed and a changed record are two", manifestChanges({ thumbs: { a: rec, b: rec } }, { thumbs: { b: { ...rec, fetched: "2026-11-01" } } }), 2);
  eq("thumbs: a missing shared map is empty", manifestChanges({ thumbs: { a: rec } }, { thumbs: { a: rec }, shared: {} }), 0);
});
eq("thumbs: needsFetch no record", needsFetch(undefined, { license: "CC0", today: "2026-10-23" }), true);
eq("thumbs: needsFetch fresh same license", needsFetch({ fetched: "2026-09-01", license: "CC0" }, { license: "CC0", today: "2026-10-23" }), false);
eq("thumbs: needsFetch license changed", needsFetch({ fetched: "2026-09-01", license: "CC0" }, { license: "CC-BY-4.0", today: "2026-10-23" }), true);
eq("thumbs: needsFetch stale", needsFetch({ fetched: "2026-01-01", license: "CC0" }, { license: "CC0", today: "2026-10-23" }), true);
eq("thumbs: needsFetch force", needsFetch({ fetched: "2026-10-20", license: "CC0" }, { license: "CC0", today: "2026-10-23", force: true }), true);
const recA = { source: "https://a.example/", image: "https://a.example/og.png", fetched: "2026-10-20", license: "CC0" };
eq("thumbs: needsFetch url moved", needsFetch(recA, { license: "CC0", today: "2026-10-23", url: "https://b.example/", preview: "" }), true);
eq("thumbs: needsFetch unchanged entry", needsFetch(recA, { license: "CC0", today: "2026-10-23", url: "https://a.example/", preview: "" }), false);
eq("thumbs: needsFetch pin added", needsFetch(recA, { license: "CC0", today: "2026-10-23", url: "https://a.example/", preview: "https://a.example/shot.png" }), true);
eq("thumbs: needsFetch pin changed", needsFetch({ ...recA, pinned: true, image: "https://a.example/old.png" }, { license: "CC0", today: "2026-10-23", url: "https://a.example/", preview: "https://a.example/new.png" }), true);
eq("thumbs: needsFetch pin removed", needsFetch({ ...recA, pinned: true }, { license: "CC0", today: "2026-10-23", url: "https://a.example/", preview: "" }), true);
eq("thumbs: afterFailure counts", afterFailure(recA, { today: "2026-10-23" }).failures, 1);
eq("thumbs: afterFailure drops at the limit", afterFailure({ ...recA, failures: 2 }, { today: "2026-10-23" }), null);
eq("thumbs: afterFailure drops an ancient image", afterFailure({ ...recA, fetched: "2025-01-01" }, { today: "2026-10-23" }), null);
eq("thumbs: afterFailure keeps a matching record", afterFailure(recA, { today: "2026-10-23", url: "https://a.example/", preview: "" }).failures, 1);
eq("thumbs: afterFailure drops a record for a moved url", afterFailure(recA, { today: "2026-10-23", url: "https://b.example/", preview: "" }), null);
eq("thumbs: afterFailure drops a record when a pin is added", afterFailure(recA, { today: "2026-10-23", url: "https://a.example/", preview: "https://a.example/shot.png" }), null);
eq("thumbs: afterFailure drops a record for a changed pin", afterFailure({ ...recA, pinned: true, image: "https://a.example/old.png" }, { today: "2026-10-23", url: "https://a.example/", preview: "https://a.example/new.png" }), null);
eq("thumbs: afterFailure without a converter keeps the record as is", afterFailure(recA, { today: "2026-10-23", url: "https://a.example/", preview: "", countFailure: false }), recA);
eq("thumbs: afterFailure without a converter still drops a moved url", afterFailure(recA, { today: "2026-10-23", url: "https://b.example/", preview: "", countFailure: false }), null);
eq("thumbs: private host localhost", isPrivateHost("localhost"), true);
eq("thumbs: private host ip literal", isPrivateHost("127.0.0.1"), true);
eq("thumbs: public host", isPrivateHost("img.itch.zone"), false);
eq("thumbs: http image upgraded", safeImageUrl("http://a.example/x.png"), "https://a.example/x.png");
eq("thumbs: loopback image refused", safeImageUrl("https://127.0.0.1/x.png"), null);
eq("thumbs: file scheme refused", safeImageUrl("file:///etc/passwd"), null);
eq("thumbs: og:image on loopback refused", imageUrlFromHtml('<meta property="og:image" content="http://localhost/a.png">', "https://a.example/"), null);
eq("thumbs: sniff png", sniffImage(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])), "png");
eq("thumbs: sniff html refused", sniffImage(new TextEncoder().encode("<!doctype html><html>")), null);
await section("block at line 1239", async () => {
  const hex = (s) => Buffer.from(s.replaceAll(" ", ""), "hex");
  const vp8x = hex("52494646 24000000 57454250 56503858 0a000000 10000000 7f0200 8f0100");
  eq("thumbs: webp VP8X size", JSON.stringify(webpSize(vp8x)), '{"width":640,"height":400}');
  const vp8l = hex("52494646 24000000 57454250 5650384c 10000000 2f 7fc26300");
  eq("thumbs: webp VP8L size", JSON.stringify(webpSize(vp8l)), '{"width":640,"height":400}');
  const vp8 = hex("52494646 24000000 57454250 56503820 10000000 000000 9d012a 8002 9001");
  eq("thumbs: webp VP8 size", JSON.stringify(webpSize(vp8)), '{"width":640,"height":400}');
  eq("thumbs: not webp", webpSize(Buffer.from("89504e47", "hex")), null);
});
eq("thumbs: publisherKey falls back to host", publisherKey({ url: "https://www.kenney.nl/assets/x" }), "kenney.nl");
eq("thumbs: publisherKey prefers publisher", publisherKey({ publisher: "Kenney", url: "https://x/" }), "Kenney");
eq("thumbs: ODbL (attribution, not in the allowlist) gets no preview", previewEligibility({ status: "active", license: "ODbL", category: "data", url: "https://a.example/", publisher: "OSM" }).ok, false);
eq("thumbs: CC-BY-SA is not allowlisted (not in the vocabulary)", previewEligibility({ status: "active", license: "CC-BY-SA-4.0", category: "2d", url: "https://a.example/", publisher: "X" }).ok, false);
eq("thumbs: credit with publisher", previewCredit({ publisher: "Kenney", license: "CC0" }), "Preview image from Kenney, shown under CC0");
eq("thumbs: credit without publisher", previewCredit({ license: "CC-BY-4.0" }), "Preview image from the source page, shown under CC-BY-4.0");
eq("thumbs: CC-BY credit prefers the recorded credit line", previewCredit({ license: "CC-BY-4.0", publisher: "Dareful", attribution_string: "Video by Dareful.com" }), "Video by Dareful.com. Preview image shown under CC-BY-4.0");
eq("thumbs: CC-BY credit falls back to publisher", previewCredit({ license: "CC-BY-3.0", publisher: "Kevin MacLeod" }), "Kevin MacLeod. Preview image shown under CC-BY-3.0");
eq("thumbs: tools need a pinned preview", previewEligibility({ license: "GPL-3.0-or-later", status: "active", category: "tools", url: "https://www.gimp.org/" }).ok, false);
eq("thumbs: fonts need a pinned preview", previewEligibility({ license: "SIL OFL", status: "active", category: "fonts", url: "https://rsms.me/inter/" }).reason.startsWith("category fonts:"), true);
eq("thumbs: a pinned preview admits a tool", previewEligibility({ license: "MIT", status: "active", category: "tools", url: "https://ldtk.io/", preview: "https://ldtk.io/shot.png" }).ok, true);
eq("thumbs: 3d page image is the asset", previewEligibility({ license: "CC0", status: "active", category: "3d", url: "https://x.itch.io/a" }).ok, true);
eq("thumbs: CC-BY without a creator refused", previewEligibility({ license: "CC-BY-4.0", status: "active", category: "audio", url: "https://x.itch.io/a" }).reason, "license CC-BY-4.0 needs a creator to credit; set attribution_string or publisher");
eq("thumbs: CC-BY with attribution_string admitted", previewEligibility({ license: "CC-BY-4.0", status: "active", category: "audio", url: "https://x.itch.io/a", attribution_string: "Sound by X" }).ok, true);
await section("block at line 1263", async () => {
  const t = { path: "thumbs/x.webp", width: 640, height: 400 };
  const pool = [
    { id: "a", name: "A", status: "active", category: "3d", verified: "2026-10-01", publisher: "P1", url: "https://p1/", thumb: t },
    { id: "b", name: "B", status: "active", category: "3d", verified: "2026-10-02", publisher: "P1", url: "https://p1/", thumb: t },
    { id: "c", name: "C", status: "active", category: "tools", verified: "2026-10-03", url: "https://p2/", thumb: t },
    { id: "d", name: "D", status: "needs-review", category: "2d", verified: "2026-10-04", url: "https://p3/", thumb: t },
    { id: "e", name: "E", status: "active", category: "2d", verified: "2026-10-05", url: "https://p4/", thumb: null },
    { id: "f", name: "F", status: "active", category: "2d", verified: "2026-09-01", url: "https://p5/", thumb: t },
  ];
  eq("thumbs: filmstrip picks newest, one per publisher, card categories, active, with thumb", filmstripPick(pool, { count: 9, cardCategories: ["3d", "2d"] }).map((e) => e.id).join(), "b,f");
  eq("thumbs: filmstrip count cap", filmstripPick(pool, { count: 1, cardCategories: ["3d", "2d"] }).map((e) => e.id).join(), "b");
});

// Site refresh: self-hosted fonts and one shared head.
has("head: preloads body font", baseHeadHtml({ site: { siteUrl: "https://s/", title: "T", tagline: "x" }, title: "T", description: "d", url: "https://s/", root: "../../" }), '<link rel="preload" href="../../fonts/public-sans.woff2" as="font" type="font/woff2" crossorigin');
has("head: preloads mono font", baseHeadHtml({ site: { siteUrl: "https://s/", title: "T", tagline: "x" }, title: "T", description: "d", url: "https://s/", root: "../../" }), '<link rel="preload" href="../../fonts/ibm-plex-mono-400.woff2" as="font" type="font/woff2" crossorigin');
has("head: stylesheet from root", baseHeadHtml({ site: { siteUrl: "https://s/", title: "T", tagline: "x" }, title: "T", description: "d", url: "https://s/", root: "./" }), '<link rel="stylesheet" href="./styles.css"');
has("head: icon from root", baseHeadHtml({ site: { siteUrl: "https://s/", title: "T", tagline: "x" }, title: "T", description: "d", url: "https://s/", root: "../" }), '<link rel="icon" href="../favicon.svg" type="image/svg+xml"');
has("page check: google fonts refused", checkPage('<html><head><title>x</title><link rel="canonical" href="https://s/"><link href="https://fonts.googleapis.com/css2"></head><body><h1>x</h1></body></html>', { file: "p.html", kindOf: () => "file" }).join(), "p.html: references Google Fonts");

// Site refresh: one entry template for the build and app.js.
import { CARD_LIMIT, LIST_LIMIT, entryCardHtml, groupHeadingHtml, groupMoreHtml, groupedEntriesHtml, thumbHtml, tileHtml } from "./cards.mjs";
const cardBase = { id: "x", name: "X Pack", url: "https://x.itch.io/p", category: "3d", license: "CC0", commercial: true, status: "active", formats: ["GLB"], verified: "2026-10-01", path: "catalog/3d/x.md", summary: "S." };
eq("cards: limits", `${CARD_LIMIT}/${LIST_LIMIT}`, "6/8");
has("cards: img with dimensions and lazy", thumbHtml({ ...cardBase, thumb: { path: "thumbs/x.webp", width: 640, height: 400 } }, "../../"), '<img class="entry-thumb-img" src="../../thumbs/x.webp" width="640" height="400" alt="" loading="lazy" decoding="async">');
has("cards: tile when no thumb", thumbHtml(cardBase, ""), 'class="entry-tile" data-cat="3d"');
has("cards: tile carries name", tileHtml({ ...cardBase, name: "A <b>" }), "A &lt;b&gt;");
has("cards: tile note names license", tileHtml(cardBase, "3D"), '<span class="entry-tile-note">3D · CC0</span>');
has("cards: card view attribute", entryCardHtml(cardBase, { root: "", repo: "https://r", now: Date.parse("2026-10-23"), view: "cards" }), '<article class="entry-card" data-view="cards"');
has("cards: root-relative entry link", entryCardHtml(cardBase, { root: "../../", repo: "https://r", now: 0, view: "list" }), 'href="../../entry/x/"');
has("cards: lead and trail slots", entryCardHtml(cardBase, { root: "", repo: "https://r", now: 0, view: "list", lead: '<p class="pick-need">Need</p>', trail: "<p>Why</p>" }), '<p class="pick-need">Need</p>');
has("cards: heading count readable", groupHeadingHtml({ cat: "3d", label: "3D", count: 77, view: "cards", root: "" }), '<span class="group-count"><span class="sr-only">, </span><span class="group-n">77</span><span class="sr-only"> entries</span></span>');
has("cards: heading carries view", groupHeadingHtml({ cat: "3d", label: "3D", count: 77, view: "list", root: "" }), '<h3 class="group-heading" id="group-3d" data-cat="3d" data-view="list">');
has("cards: show-all link", groupMoreHtml({ cat: "3d", label: "3D", count: 77, root: "" }), '<a class="group-more" data-cat="3d" href="category/3d/">Show all 77 in 3D</a>');
await section("block at line 1298", async () => {
  const many = Array.from({ length: 9 }, (_, i) => ({ ...cardBase, id: `e${i}`, name: `E${i}` }));
  const html = groupedEntriesHtml(many, { "3d": { label: "3D", view: "cards" } }, { root: "", repo: "https://r", now: 0 });
  eq("cards: limit six cards", (html.match(/<article /g) || []).length, 6);
  has("cards: more link after limit", html, "Show all 9 in 3D");
  eq("cards: no limit when asked", (groupedEntriesHtml(many, { "3d": { label: "3D", view: "cards" } }, { root: "", repo: "https://r", now: 0, limit: false }).match(/<article /g) || []).length, 9);
  eq("cards: list limit eight", (groupedEntriesHtml(many, { "3d": { label: "3D", view: "list" } }, { root: "", repo: "https://r", now: 0 }).match(/<article /g) || []).length, 8);
  eq("cards: no more link under the limit", groupedEntriesHtml(many.slice(0, 3), { "3d": { label: "3D", view: "cards" } }, { root: "", repo: "https://r", now: 0 }).includes("group-more"), false);
  eq("cards: empty category skipped", groupedEntriesHtml(many, { "3d": { label: "3D", view: "cards" }, audio: { label: "Audio", view: "list" } }, { root: "", repo: "https://r", now: 0 }).includes("group-audio"), false);
});

// Site refresh: static category pages.
import { categoryPageHtml } from "./category-page.mjs";
await section("block at line 1311", async () => {
  const html = categoryPageHtml({ cat: "3d", meta: { label: "3D", blurb: "Models, scans, PBR textures", view: "cards" }, entries: [cardBase], site: { title: "Free Game Dev Assets", tagline: "t", siteUrl: "https://s/x/", repo: "https://r" }, stamp: "2026-10-23", total: 1, hasCard: false, now: 0 });
  has("category page: title", html, "<title>3D assets | Free Game Dev Assets</title>");
  has("category page: root-relative entry link", html, 'href="../../entry/x/"');
  has("category page: canonical", html, '<link rel="canonical" href="https://s/x/category/3d/" />');
  has("category page: one h1", html, "<h1>3D</h1>");
  has("category page: count and blurb", html, "1 source · Models, scans, PBR textures");
  has("category page: search link back", html, 'href="../../?cat=3d#catalog"');
  eq("category page: no more link", html.includes("group-more"), false);
  has("category page: footer credit line", html, "Preview images belong to their publishers and are shown under each entry's license.");
  has("category page: loads the view toggle module", html, '<script type="module" src="../../category.js"></script>');
  eq("category page: page checks pass", checkPage(html, { file: "category/3d/index.html", kindOf: () => "file" }).join(), "");
  const side = categoryPageHtml({ cat: "3d", meta: { label: "3D", blurb: "b", view: "cards" }, entries: [cardBase], site: { title: "T", tagline: "t", siteUrl: "https://s/", repo: "https://r" }, stamp: "2026-10-23", total: 5, hasCard: false, now: 0, categories: [{ id: "3d", label: "3D", n: 1 }, { id: "audio", label: "Audio", n: 4 }] });
  has("category sidebar: current category marked", side, '<a class="chip is-active" href="../../category/3d/" aria-current="page">3D <span class="chip-count">1</span></a>');
  has("category sidebar: other categories link", side, '<a class="chip" href="../../category/audio/">Audio <span class="chip-count">4</span></a>');
  has("category sidebar: All counts the catalog", side, 'All <span class="chip-count">5</span>');
  has("category page: filters wait for the script", side, '<div class="page-filters" id="page-filters" hidden>');
  has("category page: header search counts sources", side, 'placeholder="Search 5 sources…"');
  has("card: license terms for the page filter", side, 'data-commercial="true" data-credit="');
  eq("category sidebar: page checks pass", checkPage(side, { file: "category/3d/index.html", kindOf: () => "file" }).join(), "");
});
has("sitemap: category pages", sitemapXml({ site: { siteUrl: "https://s/" }, entries: [], stacks: [], stamp: "2026-10-23", categories: [{ id: "3d", lastmod: "2026-10-23" }] }), "<loc>https://s/category/3d/</loc>");

// Site refresh: hero filmstrip.
import { filmstripHtml } from "./cards.mjs";
has("filmstrip: links and alt", filmstripHtml([{ id: "x", name: "X Pack", thumb: { path: "thumbs/x.webp", width: 640, height: 400 } }], { root: "./" }), '<a href="./entry/x/"><img src="./thumbs/x.webp" width="640" height="400" alt="X Pack" loading="eager"');
eq("filmstrip: empty when nothing to show", filmstripHtml([], { root: "" }), "");
await section("block at line 1330", async () => {
  const nine = Array.from({ length: 9 }, (_, i) => ({ id: `e${i}`, name: `E${i}`, thumb: { path: `thumbs/e${i}.webp`, width: 640, height: 400 } }));
  const strip = filmstripHtml(nine, { root: "" });
  eq("filmstrip: first three eager, rest lazy", `${(strip.match(/loading="eager"/g) || []).length}/${(strip.match(/loading="lazy"/g) || []).length}`, "3/6");
  has("filmstrip: labeled list", strip, '<ul class="filmstrip" aria-label="A few of the assets inside">');
});

// Site refresh: entry page strip and actions; stack picks as cards.
await section("block at line 1338", async () => {
  const siteR = { title: "T", tagline: "t", siteUrl: "https://s/", repo: "https://r" };
  const common = { leadHtml: "<p>l</p>", restHtml: "<p>r</p>", deprecatedReasonHtml: null, prev: null, next: null, site: siteR, categoryLabel: "3D", stamp: "2026-10-23", total: 1, hasCard: false, now: 0 };
  const html = entryPageHtml({ ...common, entry: { ...cardBase, thumb: { path: "thumbs/x.webp", width: 640, height: 400 }, publisher: "Kenney" } });
  has("entry page: strip image", html, '<img class="entry-thumb-img" src="../../thumbs/x.webp"');
  has("entry page: strip capped at twice its width", html, '<figure class="entry-strip" style="--thumb-max:');
  has("entry page: strip image loads first", html, 'loading="eager" fetchpriority="high"');
  has("entry page: credit line", html, '<figcaption class="entry-credit">Preview image from Kenney, shown under CC0. <a href="../../guide/for-publishers/#preview-images">About previews</a></figcaption>');
  has("entry page: one primary action", html, '<p class="page-actions">\n        <a class="btn" href="https://x.itch.io/p"');
  has("entry page: secondary links row", html, '<p class="page-links">');
  eq("entry page: the source is the only primary button", (html.match(/class="btn"/g) || []).length, 2);
  has("entry page: shortlist toggle beside it", html, 'class="btn-ghost shortlist-toggle" data-shortlist="x"');
  has("entry page: copy link waits for the script", html, '<button type="button" class="btn-ghost" id="copy-page-link" hidden>Copy link</button>');
  has("entry page: facts and actions in the aside", html, '<aside class="entry-aside" aria-label="License and actions">');
  has("entry page: links its JSON record", html, '<link rel="alternate" type="application/json" title="X Pack as JSON" href="index.json" />');
  has("entry page: JSON link for people too", html, '<a href="index.json" type="application/json">This entry as JSON</a>');
  has("entry page: footer credit line", html, "Preview images belong to their publishers and are shown under each entry's license.");
  eq("entry page: no strip without thumb", entryPageHtml({ ...common, entry: cardBase }).includes("entry-strip"), false);
  eq("entry page: page checks pass with strip", checkPage(html, { file: "entry/x/index.html", kindOf: () => "file" }).join(), "");
});
await section("block at line 1354", async () => {
  const html = sp();
  has("stack page: pick renders as card", html, 'class="entry-card" data-view="cards"');
  has("stack page: pick need leads the card", html, '<p class="pick-need">Tiles</p>');
  has("stack page: pick reason trails the card", html, '<p class="pick-why">Why <em>a</em>.</p>');
  has("stack page: pick list is the card grid", html, '<ul class="pick-list entry-list">');
  has("stack page: footer credit line", html, "Preview images belong to their publishers and are shown under each entry's license.");
});

// Final review: heading levels never skip on category and stack pages.
has("cards: heading level option", groupHeadingHtml({ cat: "3d", label: "3D", count: 1, view: "cards", level: 2 }), '<h2 class="group-heading" id="group-3d"');
has("cards: title level option", entryCardHtml(cardBase, { root: "", repo: "https://r", now: 0, view: "cards", titleLevel: 3 }), '<h3><a class="entry-link" href="entry/x/"');
await section("block at line 1366", async () => {
  const html = categoryPageHtml({ cat: "3d", meta: { label: "3D", blurb: "b", view: "cards" }, entries: [cardBase], site: { title: "T", tagline: "t", siteUrl: "https://s/", repo: "https://r" }, stamp: "2026-10-23", total: 1, hasCard: false, now: 0 });
  has("category page: group heading is h2 under the h1", html, '<h2 class="group-heading"');
  has("category page: card titles are h3", html, '<h3><a class="entry-link"');
  eq("category page: no h4", html.includes("<h4"), false);
});
await section("block at line 1372", async () => {
  const html = sp();
  has("stack page: card titles are h3 under the section h2", html, '<h3><a class="entry-link"');
  eq("stack page: no h4", html.includes("<h4"), false);
});

eq("search: q from the URL is capped", readState(`?q=${"a".repeat(5000)}`, { q: "" }, {}).q.length, MAX_QUERY);

/* modulepreload lists match the import graph ---------------------------- */
await section("modulepreload lists match the import graph", async () => {
  const { PAGE_MODULES } = await import("./shared.mjs");
  const libDir = new URL("./", import.meta.url);
  const publicDir = new URL("../public/", import.meta.url);
  // dist name -> source file (build.mjs copies these four from site/lib).
  const { BROWSER_MODULES: fromLib } = await import("./shared.mjs");
  const src = (name) => nodeFs.readFileSync(fromLib[name] ? new URL(fromLib[name], libDir) : new URL(name, publicDir), "utf8");
  const importsOf = (name) => [...src(name).matchAll(/^import[^;]*?from "\.\/([^"]+)";/gm)].map((m) => m[1]);
  const closure = (roots) => {
    const seen = new Set();
    const walk = (n) => { if (seen.has(n)) return; seen.add(n); importsOf(n).forEach(walk); };
    roots.forEach(walk);
    return [...seen].sort();
  };
  const roots = { home: ["app.js", "shortlist.js"], entry: ["shortlist.js"], category: ["category.js", "shortlist.js"], notFound: ["not-found.js"] };
  for (const [page, list] of Object.entries(roots)) {
    eq(`modulepreload: ${page} list matches its imports`, [...PAGE_MODULES[page]].sort().join(","), closure(list).join(","));
  }
  has("modulepreload: head emits the links", baseHeadHtml({ site: { siteUrl: "https://s/", title: "T", tagline: "x" }, title: "T", description: "d", url: "https://s/", root: "../../", modules: ["a.js"] }), '<link rel="modulepreload" href="../../a.js" />');
});

/* entry links read as names; thumbnails size honestly ------------------- */
await section("entry links read as names; thumbnails size honestly", async () => {
  const r = makeLinkResolver({ entryPath: "catalog/2d/a.md", idByPath: new Map([["catalog/2d/b.md", "b"]]), repo: "https://g/r", kindOf: () => null, nameById: new Map([["b", "Bee Pack"]]) });
  has("links: an id label becomes the entry name", renderInline("[b](b.md)", r), ">Bee Pack</a>");
  has("links: a written label is kept", renderInline("[the bee one](b.md)", r), ">the bee one</a>");
  const { thumbHtml: th } = await import("./cards.mjs");
  has("thumbs: small preview contained", th({ thumb: { path: "t/a.webp", width: 160, height: 120 } }), 'class="entry-thumb-img is-small"');
  lacks("thumbs: normal preview not marked small", th({ thumb: { path: "t/a.webp", width: 640, height: 400 } }), "is-small");
  has("thumbs: eager strip image", th({ thumb: { path: "t/a.webp", width: 640, height: 400 } }, "", undefined, { eager: true }), 'loading="eager" fetchpriority="high"');
});

/* structured data ---------------------------------------------------------- */
await section("structured data", async () => {
  const { jsonLd: ld } = await import("./entry-page.mjs");
  const { categoryJsonLd } = await import("./category-page.mjs");
  const s = { siteUrl: "https://s.test/site/", title: "T" };
  const e = { id: "a", name: "A", url: "https://a/", category: "3d", license: "CC0", thumb: { path: "thumbs/a.webp", width: 640, height: 400 } };
  const page = ld(e, s, { categoryLabel: "3D" });
  eq("json-ld: image is absolute", page.mainEntity.image.url, "https://s.test/site/thumbs/a.webp");
  eq("json-ld: breadcrumb has three steps", page.breadcrumb.itemListElement.map((x) => x.name).join(">"), "T>3D>A");
  const cat = categoryJsonLd({ cat: "3d", label: "3D", description: "d", entries: [e], site: s });
  eq("json-ld: category is a CollectionPage", cat["@type"], "CollectionPage");
  eq("json-ld: category lists its entries", cat.mainEntity.itemListElement[0].url, "https://s.test/site/entry/a/");
});

/* guide renderer ---------------------------------------------------------- */
await section("guide renderer", async () => {
  const { renderGuide, headingSlug } = await import("./guide-render.mjs");
  const pass = (h) => ({ href: h, external: false });
  const g = renderGuide("# Title\n\nIntro **bold**.\n\n## CC-BY & friends\n\n| A | B |\n| --- | --- |\n| `x|y` | two |\n\n> quoted\n\n1. one\n2. two\n\n```sh\necho **hi**\n```\n", { file: "g.md", resolveLink: pass });
  eq("guide: title comes from the h1", g.title, "Title");
  eq("guide: first paragraph", g.firstParagraph, "Intro **bold**.");
  has("guide: heading id matches GitHub", g.html, '<h2 id="cc-by--friends">');
  has("guide: a kept anchor line is passed through", renderGuide('# T\n\n<a id="old-name"></a>\n\n## New name\n', { file: "docs/x.md", resolve: (h) => ({ href: h }) }).html, '<a id="old-name"></a>');
  eq("guide: slug helper", headingSlug("License of contributions"), "license-of-contributions");
  has("guide: table header", g.html, '<th scope="col">A</th>');
  has("guide: pipe inside code stays in its cell", g.html, "<td><code>x|y</code></td>");
  has("guide: blockquote", g.html, "<blockquote><p>quoted</p></blockquote>");
  has("guide: ordered list", g.html, "<ol><li>one</li><li>two</li></ol>");
  has("guide: code fence escaped", g.html, '<pre class="guide-code" data-lang="sh"><code>echo **hi**</code></pre>');
  let threw = "";
  try { renderGuide("# T\n\n![x](a.png)\n", { file: "g.md", resolveLink: pass }); } catch (e) { threw = e.message; }
  has("guide: images refused", threw, "g.md:3: an image is not supported");
  const gr = (md) => renderGuide(`# T\n\n${md}`, { file: "g.md", resolveLink: pass }).html;
  has("guide: an ordered list keeps its start number", gr("3. third\n4. fourth\n"), '<ol start="3"><li>third</li><li>fourth</li></ol>');
  has("guide: a loose ordered list stays one list", gr("1. a\n\n2. b\n"), "<ol><li>a</li><li>b</li></ol>");
  has("guide: a loose bullet list stays one list", gr("- a\n\n- b\n\nAfter.\n"), "<ul><li>a</li><li>b</li></ul>\n<p>After.</p>");
  has("guide: a paragraph between lists splits them", gr("1. a\n\nText.\n\n2. b\n"), '<ol start="2"><li>b</li></ol>');
  has("guide: --- is a thematic break", gr("Para.\n\n---\n\nNext.\n"), "<p>Para.</p>\n<hr />\n<p>Next.</p>");
  has("guide: *** is a thematic break", gr("***\n"), "<hr />");
  throws("guide: --- under text (a setext heading) fails", () => gr("Para\n---\n"), "a setext heading underline");
  throws("guide: === under text (a setext heading) fails", () => gr("Para\n===\n"), "a setext heading underline");
  has("guide: ~~~ fences render as code", gr("~~~js\nlet a = **1**;\n~~~\n"), '<pre class="guide-code" data-lang="js"><code>let a = **1**;</code></pre>');
  has("guide: a ``` line inside a ~~~ fence is literal", gr("~~~\n```\n~~~\n"), "<code>```</code>");
  throws("guide: a fence indented under a list item fails", () => gr("1. step\n   ```sh\n   x\n   ```\n"), "an indented code fence");
  throws("guide: a fence after a blank line under a list item fails", () => gr("- step\n\n  ```\n  x\n  ```\n"), "an indented code fence");
  has("guide: ## Content does not take the template's id", gr("## Content\n"), '<h2 id="content-1">Content</h2>');
  has("guide: a second ## Content continues the count", gr("## Content\n\n## Content\n"), '<h2 id="content-2">Content</h2>');
});

/* new-entry --from-issue (scaffold.mjs) ------------------------------------ */
await section("new-entry --from-issue (scaffold.mjs)", async () => {
  const { parseIssueForm, entryFromIssue } = await import("./scaffold.mjs");
  const { checkKnownKeys, checkEntryBasics } = await import("../checks.mjs");
  const template = nodeFs.readFileSync(new URL("../../catalog/TEMPLATE.md", import.meta.url), "utf8");
  const vocab = JSON.parse(nodeFs.readFileSync(new URL("../license-vocabulary.json", import.meta.url), "utf8"));
  const body = [
    "### Name", "", 'Sound "Pack" One', "",
    "### Publisher URL", "", "https://sounds.example/pack", "",
    "### Category", "", "audio", "",
    "### License as stated on the live page", "", "CC-BY-4.0", "",
    "### License quote and date", "", 'Live license page (2026-10-30): "Use it in games, credit Sound Co."', "",
    "### Commercial / game use", "", "Explicitly allowed", "",
    "### Credit required?", "", "Yes", "",
    "### Credit line as the source words it", "", "Sounds by Sound Co.", "",
    "### Relationship to the source", "", "- [X] I publish or maintain this source (see CONTRIBUTING, \"Submitting your own source\")", "",
    "### Why it belongs", "", "_No response_", "",
  ].join("\n");
  const form = parseIssueForm(body);
  eq("issue form: a field by its label", form["Publisher URL"], "https://sounds.example/pack");
  eq("issue form: _No response_ is empty", form["Why it belongs"], "");
  const { text, warnings } = entryFromIssue(template, form, { id: "sound-pack-one", issue: 42, today: "2026-11-03", vocab });
  const parsed = parseFrontmatter(text);
  eq("from-issue: the draft parses", parsed.errors.join(" | "), "");
  const m = parsed.meta;
  eq("from-issue: name with quotes survives", m.name, 'Sound "Pack" One');
  eq("from-issue: license in the vocabulary is kept", m.license, "CC-BY-4.0");
  eq("from-issue: SPDX filled from the vocabulary", m.license_spdx, "CC-BY-4.0");
  eq("from-issue: commercial from the dropdown", m.commercial, true);
  eq("from-issue: credit from the dropdown", m.attribution_required, true);
  eq("from-issue: credit line", m.attribution_string, "Sounds by Sound Co.");
  eq("from-issue: verified is the quote's date", m.verified, "2026-10-30");
  eq("from-issue: always starts needs-review", m.status, "needs-review");
  eq("from-issue: no warnings for a clean form", warnings.length, 0);
  has("from-issue: the quote is the Evidence line", parsed.body, '- Reported in #42: Live license page (2026-10-30): "Use it in games, credit Sound Co."');
  has("from-issue: a publisher submission is noted", parsed.body, "Submitted by the publisher (#42).");
  eq("from-issue: no unknown keys", checkKnownKeys("d.md", m).length, 0);
  has("from-issue: validate fails until lists are filled", checkEntryBasics("catalog/audio/sound-pack-one.md", m, parsed.body, { stem: "sound-pack-one", dirName: "audio", categories: new Set(["audio"]), readmeText: "(sound-pack-one.md)", today: "2026-11-03" }).join(" "), "missing/empty: subcategories, tags");
  const odd = entryFromIssue(template, { ...form, "License as stated on the live page": "Royalty free!", "Commercial / game use": "maybe", "License quote and date": "no date here" }, { id: "x", issue: 7, today: "2026-11-03", vocab });
  const om = parseFrontmatter(odd.text).meta;
  eq("from-issue: an unknown license becomes unknown", om.license, "unknown");
  eq("from-issue: no SPDX for unknown", om.license_spdx, undefined);
  eq("from-issue: an unexpected dropdown answer is unknown", om.commercial, "unknown");
  eq("from-issue: no quote date means verified today", om.verified, "2026-11-03");
  eq("from-issue: both problems are warned about", odd.warnings.length, 2);
});

/* PR license-field summary (licence-diff.mjs) ------------------------------ */
await section("PR license-field summary (licence-diff.mjs)", async () => {
  const { licenseChanges, licenseDiffMarkdown, newestEvidenceLine } = await import("./licence-diff.mjs");
  const before = { id: "a", license: "CC-BY", commercial: true, attribution_required: true, status: "active", verified: "2026-01-01", tags: ["x"] };
  const after = { ...before, license: "CC0", attribution_required: false, verified: "2026-11-01", tags: ["y"] };
  const ch = licenseChanges(before, after);
  eq("license diff: only license fields, in order", ch.map((c) => c.field).join(","), "license,attribution_required,verified");
  eq("license diff: old and new values", `${ch[0].before}>${ch[0].after}`, "CC-BY>CC0");
  eq("license diff: booleans as text", ch[1].after, "false");
  eq("license diff: an added entry lists its set fields", licenseChanges(null, after).map((c) => c.field).join(","), "status,license,commercial,attribution_required,verified");
  eq("license diff: no change, no rows", licenseChanges(before, { ...before, tags: ["z"] }).length, 0);
  const body = "Intro (2027-01-01).\n\n## Evidence\n\n- Page (2026-01-01): \"old\"\n- [Release](https://x.example/2030-01-01) (2026-11-01): \"CC0\"\n\n## Notes\n\n- 2028-01-01 later note\n";
  eq("license diff: newest Evidence line, URL dates and other sections ignored", newestEvidenceLine(body), '- [Release](https://x.example/2030-01-01) (2026-11-01): "CC0"');
  eq("license diff: no Evidence section", newestEvidenceLine("Nothing."), null);
  const md = licenseDiffMarkdown([
    { file: "catalog/2d/a.md", change: "modified", fields: ch, evidence: "- quote with | pipe and `tick` (2026-11-01)" },
    { file: "catalog/2d/b.md", change: "modified", fields: [], evidence: null },
  ]);
  has("license diff: table counts changed entries only", md, "1 entry changed.");
  has("license diff: a row per field", md, "| `catalog/2d/a.md` | license | `CC-BY` | `CC0` |");
  has("license diff: pipes are escaped and backticks neutralized", md, "quote with \\| pipe and 'tick'");
  lacks("license diff: unchanged entries are left out", md, "b.md");
  has("license diff: nothing changed", licenseDiffMarkdown([]), "No license field changed");
});

/* closed vocabularies stay in step (#222) ----------------------------------- */
await section("closed vocabularies stay in step (#222)", async () => {
  const sh = await import("./shared.mjs");
  const ck = await import("../checks.mjs");
  const { PERSPECTIVE_SEARCH } = await import("./search.mjs");
  const cards = await import("./cards.mjs");
  const schema = JSON.parse(nodeFs.readFileSync(new URL("../data.schema.json", import.meta.url), "utf8"));
  const keys = (x) => [...(x instanceof Set ? x : Array.isArray(x) ? x : Object.keys(x))].sort().join("|");
  const props = schema.$defs.entryBase.properties;
  const perspective = keys(sh.PERSPECTIVES);
  eq("vocab: validate's perspectives are the shared ones", keys(ck.CAMERA_PERSPECTIVES), perspective);
  eq("vocab: every perspective has a card label", keys(sh.PERSPECTIVE_LABELS), perspective);
  eq("vocab: cards use the shared labels", keys(cards.PERSPECTIVE_LABELS), perspective);
  eq("vocab: every perspective is searchable", keys(PERSPECTIVE_SEARCH), perspective);
  eq("vocab: every perspective has a filter option", Object.values(sh.PERSPECTIVES).every((p) => p.label && p.search && p.option), true);
  const indexHtml = nodeFs.readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  lacks("vocab: no perspective option is written into index.html", indexHtml, '<option value="top_down"');
  eq("vocab: status values, notes and schema agree", [keys(ck.STATUS_VALUES), keys(props.status?.enum || [])].join(" / "), [keys(sh.STATUS_NOTES), keys(sh.STATUS_NOTES)].join(" / "));
  eq("vocab: maintenance values, notes and schema agree", [keys(ck.MAINTENANCE_VALUES), keys(props.maintenance?.enum || [])].join(" / "), [keys(sh.MAINTENANCE_NOTES), keys(sh.MAINTENANCE_NOTES)].join(" / "));
  eq("vocab: engine lock values, notes and labels agree", [keys(ck.ENGINE_LOCK_VALUES), keys(sh.ENGINE_LOCK_LABELS)].join(" / "), [keys(sh.ENGINE_LOCK_NOTES), keys(sh.ENGINE_LOCK_NOTES)].join(" / "));
  if (props.engine_lock?.enum) eq("vocab: engine lock schema agrees", keys(props.engine_lock.enum), keys(sh.ENGINE_LOCK_NOTES));
});

/* data.json schema (schema-check.mjs + site/data.schema.json) -------------- */
await section("data.json schema (schema-check.mjs + site/data.schema.json)", async () => {
  const { schemaErrors } = await import("./schema-check.mjs");
  // minLength (from #244): an empty list item in data.json is a schema error.
  has("schema: minLength refuses an empty string", schemaErrors({ type: "string", minLength: 1 }, "").join(), 'is shorter than 1');
  eq("schema: minLength accepts a long enough string", schemaErrors({ type: "string", minLength: 1 }, "a").length, 0);
  eq("schema: minLength counts characters, not UTF-16 units", schemaErrors({ type: "string", minLength: 2 }, "\u{1F600}").length, 1);
  const schema = JSON.parse(nodeFs.readFileSync(new URL("../data.schema.json", import.meta.url), "utf8"));
  const entry = {
    id: "a", name: "A", url: "https://a.example/", category: "2d", subcategories: ["x"], license: "CC0", commercial: true,
    attribution_required: false, formats: ["PNG"], tags: [], added: "2026-01-01", verified: "2026-01-02", status: "active",
    path: "catalog/2d/a.md", page: "entry/a/", summary: "", thumb: null, licenseFamily: "public-domain", attributionClass: "none", licenseRank: 0,
  };
  const payload = (over = {}) => ({
    generatedAt: "2026-11-03T00:00:00.000Z", version: "v2026.11.03",
    site: { title: "T", tagline: "t", repo: "r", siteUrl: "s" }, categories: { "2d": { label: "2D", view: "cards" } },
    guides: [{ id: "g", title: "G", path: "docs/g.md" }], featured: [{ ...entry, need: "x" }],
    stats: { total: 1, active: 1, needsReview: 0, perItem: 0, deprecated: 0, listed: 1, commercialOk: 1, commercialVaries: 0, categories: 1 },
    filters: { licenseFamilies: { cc0: "CC0" }, formatGroups: { image: { label: "Images", formats: ["PNG"] } } },
    entries: [entry], ...over,
  });
  const errs = (p) => schemaErrors(schema, p).join(" | ");
  eq("schema: a well-formed payload passes", errs(payload()), "");
  eq("schema: a thumb object passes", errs(payload({ entries: [{ ...entry, thumb: { path: "thumbs/a.webp", width: 640, height: 360, credit: "c" } }] })), "");
  const evidence = [{ date: "2026-01-02", source: "Live page", quote: '"CC0"', url: "https://a.example/" }, { text: "MIT badge" }];
  eq("schema: evidence items pass", errs(payload({ entries: [{ ...entry, evidence }] })), "");
  has("schema: a misspelled evidence key fails", errs(payload({ entries: [{ ...entry, evidence: [{ text: "x", when: "2026-01-02" }] }] })), 'unexpected key "when"');
  has("schema: a renamed field fails", errs(payload({ entries: [{ ...entry, licence: "CC0", license: undefined }] })), 'unexpected key "licence"');
  has("schema: a missing required field fails", errs(payload({ entries: [(({ summary, ...rest }) => rest)(entry)] })), 'missing required "summary"');
  has("schema: a retyped field fails", errs(payload({ entries: [{ ...entry, licenseRank: "0" }] })), "$.entries[0].licenseRank: expected integer, got string");
  has("schema: an unknown status fails", errs(payload({ entries: [{ ...entry, status: "retired" }] })), '"retired" is not one of');
  has("schema: commercial outside its values fails", errs(payload({ entries: [{ ...entry, commercial: "yes" }] })), "$.entries[0].commercial");
  has("schema: need is not an entry field", errs(payload({ entries: [{ ...entry, need: "x" }] })), 'unexpected key "need"');
  has("schema: a bad id pattern fails", errs(payload({ entries: [{ ...entry, id: "Bad_ID" }] })), "does not match");
  has("schema: a new top-level key fails", errs(payload({ extra: 1 })), 'unexpected key "extra"');
  has("schema: a negative stat fails", errs(payload({ stats: { ...payload().stats, total: -1 } })), "is below 0");
  throws("schema: an unsupported keyword is refused, not ignored", () => schemaErrors({ type: "string", maxLength: 3 }, "abcd"), 'unsupported keyword "maxLength"');
});

/* catalog ordering, grouping and chip counts (search.mjs, used by app.js) -- */
await section("catalog ordering, grouping and chip counts (search.mjs, used by app.js)", async () => {
  const { computeResults, sorterFor, shouldGroup, engineRank, SORTS } = await import("./search.mjs");
  const E = [
    { id: "a", name: "Alpha", category: "2d", license: "CC0", licenseRank: 0, verified: "2026-01-01", added: "2026-01-05", tags: ["godot"] },
    { id: "b", name: "Bravo", category: "2d", license: "MIT", licenseRank: 1, verified: null, added: "2026-02-01", tags: [] },
    { id: "c", name: "Charlie", category: "audio", license: "CC-BY", licenseRank: 2, verified: "2026-03-01", added: null, tags: [] },
    { id: "d", name: "Delta", category: "audio", license: "custom", verified: "2026-02-01", added: "2026-01-01", tags: [], engine_lock: "unreal" },
  ];
  const ids = (list) => list.map((e) => e.id).join("");
  const run = (state, { passes = () => true, score = () => 1, hasQuery = false } = {}) =>
    computeResults(E, { sort: "name", category: "all", engine: "any", ...state }, { passes, score, hasQuery });

  eq("order: name sort is alphabetical", ids(run({}).list), "abcd");
  eq("order: name sort is not ranked without a query", run({}).ranked, false);
  const scores = { a: 1, b: 5, c: 5, d: 0 };
  const searched = run({}, { score: (e) => scores[e.id], hasQuery: true });
  eq("order: a search ranks by score, ties by name, and drops non-matches", ids(searched.list), "bca");
  eq("order: a search under the name sort is ranked", searched.ranked, true);
  eq("order: a search under another sort keeps that sort", ids(run({ sort: "verified" }, { score: (e) => scores[e.id], hasQuery: true }).list), "cab");
  eq("order: license sort puts unknown rank last", ids(run({ sort: "license" }).list), "abcd");
  eq("order: verified sort is newest first, undated last", ids(run({ sort: "verified" }).list), "cdab");
  eq("order: added sort is newest first, undated last", ids(run({ sort: "added" }).list), "badc");
  eq("order: unknown sort falls back to name", ids([...E].sort(sorterFor({ sort: "nope", engine: "any" }))), "abcd");
  eq("order: engine=godot puts godot-tagged entries first", ids([...E].sort(sorterFor({ sort: "verified", engine: "godot" }))), "acdb");
  eq("order: engine=unreal puts engine-locked entries first", ids([...E].sort(sorterFor({ sort: "name", engine: "unreal" }))), "dabc");
  eq("order: engineRank with an unknown engine is 0", engineRank(E[0], "pico-8"), 0);
  eq("order: a ranked search breaks score ties by engine", ids(run({ engine: "unreal" }, { score: (e) => (e.id === "b" ? 0 : 1), hasQuery: true }).list), "dac");
  eq("order: SORTS.name ties nothing", SORTS.name(E[0], E[0]), 0);

  const filtered = run({ category: "audio" }, { passes: (e) => e.id !== "d" });
  eq("counts: the category filter narrows the list", ids(filtered.list), "c");
  eq("counts: chip counts ignore the category filter", `${filtered.counts.get("2d")}/${filtered.counts.get("audio")}`, "2/1");
  eq("counts: chip counts apply the other filters", filtered.total, 3);
  eq("group: grouped under name sort and all categories", shouldGroup({ sort: "name", category: "all" }), true);
  eq("group: flat under another sort", shouldGroup({ sort: "verified", category: "all" }), false);
  eq("group: flat under a category filter", shouldGroup({ sort: "name", category: "2d" }), false);
});

/* added dates follow renames (added-dates.mjs) ----------------------------- */
await section("added dates follow renames (added-dates.mjs)", async () => {
  const { firstAddedFromLog, lateAddedDates } = await import("./added-dates.mjs");
  const log = [
    "\0" + "2026-07-19", "", "A\tcatalog/2d/a.md", "A\tcatalog/2d/b.md",
    "\0" + "2026-08-25", "", "R095\tcatalog/2d/a.md\tcatalog/tools/a.md", "A\tcatalog/2d/c.md",
    "\0" + "2026-09-26", "", "R100\tcatalog/tools/a.md\tcatalog/3d/a.md",
  ].join("\n");
  const first = firstAddedFromLog(log);
  eq("added: a renamed file keeps its first-add date through two moves", first.get("catalog/3d/a.md"), "2026-07-19");
  eq("added: a plain add", first.get("catalog/2d/c.md"), "2026-08-25");
  const errs = lateAddedDates([
    { rel: "catalog/3d/a.md", added: "2026-09-26" },
    { rel: "catalog/2d/b.md", added: "2026-07-18" },
    { rel: "catalog/2d/c.md", added: "2026-08-25" },
    { rel: "catalog/2d/new.md", added: "2026-11-01" },
  ], first);
  eq("added: a date reset by a move is caught", errs.length, 1);
  has("added: the message names the right date", errs[0], "set added: 2026-07-19");
  // #247: 2026-11-07T02:30Z is the evening of 11-06 in the Americas; the UTC day counts.
  const utc = firstAddedFromLog(["\0" + String(Date.UTC(2026, 10, 7, 2, 30) / 1000), "", "A\tcatalog/2d/late.md"].join("\n"));
  eq("added: a timestamp header is read as a UTC day", utc.get("catalog/2d/late.md"), "2026-11-07");
  eq("added: a UTC added date on an evening commit passes", lateAddedDates([{ rel: "catalog/2d/late.md", added: "2026-11-07" }], utc).length, 0);
  eq("added: one day after first commit's UTC date passes for contributors east of UTC", lateAddedDates([{ rel: "catalog/2d/late.md", added: "2026-11-08" }], utc).length, 0);
  eq("added: two days after first commit's UTC date fails", lateAddedDates([{ rel: "catalog/2d/late.md", added: "2026-11-09" }], utc).length, 1);
});

/* engine scope and limits on entry pages (#173) --------------------------- */
await section("engine scope and limits on entry pages (#173)", async () => {
  const { engineScope } = await import("./entry-page.mjs");
  const { seoDescription } = await import("./shared.mjs");
  const base = { license: "MIT", commercial: true, attribution_required: false, summary: "A thing." };
  eq("scope: an Unreal project is made for Unreal", engineScope({ delivery: ["unreal-project"] }), "Unreal Engine");
  eq("scope: a Godot addon is made for Godot", engineScope({ formats: ["PNG"], delivery: ["godot-addon"] }), "Godot");
  eq("scope: a portable pack has none", engineScope({ formats: ["WAV", "Godot"] }), null);
  eq("scope: a two-engine pack has none", engineScope({ formats: ["Unity", "Unreal"] }), null);
  has("seo: the scope leads the description", seoDescription(base, undefined, { scope: "Godot" }), "no credit needed. For Godot only. A thing.");
  has("seo: limits lead the description", seoDescription({ ...base, limits: "No redistribution" }), "no credit needed. No redistribution. A thing.");
  has("seo: an engine lock reads as its badge", seoDescription({ ...base, engine_lock: "unreal" }), "no credit needed. UE only.");
  eq("seo: no scope, no limits, unchanged", seoDescription(base), "MIT, commercial use OK, no credit needed. A thing.");
  // #286: a long first sentence is clipped, not dropped at the lead's full stop.
  const long = { ...base, summary: "Behavior tree addon for Godot 4 that gives enemy and NPC logic a visible structure instead of a growing pile of state booleans. More." };
  const d = seoDescription(long, undefined, { scope: "Godot" });
  has("seo: a long summary keeps its start (#286)", d, "For Godot only. Behavior tree addon for Godot 4");
  eq("seo: a clipped summary ends in an ellipsis (#286)", d.endsWith("…"), true);
  eq("seo: a clipped summary still fits (#286)", d.length <= 155, true);
});

/* heading anchors: validator and guide renderer agree ---------------------- */
await section("heading anchors: validator and guide renderer agree", async () => {
  const { markdownAnchors } = await import("../checks.mjs");
  const { renderGuide } = await import("./guide-render.mjs");
  const md = "# Fonts\n\nIntro.\n\n## Fonts\n\nText.\n\n## Setup `npm` and [links](https://a.example/)\n\n```\n## not a heading\n```\n\n## Fonts\n\n### Q&A: what's new?\n";
  const r = renderGuide(md, { file: "g.md", resolveLink: (href) => ({ href, external: true }) });
  const ids = [r.titleId, ...[...r.html.matchAll(/<h\d id="([^"]+)"/g)].map((m) => m[1])];
  eq("anchors: renderer ids", ids.join(","), "fonts,fonts-1,setup-npm-and-links,fonts-2,qa-whats-new");
  eq("anchors: validator matches the renderer", [...markdownAnchors(md)].sort().join(","), [...ids].sort().join(","));
});

/* entry counts skip the same folders as build and validate ---------------- */
await section("entry counts skip the same folders as build and validate", async () => {
  const { countEntriesByCategory, listEntryFiles } = await import("./entry-files.mjs");
  const os = await import("node:os");
  const nodePath = await import("node:path");
  const root = nodeFs.mkdtempSync(nodePath.join(os.tmpdir(), "fgda-count-"));
  try {
    const put = (rel) => {
      nodeFs.mkdirSync(nodePath.dirname(nodePath.join(root, rel)), { recursive: true });
      nodeFs.writeFileSync(nodePath.join(root, rel), "x");
    };
    ["2d/a.md", "2d/README.md", "2d/sub/b.md", "audio/c.md", "_scratch/x.md", "_scratch/y.md", ".hidden/z.md", "README.md", "TEMPLATE.md"].forEach(put);
    const { counts, total } = countEntriesByCategory(root);
    eq("counts: per category, nested files included", Object.entries(counts).sort().map(([k, n]) => `${k}=${n}`).join(","), "2d=2,audio=1");
    eq("counts: total skips _scratch and hidden folders", total, 3);
    eq("counts: total matches the entry list build and validate use", total, listEntryFiles(root).length);
    nodeFs.writeFileSync(nodePath.join(root, "audio/old.md"), "---\nid: old\nstatus: deprecated # moved\n---\n\nGone.\n");
    nodeFs.writeFileSync(nodePath.join(root, "audio/body.md"), "---\nid: body\nstatus: active\n---\n\nstatus: deprecated\n");
    const listed = countEntriesByCategory(root);
    eq("counts: a deprecated entry is not listed", listed.counts.audio, 2);
    eq("counts: total is listed entries only", listed.total, 4);
    eq("counts: files and deprecated are reported", `${listed.files}/${listed.deprecated}`, "5/1");
    // #221: a BOM'd deprecated entry is deprecated here too, as parseFrontmatter reads it.
    nodeFs.writeFileSync(nodePath.join(root, "audio/bom.md"), "﻿---\nid: bom\nstatus: deprecated\n---\n\nGone.\n");
    eq("counts: a BOM'd deprecated entry is not listed", countEntriesByCategory(root).counts.audio, 2);
    const { isDeprecated, isEntryPath, readCatalog, usableRecord } = await import("./entry-files.mjs");
    eq("isDeprecated agrees with parseFrontmatter on a BOM", isDeprecated("﻿---\nid: a\nstatus: deprecated\n---\nx"), true);
    eq("isDeprecated: a quoted status", isDeprecated('---\nid: a\nstatus: "deprecated"\n---\nx'), true);
    eq("isDeprecated: active is not", isDeprecated("---\nid: a\nstatus: active\n---\nx"), false);
    // One entry-path rule for the walker and pr-diff.
    eq("entry path: a nested entry", isEntryPath("2d/sub/a.md"), true);
    eq("entry path: index and template are not", [isEntryPath("2d/README.md"), isEntryPath("TEMPLATE.md")].join(), "false,false");
    eq("entry path: underscore and dot folders are not", [isEntryPath("_scratch/a.md"), isEntryPath("2d/_wip/a.md"), isEntryPath(".hidden/a.md")].join(), "false,false,false");
    eq("entry path: windows separators", isEntryPath("2d\\_wip\\a.md"), false);
    eq("entry path: not markdown", isEntryPath("2d/a.txt"), false);
    // The shared reader parses once; usableRecord names the usual filter.
    nodeFs.writeFileSync(nodePath.join(root, "audio/wrong-name.md"), "---\nid: other\nstatus: active\n---\n\nx\n");
    const recs = new Map(readCatalog(root, { root }).map((r) => [r.rel, r]));
    eq("readCatalog: rel is relative to root with /", recs.has("audio/bom.md"), true);
    eq("readCatalog: a BOM'd file parses", recs.get("audio/bom.md").parsed.meta.status, "deprecated");
    eq("readCatalog: no frontmatter gives null", recs.get("2d/a.md").parsed, null);
    eq("usableRecord: a clean entry", usableRecord(recs.get("audio/old.md")), true);
    eq("usableRecord: an id that does not match its file", usableRecord(recs.get("audio/wrong-name.md")), false);
    eq("usableRecord: no frontmatter", usableRecord(recs.get("2d/a.md")), false);
  } finally {
    nodeFs.rmSync(root, { recursive: true, force: true });
  }
});

/* local preview server ---------------------------------------------------- */
await section("local preview server", async () => {
  const { resolveRequest } = await import("../serve.mjs");
  const os = await import("node:os");
  const nodePath = await import("node:path");
  const root = nodeFs.mkdtempSync(nodePath.join(os.tmpdir(), "fgda-serve-"));
  try {
    nodeFs.mkdirSync(nodePath.join(root, "entry", "a"), { recursive: true });
    nodeFs.writeFileSync(nodePath.join(root, "index.html"), "home");
    nodeFs.writeFileSync(nodePath.join(root, "entry", "a", "index.html"), "a");
    nodeFs.writeFileSync(nodePath.join(root, "data.json"), "{}");
    eq("serve: / is index.html", resolveRequest(root, "/"), nodePath.join(root, "index.html"));
    eq("serve: a directory serves its index", resolveRequest(root, "/entry/a/"), nodePath.join(root, "entry", "a", "index.html"));
    eq("serve: query strings are ignored", resolveRequest(root, "/data.json?v=1"), nodePath.join(root, "data.json"));
    eq("serve: missing file", resolveRequest(root, "/nope.html"), null);
    eq("serve: directory without an index", resolveRequest(root, "/entry/"), null);
    eq("serve: dot-dot cannot escape", resolveRequest(root, "/../../etc/passwd"), null);
    eq("serve: encoded dot-dot cannot escape", resolveRequest(root, "/%2e%2e/%2e%2e/secret"), null);
    eq("serve: backslash dot-dot cannot escape", resolveRequest(root, "/..%5c..%5csecret"), null);
    eq("serve: a NUL byte is refused", resolveRequest(root, "/index.html%00.txt"), null);
    eq("serve: bad percent-encoding is refused", resolveRequest(root, "/%E0%A4%A"), null);
    // #231: a directory URL without its slash redirects, as on Pages.
    const { slashRedirect } = await import("../serve.mjs");
    eq("serve: a directory without its slash redirects", slashRedirect(root, "/entry/a"), "/entry/a/");
    eq("serve: the redirect keeps the query", slashRedirect(root, "/entry/a?q=1#x"), "/entry/a/?q=1#x");
    eq("serve: a slash URL does not redirect", slashRedirect(root, "/entry/a/"), null);
    eq("serve: a file does not redirect", slashRedirect(root, "/data.json"), null);
    eq("serve: index.html itself does not redirect", slashRedirect(root, "/entry/a/index.html"), null);
    eq("serve: a missing path does not redirect", slashRedirect(root, "/nope"), null);
    eq("serve: a protocol-relative path never redirects", slashRedirect(root, "//entry/a"), null);
    for (const url of ["/\\evil.example/../entry/a", "/\\/evil.example/../../entry/a", "/\t/evil.example/../../entry/a"]) {
      eq(`serve: ${JSON.stringify(url)} never redirects to another host`, slashRedirect(root, url), null);
    }
    // A link inside root that points outside it serves nothing (a junction
    // needs no privilege on Windows; elsewhere it is a plain dir symlink).
    const outside = nodeFs.mkdtempSync(nodePath.join(os.tmpdir(), "fgda-outside-"));
    try {
      nodeFs.writeFileSync(nodePath.join(outside, "secret.txt"), "s");
      nodeFs.writeFileSync(nodePath.join(outside, "index.html"), "s");
      nodeFs.symlinkSync(outside, nodePath.join(root, "leak"), "junction");
      eq("serve: a file through a link out of root is refused", resolveRequest(root, "/leak/secret.txt"), null);
      eq("serve: a directory index through a link out of root is refused", resolveRequest(root, "/leak/"), null);
    } finally {
      nodeFs.rmSync(nodePath.join(root, "leak"), { force: true, recursive: false });
      nodeFs.rmSync(outside, { recursive: true, force: true });
    }
  } finally {
    nodeFs.rmSync(root, { recursive: true, force: true });
  }
});

/* shared page chrome ------------------------------------------------------ */
await section("shared page chrome", async () => {
  const { siteHeaderHtml, siteFooterHtml, PREVIEW_CREDIT_LINE: credit } = await import("./shared.mjs");
  const deep = siteHeaderHtml({ root: "../../", repo: "https://github.com/o/r" });
  for (const a of ["#stacks", "#guides", "guide/data/"]) has(`chrome: header links ${a} at depth 2`, deep, `href="../../${a}"`);
  has("chrome: header search opens the catalog at depth 2", deep, 'action="../../#catalog" method="get"');
  lacks("chrome: only the homepage search drives the catalog in place", deep, 'id="search"');
  has("chrome: homepage header carries the catalog search", siteHeaderHtml({ root: "", repo: "x", total: 9 }), '<input id="search" name="q"');
  has("chrome: placeholder counts the sources", siteHeaderHtml({ root: "", repo: "x", total: 9 }), 'placeholder="Search 9 sources…"');
  has("chrome: shortlist link waits for a shortlist", siteHeaderHtml({ root: "../../", repo: "x" }), '<a class="nav-shortlist" href="../../#shortlist" hidden>');
  has("chrome: header brand at depth 2", deep, '<a class="brand" href="../../">');
  has("chrome: header repo link", deep, 'href="https://github.com/o/r" rel="noopener noreferrer"');
  has("chrome: header brand at depth 1", siteHeaderHtml({ root: "../", repo: "x" }), '<a class="brand" href="../">');
  has("chrome: header escapes the repo url", siteHeaderHtml({ root: "../", repo: 'x"y' }), 'href="x&quot;y"');
  const foot = siteFooterHtml({ root: "../../", stamp: "2026-11-03", total: 7 });
  for (const href of ["freshness/", "data.json", "catalog.csv", "feed.xml", "guide/data/"]) has(`chrome: footer links ${href}`, foot, `href="../../${href}"`);
  has("chrome: footer carries the preview credit", foot, credit);
  has("chrome: footer stamp", foot, "Built 2026-11-03 from 7 listed sources.");
  lacks("chrome: credit: false drops the preview credit", siteFooterHtml({ root: "../../", stamp: "s", total: 1, credit: false }), credit);
  const fresh = siteFooterHtml({ root: "../", stamp: "s", total: 1, current: "freshness" });
  lacks("chrome: the freshness page does not link to itself", fresh, "freshness/");
  has("chrome: the freshness page keeps the data links", fresh, 'href="../guide/data/"');
});

/* client scripts parse, and every named import exists --------------------- */
await section("client scripts parse, and every named import exists", async () => {
  const { execFileSync } = await import("node:child_process");
  const os = await import("node:os");
  const nodePath = await import("node:path");
  const publicDir = new URL("../public/", import.meta.url);
  // dist name -> source module in site/lib (build.mjs copies these out).
  const { BROWSER_MODULES: fromLib } = await import("./shared.mjs");
  const scripts = nodeFs.readdirSync(publicDir).filter((f) => f.endsWith(".js")).sort();
  const tmp = nodeFs.mkdtempSync(nodePath.join(os.tmpdir(), "fgda-client-"));
  const exportsOfPublic = (text) => {
    const names = new Set([...text.matchAll(/^export\s+(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]));
    for (const m of text.matchAll(/^export\s*\{([^}]*)\}/gm)) for (const part of m[1].split(",")) if (part.trim()) names.add(part.trim().split(/\s+as\s+/).pop());
    return names;
  };
  try {
    for (const name of scripts) {
      const text = nodeFs.readFileSync(new URL(name, publicDir), "utf8");
      // Parse as an ES module: node --check reads .js as CommonJS here, so check a .mjs copy.
      const copy = nodePath.join(tmp, name.replace(/\.js$/, ".mjs"));
      nodeFs.writeFileSync(copy, text);
      let parseError = "";
      try { execFileSync(process.execPath, ["--check", copy], { stdio: ["ignore", "ignore", "pipe"] }); } catch (e) { parseError = String(e.stderr || e.message).split(/\r?\n/).find((l) => /Error/.test(l)) || "parse failed"; }
      eq(`client: ${name} parses as a module`, parseError, "");
      for (const m of text.matchAll(/^import\s*\{([^}]*)\}\s*from\s*"\.\/([^"]+)";/gm)) {
        const target = m[2];
        let exported;
        if (fromLib[target]) exported = new Set(Object.keys(await import(`./${fromLib[target]}`)));
        else if (nodeFs.existsSync(new URL(target, publicDir))) exported = exportsOfPublic(nodeFs.readFileSync(new URL(target, publicDir), "utf8"));
        else { eq(`client: ${name} imports a file that exists (${target})`, false, true); continue; }
        for (const spec of m[1].split(",").map((s) => s.trim()).filter(Boolean)) {
          const imported = spec.split(/\s+as\s+/)[0];
          eq(`client: ${name} imports ${imported} from ${target}`, exported.has(imported), true);
        }
      }
    }
    eq("client: found the public scripts", scripts.length >= 5, true);
  } finally {
    nodeFs.rmSync(tmp, { recursive: true, force: true });
  }
});

/* safe-fetch -------------------------------------------------------------- */
await section("safe-fetch", async () => {
  const { isPrivateAddress, refusalFor, safeFetch } = await import("./safe-fetch.mjs");
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "::", "fd00::1", "fe80::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "not-an-ip",
    // IPv4 carried inside IPv6, cloud platform and reserved forms
    "::127.0.0.1", "::7f00:1", "::ffff:0:7f00:1", "64:ff9b::a9fe:a9fe", "64:ff9b::10.0.0.1", "64:ff9b:1::1", "2002:7f00:1::", "2002:a9fe:a9fe::1", "2001::1", "2001:db8::1", "fec0::1", "feff::1", "100::1", "168.63.129.16", "192.0.2.1", "203.0.113.9", "[::1]", "fe80::1%eth0"]) {
    eq(`safe-fetch: ${ip} is private`, isPrivateAddress(ip), true);
  }
  for (const ip of ["8.8.8.8", "172.32.0.1", "100.128.0.1", "2606:4700::1111", "::ffff:8.8.8.8", "::ffff:808:808", "64:ff9b::8.8.8.8", "2002:808:808::1", "2001:4860::8888", "192.0.1.1", "168.63.129.17"]) {
    eq(`safe-fetch: ${ip} is public`, isPrivateAddress(ip), false);
  }
  eq("safe-fetch: https public url allowed", refusalFor("https://example.com/a"), null);
  has("safe-fetch: http refused by default", refusalFor("http://example.com/"), "scheme http:");
  eq("safe-fetch: http allowed when asked", refusalFor("http://example.com/", { schemes: ["https:", "http:"] }), null);
  has("safe-fetch: ip literal refused", refusalFor("https://169.254.169.254/"), "private or an IP literal");
  has("safe-fetch: credentials refused", refusalFor("https://u:p@example.com/"), "credentials");

  // A fake network: DNS answers and responses by URL.
  const dns = { "public.example": "93.184.216.34", "rebind.example": "127.0.0.1", "hop.example": "93.184.216.35" };
  const lookup = async (host) => {
    if (!dns[host]) throw Object.assign(new Error(`getaddrinfo ENOTFOUND ${host}`), { code: "ENOTFOUND" });
    return [{ address: dns[host], family: 4 }];
  };
  const routes = {
    "https://public.example/": { status: 200 },
    "https://public.example/to-meta": { status: 302, location: "http://169.254.169.254/latest/meta-data/" },
    "https://public.example/to-rebind": { status: 301, location: "https://rebind.example/" },
    "https://public.example/to-hop": { status: 302, location: "//hop.example/page" },
    "https://hop.example/page": { status: 200 },
    "https://public.example/loop": { status: 302, location: "/loop" },
  };
  const requested = [];
  const fetchImpl = async (url, init) => {
    requested.push(url);
    eq(`safe-fetch: ${url} requested with manual redirects`, init.redirect, "manual");
    const r = routes[url] || { status: 404 };
    return { status: r.status, ok: r.status < 300, headers: new Headers(r.location ? { location: r.location } : {}), body: null };
  };
  const opts = { lookup, fetchImpl, schemes: ["https:", "http:"] };
  const errOf = async (p) => { try { await p; return ""; } catch (e) { return `${e.message} ${e.cause?.code || ""}`; } };

  const ok = await safeFetch("https://public.example/", {}, opts);
  eq("safe-fetch: plain fetch returns the response", ok.response.status, 200);
  eq("safe-fetch: plain fetch final url", ok.finalUrl, "https://public.example/");
  const hopped = await safeFetch("https://public.example/to-hop", {}, opts);
  eq("safe-fetch: protocol-relative redirect followed", hopped.finalUrl, "https://hop.example/page");
  requested.length = 0;
  has("safe-fetch: redirect to metadata IP refused", await errOf(safeFetch("https://public.example/to-meta", {}, opts)), "private or an IP literal");
  eq("safe-fetch: metadata IP never requested", requested.includes("http://169.254.169.254/latest/meta-data/"), false);
  has("safe-fetch: name resolving to loopback refused", await errOf(safeFetch("https://public.example/to-rebind", {}, opts)), "resolves to a private address");
  eq("safe-fetch: loopback name never requested", requested.includes("https://rebind.example/"), false);
  has("safe-fetch: redirect loop capped", await errOf(safeFetch("https://public.example/loop", {}, { ...opts, maxRedirects: 3 })), "EREDIRECTS");
  has("safe-fetch: DNS failure keeps its code", await errOf(safeFetch("https://missing.example/", {}, opts)), "ENOTFOUND");
});

/* CI helper scripts (#237) ------------------------------------------------ */
await section("CI helper scripts (#237)", async () => {
  const { changedEntries, diffRows, licenseDiffMarkdown } = await import("./licence-diff.mjs");
  const z = ["A", "catalog/2d/new.md", "M", "catalog/2d/mod.md", "D", "catalog/audio/gone.md", "T", "catalog/3d/typed.md", "M", "catalog/2d/_draft.md", "M", "catalog/README.md", "A", "catalog/.hidden/x.md", "M", "catalog/2d/README.md", "M", "docs/other.md"].join("\0") + "\0";
  const ch = changedEntries(z);
  eq("pr-diff: A/M/D/T entry rows kept in order", ch.map((c) => `${c.status} ${c.file}`).join(", "), "A catalog/2d/new.md, M catalog/2d/mod.md, D catalog/audio/gone.md, T catalog/3d/typed.md");
  eq("pr-diff: empty diff", changedEntries("").length, 0);
  const fmText = (lic) => `---\nid: x\nlicense: ${lic}\nstatus: active\n---\n\n## Evidence\n\n- Live page (2026-10-01): "ok"\n`;
  const reads = [];
  const rows = diffRows(ch, {
    before: (f) => (reads.push(`before ${f}`), fmText("CC0")),
    after: (f) => (reads.push(`after ${f}`), fmText(f.includes("mod") ? "MIT" : "CC0")),
  });
  eq("pr-diff: an added file has no base read", reads.includes("before catalog/2d/new.md"), false);
  eq("pr-diff: a removed file has no working read", reads.includes("after catalog/audio/gone.md"), false);
  eq("pr-diff: change labels", rows.map((r) => r.change).join(), "added,modified,removed,modified");
  eq("pr-diff: modified license is a field change", JSON.stringify(rows[1].fields[0]), '{"field":"license","before":"CC0","after":"MIT"}');
  eq("pr-diff: unchanged type change has no fields", rows[3].fields.length, 0);
  const { baseArg } = await import("../pr-diff.mjs");
  eq("pr-diff: a sha base is accepted", baseArg(["--base", "abc1234"]), "abc1234");
  eq("pr-diff: a ref name is refused (exit 2)", baseArg(["--base", "main"]), null);
  let missingBase = "";
  try { baseArg(["--base"]); } catch (e) { missingBase = e.message; }
  has("pr-diff: --base with no value is an error", missingBase, "--base");
  eq("pr-diff: no --base gives null", baseArg([]), null);
  let unknownFlag = "";
  try { baseArg(["--bsae", "abc1234"]); } catch (e) { unknownFlag = e.message; }
  has("pr-diff: a mistyped flag is an error", unknownFlag, "Unknown option '--bsae'");

  const one = licenseDiffMarkdown([{ file: "catalog/a.md", change: "added", fields: [{ field: "tags", before: null, after: "a, b" }], evidence: null }]);
  has("license diff: one entry", one, "1 entry changed.");
  has("license diff: added label", one, "`catalog/a.md` (added)");
  const two = licenseDiffMarkdown([
    { file: "catalog/a.md", change: "removed", fields: [{ field: "license", before: "a|b `c`", after: null }], evidence: "x" },
    { file: "catalog/b.md", change: "modified", fields: [{ field: "limits", before: null, after: "y".repeat(200) }], evidence: null },
  ]);
  has("license diff: two entries", two, "2 entries changed.");
  has("license diff: removed label", two, "`catalog/a.md` (removed)");
  has("license diff: pipe and backtick escaped", two, "`a\\|b 'c'`");
  has("license diff: long cell truncated to 160", two, `\`${"y".repeat(159)}…\``);
  const { licenseChanges } = await import("./licence-diff.mjs");
  eq("license diff: an array value is joined", licenseChanges({ license: ["MIT", "CC0"] }, {})[0]?.before, "MIT, CC0");

  const { sniffImage } = await import("./thumbs.mjs");
  const pad = (head) => Buffer.from([...head, ...Array(16).fill(0)]);
  eq("sniff: png", sniffImage(pad([0x89, 0x50, 0x4e, 0x47])), "png");
  eq("sniff: jpeg", sniffImage(pad([0xff, 0xd8, 0xff, 0xe0])), "jpeg");
  eq("sniff: gif", sniffImage(pad([0x47, 0x49, 0x46, 0x38])), "gif");
  eq("sniff: webp", sniffImage(Buffer.from("RIFF\0\0\0\0WEBPVP8 ", "latin1")), "webp");
  eq("sniff: riff wave is not an image", sniffImage(Buffer.from("RIFF\0\0\0\0WAVEfmt ", "latin1")), null);
  eq("sniff: under 12 bytes", sniffImage(Buffer.from([0x89, 0x50, 0x4e, 0x47])), null);

  const { fetchBytes, convertFailure } = await import("../thumbs.mjs");
  const png = pad([0x89, 0x50, 0x4e, 0x47]);
  const streamOf = (chunks) => new ReadableStream({ start(c) { for (const ch of chunks) c.enqueue(ch); c.close(); } });
  const serve = (headers, chunks) => ({
    lookup: async () => [{ address: "93.184.216.34", family: 4 }],
    fetchImpl: async () => ({ status: 200, ok: true, headers: new Headers(headers), body: streamOf(chunks) }),
  });
  const errOf = async (p) => { try { await p; return ""; } catch (e) { return e.message; } };
  eq("fetchBytes: a small image", (await fetchBytes("https://img.example/a.png", { fetchOptions: serve({}, [png]) })).length, png.length);
  has("fetchBytes: declared size over the cap", await errOf(fetchBytes("https://img.example/a.png", { maxBytes: 10, fetchOptions: serve({ "content-length": "999" }, [png]) })), "over the 10 limit");
  has("fetchBytes: a body past the cap with no header", await errOf(fetchBytes("https://img.example/a.png", { maxBytes: 30, fetchOptions: serve({}, [png, png]) })), "over the 30 byte limit");
  has("fetchBytes: a body past the cap with a lying header", await errOf(fetchBytes("https://img.example/a.png", { maxBytes: 30, fetchOptions: serve({ "content-length": "5" }, [png, png]) })), "over the 30 byte limit");
  has("fetchBytes: not an image", await errOf(fetchBytes("https://img.example/a.png", { fetchOptions: serve({}, [Buffer.from("<html>not an image</html>")]) })), "not a PNG, JPEG, GIF or WebP");
  has("fetchBytes: a private host is refused first", await errOf(fetchBytes("https://127.0.0.1/a.png", { fetchOptions: serve({}, [png]) })), "image URL refused");
  eq("convert failure: last stderr line", convertFailure({ stderr: Buffer.from("noise\nInvalid data found\n"), message: "Command failed" }), "convert failed: Invalid data found");
  eq("convert failure: no stderr", convertFailure(new Error("spawn ffmpeg ENOENT")), "convert failed: spawn ffmpeg ENOENT");
});

/* empty search: request links (#226); OpenSearch (#241) -------------------- */
await section("empty search: request links (#226); OpenSearch (#241)", async () => {
  const { gapIssueUrl } = await import("./search.mjs");
  const r = "https://github.com/o/r";
  eq("gap link: query in the title, encoded", gapIssueUrl(r, "pixel cars & trucks", ""), `${r}/issues/new?template=request-asset.yml&title=${encodeURIComponent("[gap] pixel cars & trucks")}`);
  has("gap link: category named", decodeURIComponent(gapIssueUrl(r, "cars", "2D")), "title=[gap] cars (in 2D)");
  has("gap link: no query, category only", decodeURIComponent(gapIssueUrl(r, "  ", "Audio")), "title=[gap] (in Audio)");
  has("gap link: whitespace collapsed and capped", decodeURIComponent(gapIssueUrl(r, `a\n\nb ${"x".repeat(300)}`, "")), `title=[gap] a b ${"x".repeat(96)}`);
  lacks("gap link: no raw spaces or ampersands in the query string", gapIssueUrl(r, "a & b c", "").split("title=")[1], " ");
  const indexHtml = nodeFs.readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  has("empty state links the request form", indexHtml, 'id="empty-request"');
  has("empty state links the new-source form", indexHtml, "template=new-source.yml");

  const { opensearchXml, opensearchLinkHtml } = await import("./shared.mjs");
  const os = opensearchXml({ siteUrl: "https://x.test/s/", title: "Free Game Dev Assets", tagline: "Free <assets>" });
  has("opensearch: query template uses q", os, 'template="https://x.test/s/?q={searchTerms}#catalog"');
  has("opensearch: short name cut at a word, 16 at most", os, "<ShortName>Free Game Dev</ShortName>");
  has("opensearch: text escaped", os, "Free &lt;assets&gt;");
  has("opensearch: homepage link", opensearchLinkHtml({ siteUrl: "https://x.test/s", title: "T" }), 'href="https://x.test/s/opensearch.xml"');
});

/* every known field reaches data.json or is excluded on purpose (#235) ------- */
await section("every known field reaches data.json or is excluded on purpose (#235)", async () => {
  const { CORE_FIELDS, OPTIONAL_FIELDS, NOT_EXPORTED, optionalFields } = await import("./entry-fields.mjs");
  const { KNOWN_KEYS, REQUIRED_KEYS } = await import("../checks.mjs");
  const optional = OPTIONAL_FIELDS.map((f) => f.key);
  const covered = [...CORE_FIELDS, ...optional, ...Object.keys(NOT_EXPORTED)];
  for (const key of KNOWN_KEYS) eq(`fields: ${key} is exported or excluded on purpose`, covered.includes(key), true);
  eq("fields: no field is listed twice", new Set(covered).size, covered.length);
  eq("fields: core fields are validate's required keys", [...CORE_FIELDS].sort().join(), [...REQUIRED_KEYS].sort().join());
  const schema = JSON.parse(nodeFs.readFileSync(new URL("../data.schema.json", import.meta.url), "utf8"));
  const props = Object.keys(schema.$defs.entryBase.properties);
  for (const key of [...CORE_FIELDS, ...optional]) eq(`fields: ${key} is in the data.json schema`, props.includes(key), true);
  const all = Object.fromEntries(optional.map((k) => [k, OPTIONAL_FIELDS.find((f) => f.key === k).type === "list" ? ["a"] : "v"]));
  eq("fields: optionalFields copies every optional field", Object.keys(optionalFields(all)).sort().join(), [...optional].sort().join());
  eq("fields: unset optional fields are left out", Object.keys(optionalFields({ publisher: "", hardware_tags: "x" })).length, 0);
  eq("fields: preview is not exported", "preview" in optionalFields({ preview: "none" }), false);
});

/* browser modules never import from node: (#236) -------------------------- */
await section("browser modules never import from node: (#236)", async () => {
  const { BROWSER_MODULES, PAGE_MODULES } = await import("./shared.mjs");
  const publicDir = new URL("../public/", import.meta.url);
  const sources = [
    ...Object.values(BROWSER_MODULES).map((f) => [`lib/${f}`, nodeFs.readFileSync(new URL(f, import.meta.url), "utf8")]),
    ...nodeFs.readdirSync(publicDir).filter((f) => f.endsWith(".js")).map((f) => [`public/${f}`, nodeFs.readFileSync(new URL(f, publicDir), "utf8")]),
  ];
  for (const [name, text] of sources) {
    lacks(`browser: ${name} imports nothing from node:`, text, 'from "node:');
    lacks(`browser: ${name} imports no lib file by its source name`, [...text.matchAll(/from "\.\/([^"]+)"/g)].map((m) => m[1]).filter((f) => f.endsWith(".mjs") && !(f in BROWSER_MODULES)).join(), ".mjs");
  }
  const served = new Set([...Object.keys(BROWSER_MODULES), ...nodeFs.readdirSync(publicDir)]);
  for (const [page, mods] of Object.entries(PAGE_MODULES)) for (const m of mods) eq(`browser: ${page} preloads ${m}, which is served`, served.has(m), true);
});

/* strict flags; the shortlist's esc copy (#236) --------------------------- */
await section("strict flags; the shortlist's esc copy (#236)", async () => {
  const { readArgs } = await import("./cli.mjs");
  const errOf = (f) => { try { f(); return ""; } catch (e) { return e.message; } };
  eq("cli: known flags read", readArgs(["--report", "r.md", "--clean"], { report: { type: "string" }, clean: { type: "boolean" } }).values.report, "r.md");
  has("cli: an unknown flag is refused", errOf(() => readArgs(["--reprot", "r.md"], { report: { type: "string" } })), "Unknown option '--reprot'");
  has("cli: a value flag with no value is refused", errOf(() => readArgs(["--report"], { report: { type: "string" } })), "argument missing");
  has("cli: positionals refused unless allowed", errOf(() => readArgs(["2d"], {})), "Unexpected argument");
  eq("cli: positionals when allowed", readArgs(["2d", "x"], {}, { positionals: true }).positionals.join(), "2d,x");
  const { thumbsOptions } = await import("../thumbs.mjs");
  const t = thumbsOptions(["--only", "a,b", "--limit", "3", "--dry-run"]);
  eq("thumbs flags: parsed", `${[...t.only].join()}|${t.limit}|${t.dryRun}|${t.force}`, "a,b|3|true|false");
  eq("thumbs flags: no limit is unlimited", thumbsOptions([]).limit, Infinity);
  has("thumbs flags: a limit must be a whole number", errOf(() => thumbsOptions(["--limit", "x"])), "--limit needs a whole number");
  has("thumbs flags: a limit needs a value", errOf(() => thumbsOptions(["--limit"])), "argument missing");

  const { esc } = await import("./shared.mjs");
  const { escapeHtml } = await import("./client-state.mjs");
  const sample = `<a href="x" title='y'>Tom & "Jerry"</a>`;
  eq("shortlist's escapeHtml matches shared esc", escapeHtml(sample), esc(sample));
});

/* lint: unused imports (#230) --------------------------------------------- */
await section("lint: unused imports (#230)", async () => {
  const { unusedImports, scriptFiles } = await import("../lint.mjs");
  eq("lint: a used import passes", unusedImports('import { a } from "./x.mjs";\na();\n').join(), "");
  eq("lint: an unused named import", unusedImports('import { a, b } from "./x.mjs";\na();\n').join(), "b");
  eq("lint: a renamed import is checked by its local name", unusedImports('import { a as z } from "./x.mjs";\na();\n').join(), "z");
  eq("lint: default and namespace imports", unusedImports('import fs from "node:fs";\nimport * as p from "node:path";\nfs.x();\n').join(), "p");
  eq("lint: a multi-line import", unusedImports('import {\n  a,\n  b,\n} from "./x.mjs";\nb();\n').join(), "a");
  eq("lint: a spread counts as a use", unusedImports('import { a } from "./x.mjs";\nf(...a);\n').join(), "");
  eq("lint: a property of the same name is not a use", unusedImports('import { a } from "./x.mjs";\nobj.a();\n').join(), "a");
  const listed = scriptFiles().map((f) => f.split(/[\\/]/).slice(-2).join("/"));
  eq("lint: browser scripts are listed", listed.includes("public/app.js"), true);
  eq("lint: dist is not", listed.some((f) => f.startsWith("dist/")), false);
});

/* one link reader for validate and the renderer (#254) --------------------- */
await section("one link reader for validate and the renderer (#254)", async () => {
  const { markdownLinks, MarkdownError } = await import("./markdown.mjs");
  const hrefs = (t) => [...markdownLinks(t)].map((l) => `${l.href}${l.plain ? "" : "!"}`).join();
  eq("links: balanced parens read whole", hrefs("[a](docs/a_(b).md)"), "docs/a_(b).md");
  eq("links: a title is not part of the href", hrefs('[a](x.md "t")'), "x.md!");
  eq("links: angle brackets are stripped", hrefs("[a](<x y.md>)"), "x y.md!");
  eq("links: an empty label is still a link", hrefs("[](x.md)"), "x.md!");
  eq("links: images are read too", hrefs("![i](p.png)"), "p.png!");
  eq("links: code spans and fences are skipped", hrefs("`[a](x.md)`\n```\n[b](y.md)\n```\n[c](z.md)"), "z.md");
  const r = (t) => renderInline(t, (href) => ({ href }));
  has("links: renderer and reader agree on balanced parens", r("[a](docs/a_(b).md)"), 'href="docs/a_(b).md"');
  for (const bad of ['[a](x.md "t")', "[a](<x y.md>)", "[](x.md)"]) {
    let threw = false;
    try { r(bad); } catch (e) { threw = e instanceof MarkdownError; }
    eq(`links: the renderer rejects ${bad}`, threw, true);
  }
});

/* coverage summary (#268) ------------------------------------------------- */
await section("coverage summary (#268)", async () => {
  const { functionCoverage } = await import("../coverage.mjs");
  const run = (count) => ({ url: "file:///x.mjs", functions: [
    { functionName: "", ranges: [{ startOffset: 0, endOffset: 30, count: 1 }] },
    { functionName: "f", ranges: [{ startOffset: 4, endOffset: 10, count }] },
    { functionName: "g", ranges: [{ startOffset: 12, endOffset: 20, count: 0 }] },
  ] });
  const cov = functionCoverage([run(0), run(2)], () => "a\nb\nc\n").get("file:///x.mjs");
  eq("coverage: the module body is not a function", cov.total, 2);
  eq("coverage: covered in either run counts", cov.uncovered.map((u) => u.name).join(), "g");
});

/* one listed rule (#257) ------------------------------------------------- */
await section("one listed rule (#257)", async () => {
  const { isListed } = await import("./shared.mjs");
  eq("listed: active", isListed({ status: "active" }), true);
  eq("listed: needs-review", isListed({ status: "needs-review" }), true);
  eq("listed: deprecated is not", isListed({ status: "deprecated" }), false);
});

/* reject branches and the guide page (#266) -------------------------------- */
await section("reject branches and the guide page (#266)", async () => {
  const { passesFilters, SORTS } = await import("./search.mjs");
  const open = { active: true, review: true, deprecated: true, commercialOnly: false, noAttr: false, perspective: "any", license: "any", engine: "any", format: "any" };
  eq("filters: a perspective mismatch is rejected", passesFilters({ status: "active", camera_perspective: "side" }, { ...open, perspective: "top-down" }), false);
  eq("filters: a license-family mismatch is rejected", passesFilters({ status: "active", licenseFamily: "cc0" }, { ...open, license: "cc-by" }), false);
  eq("filters: matching perspective and family pass", passesFilters({ status: "active", camera_perspective: "side", licenseFamily: "cc0" }, { ...open, perspective: "side", license: "cc0" }), true);
  const b = { name: "B", license: "CC0", licenseRank: 0, verified: "2026-10-01" };
  const a = { name: "A", license: "CC0", licenseRank: 0, verified: "2026-10-01" };
  eq("sorts: license ties break by name", [b, a].sort(SORTS.license).map((e) => e.name).join(), "A,B");
  eq("sorts: verified ties break by name", [b, a].sort(SORTS.verified).map((e) => e.name).join(), "A,B");

  const { isPrivateAddress, refusalFor } = await import("./safe-fetch.mjs");
  for (const ip of ["198.18.0.1", "198.19.255.255", "198.51.100.7", "::ffff:198.18.0.1"]) eq(`private: ${ip}`, isPrivateAddress(ip), true);
  eq("private: 198.20.0.1 is public", isPrivateAddress("198.20.0.1"), false);
  eq("refusal: not a URL", refusalFor("not a url"), "not a valid URL");

  const { schemaErrors } = await import("./schema-check.mjs");
  const throws = (fn) => { try { fn(); return ""; } catch (e) { return e.message; } };
  has("schema: a remote $ref is refused by name", throws(() => schemaErrors({ $ref: "http://x" }, 1)), "http://x");
  has("schema: a missing local $ref is named", throws(() => schemaErrors({ $ref: "#/$defs/y", $defs: {} }, 1)), "#/$defs/y");

  const { guidePageHtml } = await import("./guide-page.mjs");
  const site = { title: "Site", siteUrl: "https://x.test/s/", repo: "https://github.com/o/r" };
  const page = (over = {}) => guidePageHtml({
    guide: { id: "g", title: "A <&\"> guide", path: "docs/g.md" },
    rendered: { title: "A <&\"> guide", titleId: "a-guide", firstParagraph: "word ".repeat(80), html: "<p>x</p>" },
    site, stamp: "2026-11-06", total: 1, hasCard: false, modified: "2026-11-01", ...over,
  });
  const html = page();
  has("guide page: title escaped in <title>", html, "<title>A &lt;&amp;&quot;&gt; guide");
  has("guide page: title escaped in the breadcrumb", html, '<span aria-current="page">A &lt;&amp;&quot;&gt; guide</span>');
  has("guide page: title escaped in h1", html, '<h1 id="a-guide">A &lt;&amp;&quot;&gt; guide</h1>');
  has("guide page: dateModified from the last commit", html, '"dateModified":"2026-11-01"');
  eq("guide page: no modified date, no dateModified", page({ modified: null }).includes("dateModified"), false);
  const desc = html.match(/<meta name="description" content="([^"]*)"/)[1];
  eq("guide page: description clipped to 160", desc.length <= 160, true);
  has("guide page: edit link", html, 'href="https://github.com/o/r/blob/main/docs/g.md"');
  has("guide page: h1 without titleId has no id", page({ rendered: { title: "T", firstParagraph: "p", html: "" } }), "<h1>T</h1>");
  const { guideTocHtml } = await import("./guide-page.mjs");
  const three = '<h2 id="a">A</h2><p>x</p><h2 id="b">B <code>c</code></h2><h2 id="d">D &amp; E</h2>';
  has("guide toc: links each h2", guideTocHtml(three), '<li><a href="#b">B c</a></li>');
  has("guide toc: keeps entities", guideTocHtml(three), '<a href="#d">D &amp; E</a>');
  eq("guide toc: none under three headings", guideTocHtml('<h2 id="a">A</h2><h2 id="b">B</h2>'), "");
  has("guide page: toc beside a long guide", page({ rendered: { title: "T", firstParagraph: "p", html: three } }), '<nav class="guide-toc" aria-labelledby="toc-title">');

  const { plainText } = await import("./guide-render.mjs");
  eq("plainText: links and emphasis stripped", plainText("See **[the guide](a.md)** and `code`\n now"), "See the guide and code now");
});

/* incremental dist writer (#265) ------------------------------------------ */
await section("incremental dist writer (#265)", async () => {
  const { createDistWriter } = await import("./dist-writer.mjs");
  const fsm = (await import("node:fs")).default;
  const osm = (await import("node:os")).default;
  const pathm = (await import("node:path")).default;
  const dir = fsm.mkdtempSync(pathm.join(osm.tmpdir(), "fgda-dist-"));
  try {
    const first = createDistWriter(dir);
    first.writeOut("a/index.html", "hello");
    first.writeOut("b.txt", "same");
    eq("dist: first build writes both", first.writes(), 2);
    fsm.mkdirSync(pathm.join(dir, "old"), { recursive: true });
    fsm.writeFileSync(pathm.join(dir, "old", "x.html"), "stale");

    const second = createDistWriter(dir);
    second.writeOut("a/index.html", "hello");
    second.writeOut("b.txt", "diff"); // same size, other bytes
    eq("dist: unchanged bytes are not rewritten, changed ones are", second.writes(), 1);
    eq("dist: same-size change lands", fsm.readFileSync(pathm.join(dir, "b.txt"), "utf8"), "diff");
    second.pruneDist();
    eq("dist: a stale file is removed", fsm.existsSync(pathm.join(dir, "old", "x.html")), false);
    eq("dist: its empty directory is pruned", fsm.existsSync(pathm.join(dir, "old")), false);
    eq("dist: a directory holding a produced file stays", fsm.existsSync(pathm.join(dir, "a", "index.html")), true);
  } finally {
    fsm.rmSync(dir, { recursive: true, force: true });
  }
});

/* thumbs run planner and settler (#264) ----------------------------------- */
await section("thumbs run planner and settler (#264)", async () => {
  const { planRun, recordFailure, settleRun, orphanThumbs, reportMarkdown } = await import("../thumbs.mjs");
  const today = "2026-11-06";
  const opts = { force: false, dryRun: false, only: null, limit: Infinity, report: null };
  const entry = (id, over = {}) => ({ id, url: `https://pub.itch.io/${id}`, license: "CC0", status: "active", preview: undefined, ...over });
  const rec = (id, over = {}) => ({ source: `https://pub.itch.io/${id}`, image: `https://img/${id}.png`, fetched: "2026-10-01", hash: `h-${id}`, width: 1, height: 1, license: "CC0", ...over });
  const all = () => true;

  {
    const manifest = { thumbs: { a: rec("a"), gone: rec("gone") } };
    const plan = planRun({ entries: [entry("a", { license: "custom" })], manifest, fileExists: all, opts, today });
    eq("thumbs plan: a license changed to custom loses its record before any fetch", "a" in plan.thumbs, false);
    eq("thumbs plan: an entry no longer in the catalog is removed", plan.summary.removed.map((r) => r.id).sort().join(), "a,gone");
    const { changed } = settleRun({ manifest, thumbs: plan.thumbs, shared: plan.shared, pending: new Map(), summary: plan.summary });
    eq("thumbs plan: the removals count as changes", changed, 2);
    eq("thumbs plan: the custom entry is skipped by the gate", plan.summary.skipped[0].kind, "gate");
  }
  {
    const plan = planRun({ entries: [entry("a"), entry("b"), entry("c")], manifest: { thumbs: {} }, fileExists: all, opts: { ...opts, limit: 1 }, today });
    eq("thumbs plan: --limit 1 gives one todo", plan.todo.length, 1);
    eq("thumbs plan: the rest are skipped with kind limit", plan.summary.skipped.filter((s) => s.kind === "limit").length, 2);
  }
  {
    const plan = planRun({ entries: [entry("a")], manifest: { thumbs: { a: rec("a") } }, fileExists: () => false, opts, today });
    eq("thumbs plan: a fresh record with no file on disk is fetched again", plan.todo.length, 1);
  }
  {
    const summary = { failed: [], removed: [], bumped: [] };
    const thumbs = { a: rec("a"), old: rec("old", { fetched: "2025-01-01" }) };
    recordFailure({ thumbs, summary, entry: entry("a"), reason: "HTTP 500", today, countFailure: true });
    eq("thumbs failure: a fresh record has its failure count raised", thumbs.a.failures, 1);
    eq("thumbs failure: the bump is reported", summary.bumped.map((b) => b.id).join(), "a");
    recordFailure({ thumbs, summary, entry: entry("old"), reason: "HTTP 500", today, countFailure: true });
    eq("thumbs failure: a stale record is removed", "old" in thumbs, false);
    eq("thumbs failure: and reported as removed", summary.removed[0].id, "old");
  }
  {
    const fresh = { a: rec("a", { hash: "logo" }), b: rec("b", { hash: "logo" }), c: rec("c", { hash: "logo" }) };
    const manifest = { thumbs: {} };
    const pending = new Map([["a", Buffer.from("x")], ["b", Buffer.from("x")], ["c", Buffer.from("x")]]);
    const summary = { dropped: [] };
    const thumbs = { ...fresh };
    const shared = {};
    const first = settleRun({ manifest, thumbs, shared, pending, summary });
    eq("thumbs settle: three same-hash records go to shared", Object.keys(first.sortedShared).join(), "a,b,c");
    eq("thumbs settle: and leave pending", pending.size, 0);
    const again = settleRun({ manifest: { thumbs: first.sorted, shared: first.sortedShared }, thumbs: { ...fresh }, shared: { ...first.sortedShared }, pending: new Map(), summary: { dropped: [] } });
    eq("thumbs settle: re-dropping the same logos changes nothing", again.changed, 0);
  }
  eq("thumbs orphans: a .webp without a record goes, other files stay", orphanThumbs(["x.webp", "a.webp", "notes.txt"], { a: {} }).join(), "x.webp");

  const empty = { today, converter: null, fetched: [], kept: 0, skipped: [], failed: [], bumped: [], removed: [], dropped: [] };
  eq("thumbs report: an empty run has no sections", reportMarkdown(empty).includes("## "), false);
  has("thumbs report: no converter prints none", reportMarkdown(empty), "Converter: none.");
  has("thumbs report: one failure gives a Failed section", reportMarkdown({ ...empty, failed: [{ id: "a", reason: "HTTP 500" }] }), "## Failed\n\n- a: HTTP 500");
});

/* one filter table (#252) and the freshness filter (#271) ----------------- */
await section("one filter table (#252) and the freshness filter (#271)", async () => {
  const { FILTERS, FILTER_DEFAULTS, CHOICES, SWITCHES, readState, stateQuery, passesFilters, FRESH_DAYS } = await import("./search.mjs");
  const fsm = (await import("node:fs")).default;
  const indexHtml = fsm.readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  for (const f of FILTERS) {
    eq(`filters table: ${f.field} has a default`, f.field in FILTER_DEFAULTS && FILTER_DEFAULTS[f.field] === f.default, true);
    eq(`filters table: ${f.field} has a URL key`, typeof f.urlKey === "string" && f.urlKey.length > 0, true);
    if (f.control) has(`filters table: ${f.field} control exists in index.html`, indexHtml, `id="${f.control.slice(1)}"`);
    if (f.kind === "choice") eq(`filters table: ${f.field} has a chip label`, typeof f.chip === "string", true);
    else eq(`filters table: ${f.field} has a chip for its non-default state`, Boolean(f.default ? f.chipOff : f.chipOn), true);
  }
  eq("filters table: URL keys are unique", new Set(FILTERS.map((f) => f.urlKey)).size, FILTERS.length);
  eq("filters table: URL order is unchanged", CHOICES.map(([k]) => k).join(), "cat,sort,view,licence,format,delivery,engine,fresh");
  eq("filters table: switches", SWITCHES.map(([k]) => k).join(), "active,review,peritem,deprecated,commercial,noattr");

  // Every field flipped from its default survives a trip through the URL.
  const changed = { ...FILTER_DEFAULTS, q: "tiles", category: "2d", sort: "added", perspective: "top-down", license: "cc0", format: "gltf", engine: "godot", fresh: "6m" };
  for (const [, field] of SWITCHES) changed[field] = !FILTER_DEFAULTS[field];
  const allowed = Object.fromEntries(CHOICES.map(([, field]) => [field, [changed[field]]]));
  const back = readState(stateQuery(changed, FILTER_DEFAULTS), FILTER_DEFAULTS, allowed);
  eq("filters: readState(stateQuery(s)) round-trips every field", JSON.stringify(back), JSON.stringify(changed));
  has("fresh: written to the URL", stateQuery(changed, FILTER_DEFAULTS), "fresh=6m");

  const now = Date.parse("2026-11-06T12:00:00Z");
  const at = (days) => new Date(now - days * 86400000).toISOString().slice(0, 10);
  const open = { ...FILTER_DEFAULTS, deprecated: true };
  const pass = (verified, fresh) => passesFilters({ status: "active", verified }, { ...open, fresh }, {}, now);
  eq("fresh: 6m keeps a license read on the last allowed day", pass(at(FRESH_DAYS["6m"]), "6m"), true);
  eq("fresh: 6m drops one read a day earlier", pass(at(FRESH_DAYS["6m"] + 1), "6m"), false);
  eq("fresh: 12m keeps that one", pass(at(FRESH_DAYS["6m"] + 1), "12m"), true);
  eq("fresh: 12m drops past the aging band", pass(at(FRESH_DAYS["12m"] + 1), "12m"), false);
  eq("fresh: an entry with no date is dropped", pass(undefined, "6m"), false);
  eq("fresh: any keeps everything", pass(undefined, "any"), true);
});

/* homepage chrome from shared.mjs (#253) ---------------------------------- */
await section("homepage chrome from shared.mjs (#253)", async () => {
  const fsm = (await import("node:fs")).default;
  const { siteFooterHtml, siteHeaderHtml } = await import("./shared.mjs");
  const tpl = fsm.readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  for (const marker of ["<!--SITE_HEADER-->", "<!--SITE_FOOTER-->", "<!--REPO_URL-->"]) has(`homepage template uses ${marker}`, tpl, marker);
  lacks("homepage template has no hand-written header", tpl, '<header class="topbar">');
  lacks("homepage template has no hand-written footer", tpl, '<footer class="footer">');
  lacks("homepage template has no repo URL", tpl, "github.com/");
  const app = fsm.readFileSync(new URL("../public/app.js", import.meta.url), "utf8");
  lacks("app.js does not patch repo links", app, "#repo-link");
  has("home header brand goes to the top", siteHeaderHtml({ root: "", repo: "https://g.test/o/r" }), 'class="brand" href="#top"');
  has("deep header brand goes to the root", siteHeaderHtml({ root: "../../", repo: "https://g.test/o/r" }), 'class="brand" href="../../"');
  has("footer with repo links it", siteFooterHtml({ root: "", stamp: "s", total: 1, repo: "https://g.test/o/r" }), '<a href="https://g.test/o/r">Contribute on GitHub</a>');
  lacks("footer without repo does not", siteFooterHtml({ root: "", stamp: "s", total: 1 }), "Contribute on GitHub");
});

/* client behavior, pure parts (#263) -------------------------------------- */
await section("client behavior, pure parts (#263)", async () => {
  const { activeFilterChips, FILTER_DEFAULTS: D } = await import("./search.mjs");
  const labels = { license: { "cc-by": "CC BY" }, category: { "2d": "2D" } };
  eq("chips: the default state has none", activeFilterChips({ ...D }, D, labels).length, 0);
  const q = activeFilterChips({ ...D, q: "  x " }, D, labels);
  eq("chips: a search gives one chip", q.map((c) => `${c.key}=${c.label}`).join(), "q=search: x");
  eq("chips: the search chip is not a filter", q.filter((c) => c.key !== "q").length, 0);
  eq("chips: active off reads hiding active", activeFilterChips({ ...D, active: false }, D, labels)[0].label, "hiding active");
  eq("chips: a known license uses its label", activeFilterChips({ ...D, license: "cc-by" }, D, labels)[0].label, "license: CC BY");
  eq("chips: an unknown license shows as written", activeFilterChips({ ...D, license: "odd" }, D, labels)[0].label, "license: odd");
  eq("chips: the category comes first", activeFilterChips({ ...D, category: "2d", noAttr: true }, D, labels).map((c) => c.key).join(), "category,noAttr");

  const { parseShortlist, backLinkHref } = await import("./client-state.mjs");
  for (const raw of [null, "{", '{"a":1}']) eq(`shortlist: ${raw} reads as empty`, parseShortlist(raw).length, 0);
  eq("shortlist: only string ids are kept", parseShortlist('["a",1,null]').join(), "a");
  const byId = Object.assign(Object.create(null), { a: {}, b: {} });
  eq("shortlist: constructor is not an entry", parseShortlist('["constructor"]', byId).length, 0);
  eq("shortlist: a removed id drops out", parseShortlist('["a","gone","b"]', byId).join(), "a,b");

  eq("back link: a stored search returns to it", backLinkHref("q=a&sort=added"), "../../?q=a&sort=added#catalog");
  eq("back link: nothing stored keeps the built link", backLinkHref(null), null);
  eq("back link: a search with an asterisk returns to it (#338)", backLinkHref(stateQuery({ ...URL_DEF, q: "kenney*" }, URL_DEF)), "../../?q=kenney*#catalog");
  eq("back link: a value that is not a query string is refused", backLinkHref('"><script>'), null);

  // views.js: the remembered Cards / List choice, with storage stubbed.
  const had = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const store = new Map();
  const fake = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  Object.defineProperty(globalThis, "localStorage", { value: fake, configurable: true, writable: true });
  try {
    const { readStoredView, storeView } = await import("../public/views.js");
    for (const v of ["cards", "list"]) {
      store.set("fgda:view:cards-default", v);
      eq(`views: ${v} is read back`, readStoredView("cards"), v);
    }
    for (const v of ["grid", ""]) {
      store.set("fgda:view:cards-default", v);
      eq(`views: "${v}" reads as nothing`, readStoredView("cards"), null);
    }
    storeView("cards", "list");
    eq("views: a non-default view is stored", store.get("fgda:view:cards-default"), "list");
    storeView("cards", "cards");
    eq("views: the default view removes the key", store.has("fgda:view:cards-default"), false);
    Object.defineProperty(globalThis, "localStorage", { get() { throw new Error("blocked"); }, configurable: true });
    eq("views: blocked storage reads as nothing", readStoredView("cards"), null);
  } finally {
    if (had) Object.defineProperty(globalThis, "localStorage", had);
    else delete globalThis.localStorage;
  }
});

/* one reading of an entry's frontmatter (#256) ----------------------------- */
await section("one reading of an entry's frontmatter (#256)", async () => {
  const { normalizeEntry, CORE_FIELDS } = await import("./entry-fields.mjs");
  const e = normalizeEntry({ id: "a", name: "A", commercial: "true", attribution_required: "false", formats: "PNG", tags: "x" }, "catalog/2d/a.md");
  eq("normalize: a quoted true is not a boolean", e.commercial, "unknown");
  eq("normalize: a quoted false is not a boolean", e.attribution_required, "unknown");
  eq("normalize: varies is kept", normalizeEntry({ commercial: "varies" }, "x").commercial, "varies");
  eq("normalize: a missing commercial is unknown", normalizeEntry({}, "x").commercial, "unknown");
  eq("normalize: real booleans are kept", `${normalizeEntry({ commercial: false, attribution_required: true }, "x").commercial}|${normalizeEntry({ attribution_required: true }, "x").attribution_required}`, "false|true");
  eq("normalize: a missing status is empty, not needs-review or undefined", e.status, "");
  eq("normalize: list fields given as strings are empty lists", `${e.formats.length}|${e.tags.length}|${e.subcategories.length}`, "0|0|0");
  eq("normalize: missing dates are null", `${e.added}|${e.verified}`, "null|null");
  eq("normalize: the path is the repo path", e.path, "catalog/2d/a.md");
  eq("normalize: every core field is present", CORE_FIELDS.every((k) => k in e), true);
  eq("normalize: preview only when set", "preview" in e, false);
  eq("normalize: preview kept as text", normalizeEntry({ preview: "none" }, "x").preview, "none");
  eq("normalize: optional fields only when set", "publisher" in e, false);
});

/* entry check registry and validateRepo (#255) ----------------------------- */
await section("entry check registry and validateRepo (#255)", async () => {
  const checks = await import("../checks.mjs");
  const registered = new Set(checks.ENTRY_CHECKS.map((c) => c.name));
  const entryShaped = Object.entries(checks)
    .filter(([name, f]) => typeof f === "function" && name.startsWith("check"))
    .filter(([, f]) => /^\(?\s*rel\s*,\s*meta\b/.test(f.toString().replace(/^function\s*\w*\s*/, "")))
    .map(([name]) => name);
  eq("registry: entry-shaped checks were found", entryShaped.length >= 20, true);
  for (const name of entryShaped) {
    eq(`registry: ${name} runs from ENTRY_CHECKS or is listed as not an entry check`, registered.has(name) || name in checks.NOT_ENTRY_CHECKS, true);
  }
  for (const name of registered) eq(`registry: ${name} is a real check`, typeof checks[name], "function");
  eq("registry: no check is listed twice", registered.size, checks.ENTRY_CHECKS.length);

  // The loop validate runs reaches a check: an unknown key is reported.
  const ctx = { vocab: { licenses: {}, families: {} }, spdxAllowed: new Set(), aliases: {}, formatVocab: { formats: [], groups: {} }, today: "2026-11-07", stem: "a", dirName: "2d", categories: new Set(["2d"]), readmeText: "" };
  const errs = [];
  for (const c of checks.ENTRY_CHECKS) {
    try {
      errs.push(...c.run("catalog/2d/a.md", { id: "a", engine_lock_typo: "x" }, "", ctx));
    } catch {
      // A check that needs fuller context may throw on this stub; the one under test does not.
    }
  }
  has("registry: the loop reaches checkKnownKeys", errs.join("\n"), "engine_lock_typo");

  const { validateRepo } = await import("../validate.mjs");
  const run = validateRepo();
  eq("validateRepo: this checkout passes", run.errors.join("\n"), "");
  eq("validateRepo: it counts the entries", run.entryCount > 400, true);
});

/* validateRepo against fixture repos (#348) -------------------------------- */
await section("validateRepo fixture repos (#348)", async () => {
  // Each repo-level check wired inside validateRepo gets a fixture that must
  // fail, so deleting or mis-wiring a call site fails here. The fixtures are
  // built in a temp folder; the tracked catalog is never read or changed.
  const { validateRepo } = await import("../validate.mjs");
  const realSite = new URL("../", import.meta.url);
  const siteFile = (name) => nodeFs.readFileSync(new URL(name, realSite), "utf8");
  const realConfig = JSON.parse(siteFile("config.json"));
  const vocab = JSON.parse(siteFile("license-vocabulary.json"));
  const entry = (id, category, sub, extra = "") => [
    "---", `id: ${id}`, `name: ${id}`, `url: https://${id}.example.com/pack`, `publisher: ${id} Studio`,
    `category: ${category}`, `subcategories: [${sub}]`, "license: CC0", "license_spdx: CC0-1.0",
    "commercial: true", "attribution_required: false", "formats: [WAV]", "tags: [click]",
    "added: 2026-07-19", "verified: 2026-12-07", "status: active", ...(extra ? [extra] : []), "---", "",
    `# ${id}`, "", "A fixture entry.", "", "## Evidence", "", '- Live page (2026-12-07): "CC0 License"', "",
  ].join("\n");
  const countRows = (folder) => `| Category | Entries | Folder |\n| --- | --- | --- |\n| Audio | 1 | ${folder("audio")} |\n| Tools | 1 | ${folder("tools")} |\n`;
  const cleanFiles = () => ({
    "site/config.json": { expectedEntryCount: 2, categories: { audio: realConfig.categories.audio, tools: realConfig.categories.tools }, featured: ["alpha"] },
    "site/spdx-allowed.json": siteFile("spdx-allowed.json"),
    "site/license-vocabulary.json": vocab,
    "site/value-aliases.json": siteFile("value-aliases.json"),
    "site/format-vocabulary.json": siteFile("format-vocabulary.json"),
    "docs/licenses.md": `# Licenses\n\n${Object.keys(vocab.licenses).join(", ")}\n`,
    "docs/ai-assets.md": "# AI-generated assets\n",
    "docs/review-ledger.md": "# Review ledger\n\n## 2026-12-07 (Fixture run)\n",
    "README.md": `# Fixture\n\n![sources](https://img.shields.io/badge/sources-2-blue)\n\nBrowse 2 sources.\n\n${countRows((c) => `[catalog/${c}/](catalog/${c}/)`)}`,
    "catalog/README.md": `# Catalog\n\n${countRows((c) => `[\`${c}/\`](${c}/)`)}`,
    "catalog/audio/README.md": "# Audio\n\n| ID | Name | License | Commercial | Status |\n| --- | --- | --- | --- | --- |\n| [alpha](alpha.md) | alpha | CC0 | yes | active |\n",
    "catalog/tools/README.md": "# Tools\n\n| ID | Name | License | Status |\n| --- | --- | --- | --- |\n| [beta](beta.md) | beta | CC0 | active |\n",
    "catalog/audio/alpha.md": entry("alpha", "audio", "sfx"),
    "catalog/tools/beta.md": entry("beta", "tools", "pipeline"),
    "stacks/fixture-stack.md": '---\nid: fixture-stack\ntitle: "Fixture stack"\ntask: One sound.\nwalked: 2026-11-18\n---\n\n# Fixture stack\n\nOne pick.\n\n## Audio\n\n- **Clicks:** [alpha](../catalog/audio/alpha.md). The clicks.\n',
  });
  // Runs validateRepo over the clean fixture after `edit(files)`.
  const runFixture = (edit = () => {}, opts = {}) => {
    const root = nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), "fgda-repo-"));
    try {
      const files = cleanFiles();
      edit(files);
      for (const [rel, body] of Object.entries(files)) {
        const file = nodePath.join(root, rel);
        nodeFs.mkdirSync(nodePath.dirname(file), { recursive: true });
        nodeFs.writeFileSync(file, typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
      }
      // The disk walk stands in for git, so a temp folder inside some other
      // checkout does not change what is listed.
      const listFiles = opts.listFiles || (() => nodeFs.readdirSync(root, { recursive: true, withFileTypes: true })
        .filter((d) => !d.isDirectory())
        .map((d) => ({ rel: nodePath.relative(root, nodePath.join(d.parentPath, d.name)).split(nodePath.sep).join("/"), symlink: d.isSymbolicLink() })));
      return validateRepo({ root, listFiles }).errors.join("\n");
    } finally {
      nodeFs.rmSync(root, { recursive: true, force: true });
    }
  };

  eq("fixture repo: the clean fixture passes", runFixture(), "");

  const fails = (label, edit, needle, opts) => has(`fixture repo: ${label}`, runFixture(edit, opts), needle);
  fails("checkPreviewVocabulary", (f) => {
    const v = structuredClone(vocab);
    delete v.licenses.CC0;
    f["site/license-vocabulary.json"] = v;
  }, 'PREVIEW_LICENSES has "CC0", which is not in site/license-vocabulary.json');
  fails("checkLicenseGuide", (f) => { f["docs/licenses.md"] = "# Licenses\n"; }, 'docs/licenses.md does not mention the license value "CC0"');
  fails("duplicate id", (f) => { f["catalog/tools/alpha.md"] = entry("alpha", "tools", "pipeline"); },
    'duplicate id "alpha": catalog/audio/alpha.md and catalog/tools/alpha.md');
  fails("checkPublisherConsistency", (f) => {
    f["catalog/tools/beta.md"] = entry("beta", "tools", "pipeline").replace("https://beta.example.com/", "https://alpha.example.com/beta");
  }, "domain alpha.example.com has conflicting publisher values");
  fails("checkValueSpellings", (f) => { f["catalog/tools/beta.md"] = entry("beta", "tools", "pipeline").replace("tags: [click]", "tags: [clicks]"); },
    'tags spells one value several ways: "click" (catalog/audio/alpha.md), "clicks" (catalog/tools/beta.md)');
  fails("stray stack", (f) => { f["stacks/sub/x.md"] = "# x\n"; }, "stacks/sub/x.md: stacks live directly in stacks/");
  fails("stack emoji", (f) => { f["stacks/fixture-stack.md"] += "\nDone \u{1F3B5}\n"; }, "stacks/fixture-stack.md contains emoji");
  fails("checkStacks", (f) => {
    f["catalog/audio/alpha.md"] = entry("alpha", "audio", "sfx").replace("status: active", "status: deprecated");
  }, 'stacks/fixture-stack.md:14: pick "alpha" is deprecated');
  fails("checkCategoryReadmeRows", (f) => { f["catalog/audio/README.md"] = f["catalog/audio/README.md"].replace("| CC0 | yes |", "| MIT | yes |"); },
    'catalog/audio/README.md row for "alpha" does not carry its license "CC0"');
  fails("checkComparisonLicenses", (f) => { f["catalog/audio/README.md"] += "\n| Need | Take | License |\n| --- | --- | --- |\n| Clicks | [alpha](alpha.md) | MIT |\n"; },
    'comparison row says "MIT" but catalog/audio/alpha.md has license "CC0"');
  fails("checkAiGuide", (f) => { f["catalog/audio/alpha.md"] = entry("alpha", "audio", "sfx").replace("tags: [click]", "tags: [click, ai-generated]"); },
    "docs/ai-assets.md does not link catalog/audio/alpha.md, which is tagged ai-generated");
  fails("checkCountTables, README.md", (f) => { f["README.md"] = f["README.md"].replace("| Audio | 1 |", "| Audio | 2 |"); },
    'README.md lists 2 entries for "audio" but the catalog has 1');
  fails("checkCountTables, catalog/README.md", (f) => { f["catalog/README.md"] = f["catalog/README.md"].replace("| Audio | 1 |", "| Audio | 2 |"); },
    'catalog/README.md lists 2 entries for "audio" but the catalog has 1');
  fails("checkEntryCount", (f) => { f["site/config.json"].expectedEntryCount = 3; }, "entry count 2 !== 3");
  fails("README Recent block", (f) => { f["README.md"] += "\n> **Recent:** 2026-01-01, Old run.\n"; },
    'README.md "Recent" block does not match the newest docs/review-ledger.md sections');
  fails("checkCategorySets, config", (f) => { f["catalog/video/README.md"] = "# Video\n"; },
    "catalog/video/ is not in site/config.json categories");
  fails("checkCategorySets, issue form", (f) => { f[".github/ISSUE_TEMPLATE/new-source.yml"] = "body:\n  - type: dropdown\n    id: category\n    attributes:\n      options:\n        - audio\n"; },
    '.github/ISSUE_TEMPLATE/new-source.yml category options leave out "tools"');
  fails("checkFeatured", (f) => { f["site/config.json"].featured = ["nope"]; }, 'featured id "nope" does not resolve');
  fails("checkLineEndings", (f) => { f["docs/notes.md"] = "# Notes\r\n"; }, "docs/notes.md:1 has a CR line ending");
  fails("checkRelativeLinks", (f) => { f["docs/notes.md"] = "# Notes\n\nSee [the guide](missing.md).\n"; }, "docs/notes.md broken link: missing.md");
  fails("checkThumbManifest, no record", (f) => { f["site/public/thumbs/alpha.webp"] = Buffer.from("RIFF"); },
    "site/public/thumbs/alpha.webp has no record in site/thumbs.json");
  fails("checkThumbManifest, ineligible entry", (f) => {
    f["catalog/tools/beta.md"] = entry("beta", "tools", "pipeline", "preview: none");
    f["site/public/thumbs/beta.webp"] = Buffer.from("RIFF");
    f["site/thumbs.json"] = { thumbs: { beta: { source: "https://beta.example.com/pack" } } };
  }, 'thumbnail for "beta" must be removed: preview: none');
  fails("checkReadmeImages", () => {}, "docs/images/readme/old.webp is shown by no Markdown file", {
    listFiles: () => [{ rel: "docs/images/readme/old.webp", symlink: false }],
  });
  fails("checkRepoFiles", () => {}, "symlink in the repository: catalog/audio/link.md", {
    listFiles: () => [{ rel: "catalog/audio/link.md", symlink: true }],
  });
});

/* the ids the catalog page's scripts look up (#350) ----------------------- */
await section("page ids: app.js and shortlist.js find their elements (#350)", async () => {
  const { readFileSync } = await import("node:fs");
  const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8");
  // The header, with the search box, comes from shared.mjs.
  const markup = read("index.html") + readFileSync(new URL("./shared.mjs", import.meta.url), "utf8");
  const ids = new Set([...markup.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  for (const f of ["app.js", "shortlist.js"]) {
    const wanted = [...read(f).matchAll(/(?:\$\$?\(\s*["'`]#|getElementById\(\s*["'`])([\w-]+)/g)].map((m) => m[1]);
    eq(`page ids: ${f} looks some up`, wanted.length > 3, true);
    eq(`page ids: ${f} asks for none that index.html lacks`, [...new Set(wanted)].filter((id) => !ids.has(id)).join(), "");
  }
});

/* shortlist owes and view actions (#110) ----------------------------------- */
await section("shortlist owes and view actions (#110)", async () => {
  const { owes, owesGroups } = await import("./owes.mjs");
  const e = (id, over) => ({ id, name: id.toUpperCase(), status: "active", attribution_required: false, commercial: true, ...over });
  const groups = owesGroups(owes([
    { need: "shortlist", entry: e("a", { attribution_required: true, attribution_string: "Art by A" }) },
    { need: "shortlist", entry: e("b", { commercial: "varies" }) },
    { need: "shortlist", entry: e("c", { status: "needs-review" }) },
  ]));
  eq("owes groups: only kinds with entries, in order", groups.map((g) => g.key).join(), "credits,perFile,openQuestions,noCredit");
  eq("owes groups: entries listed under each", groups.find((g) => g.key === "noCredit").entries.map((x) => x.id).join(), "b,c");
  eq("owes groups: nothing picked, nothing owed", owesGroups(owes([])).length, 0);
  const fsm = (await import("node:fs")).default;
  const tpl = fsm.readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  for (const id of ["shortlist-owes", "view-actions", "copy-view-link"]) has(`homepage has #${id}`, tpl, `id="${id}"`);
});

/* link check: manual hosts and license pages (#89) ------------------------- */
await section("link check: manual hosts and license pages (#89)", async () => {
  const { manualHostReason, evidenceUrls } = await import("./link-check.mjs");
  const hosts = { "fab.com": "403 to scripts", "earthdata.nasa.gov": "403" };
  eq("manual host: www. is ignored", manualHostReason("https://www.fab.com/listings/x", hosts), "403 to scripts");
  eq("manual host: a subdomain matches", manualHostReason("https://cdn.fab.com/x", hosts), "403 to scripts");
  eq("manual host: a lookalike does not", manualHostReason("https://notfab.com/x", hosts), null);
  eq("manual host: a sibling of a listed subdomain does not", manualHostReason("https://www.nasa.gov/x", hosts), null);
  eq("manual host: not a URL", manualHostReason("nope", hosts), null);
  const ev = "## Evidence\n- License page (2026-09-01): https://x.test/licence. \"CC0\"\n- Repo LICENSE (2026-09-01): <https://github.com/o/r/blob/main/LICENSE>\n- Again: https://x.test/licence";
  eq("evidence urls: in order, once, without trailing punctuation", evidenceUrls(ev).join(" "), "https://x.test/licence https://github.com/o/r/blob/main/LICENSE");
  eq("evidence urls: none", evidenceUrls(null).length, 0);
  eq("evidence urls: a curly closing quote is not part of the URL (#274)", evidenceUrls("mention “Available on https://game-icons.net” and ‘https://y.test/a’").join(" "), "https://game-icons.net https://y.test/a");
  eq("evidence urls: read like the renderer: balanced parens kept, bold left out (#340)", evidenceUrls("see https://en.wikipedia.org/wiki/Foo_(bar) and **https://x.org/a** and [t](https://y.org/b_(c)).").join(" "), "https://en.wikipedia.org/wiki/Foo_(bar) https://x.org/a https://y.org/b_(c)");
  eq("evidence urls: a code span and a relative link (#340)", evidenceUrls("`https://c.test/x` and [entry](other.md) (https://p.test/y)").join(" "), "https://c.test/x https://p.test/y");
  const fsm = (await import("node:fs")).default;
  const cfg = JSON.parse(fsm.readFileSync(new URL("../config.json", import.meta.url), "utf8"));
  for (const [host, reason] of Object.entries(cfg.linkCheck.manualHosts)) {
    eq(`config manual host ${host} is a bare lower-case host with a reason`, /^[a-z0-9.-]+\.[a-z]+$/.test(host) && !host.startsWith("www.") && reason.length > 0, true);
  }
});

/* review ledger: changelog and README Recent block (#91) ------------------- */
await section("review ledger: changelog and README Recent block (#91)", async () => {
  const { ledgerSections, recentBlock, syncRecentBlock, readmeRecentBlock } = await import("./ledger.mjs");
  const md = "# Review ledger\n\nIntro.\n\n## 2026-10-22 (open issues sweep)\n\n- a\n\n## Not a dated heading\n\n## 2026-10-13 (Unreal sources)\n\n## 2026-10-04 (video)\n\n## 2026-09-30 (older)\n";
  const secs = ledgerSections(md);
  eq("ledger: dated sections in file order", secs.map((s) => s.date).join(), "2026-10-22,2026-10-13,2026-10-04,2026-09-30");
  eq("ledger: the title is the bracketed text", secs[1].title, "Unreal sources");
  const block = recentBlock(secs);
  has("recent: the newest first", block, "> **Recent:** 2026-10-22, open issues sweep.");
  eq("recent: three sections and the changelog line", block.split("\n").length, 4);
  lacks("recent: the fourth is left out", block, "older");
  const readme = "intro\n\n> **Recent:** old line.\n> another old line.\n\n## Contents\n";
  const synced = syncRecentBlock(readme, block);
  eq("recent: the block is replaced in place", readmeRecentBlock(synced), block);
  has("recent: what follows is kept", synced, "\n\n## Contents\n");
  eq("recent: a README without the block is unchanged", syncRecentBlock("no block", block), "no block");
  eq("recent: no sections, no block", recentBlock([]), "");
});

/* full-text search over entry bodies (#92) -------------------------------- */
await section("full-text search over entry bodies (#92)", async () => {
  const { searchFields, scoreFields, queryTests, bodySearchText } = await import("./search.mjs");
  const e = { name: "Kit", tags: ["ui"], license: "CC0", category: "2d", summary: "A small kit." };
  const body = bodySearchText("## Notes\n\n- Ships a **zorbulator** sheet, see [the page](https://x.test/zorb).\n\n## Evidence\n\n- Page (2026-09-01): \"CC0\"");
  lacks("body text: URLs are dropped", body, "https://");
  has("body text: link labels and words kept", body, "the page");
  eq("body: a word only in the Notes finds the entry once bodies are loaded", scoreFields(searchFields(e, body), queryTests("zorbulator")) > 0, true);
  eq("body: without the bodies it does not", scoreFields(searchFields(e), queryTests("zorbulator")), 0);
  eq("body: a body hit ranks below a summary hit", scoreFields(searchFields(e, body), queryTests("zorbulator")) < scoreFields(searchFields(e, body), queryTests("small")), true);
  eq("body: a name hit still ranks first", scoreFields(searchFields(e, body), queryTests("kit")), 3);
});

/* needs-review open question (#211) --------------------------------------- */
await section("needs-review open question (#211)", async () => {
  const { checkReviewQuestion } = await import("../checks.mjs");
  const { reviewQuestion } = await import("./markdown.mjs");
  const { batchIssueMarkdown } = await import("./reverify.mjs");
  const body = "Summary.\n\n## Notes\n\n- Some note.\n- Review: confirm whether the music is covered.\n\n## Evidence\n";
  eq("review: the question is read, first letter raised", reviewQuestion(body), "Confirm whether the music is covered.");
  eq("review: none", reviewQuestion("## Notes\n\n- x\n"), null);
  eq("V39: needs-review with a question passes", checkReviewQuestion("a.md", { status: "needs-review" }, body).length, 0);
  has("V39: needs-review without one fails", checkReviewQuestion("a.md", { status: "needs-review" }, "## Notes\n\n- x\n").join(), "needs a \"- Review:");
  has("V39: an empty Review line does not count", checkReviewQuestion("a.md", { status: "needs-review" }, "- Review: \n").join(), "V39");
  has("V39: a settled entry with a leftover question fails", checkReviewQuestion("a.md", { status: "active" }, body).join(), "remove it");
  eq("V39: an active entry without one passes", checkReviewQuestion("a.md", { status: "active" }, "x").length, 0);
  // V40 (#99): per-item aggregators say how to read each item's license.
  const { checkPerItem, STATUS_VALUES } = await import("../checks.mjs");
  const { perItemNote } = await import("./markdown.mjs");
  const perBody = "## Notes\n\n- Per item: read the license on each sound's page.\n";
  eq("V40: per-item is a status", STATUS_VALUES.has("per-item"), true);
  eq("V40: per-item with varies and a line passes", checkPerItem("a.md", { status: "per-item", license: "varies" }, perBody).length, 0);
  has("V40: per-item without a line fails", checkPerItem("a.md", { status: "per-item", license: "varies" }, "x").join(), "needs a \"- Per item:");
  has("V40: per-item needs license varies", checkPerItem("a.md", { status: "per-item", license: "CC0" }, perBody).join(), "license: varies");
  has("V40: the line on another status fails", checkPerItem("a.md", { status: "needs-review", license: "varies" }, perBody).join(), "belongs to per-item");
  eq("V40: an active entry without the line passes", checkPerItem("a.md", { status: "active", license: "CC0" }, "x").length, 0);
  eq("V40: the note is read and capitalized", perItemNote(perBody), "Read the license on each sound's page.");
  // V41 (#96): subcategories come from the category's list in config.json.
  const { checkSubcategoryList, singletonTagReport } = await import("../checks.mjs");
  const cats = { "2d": { subcategories: ["sprites", "ui"] } };
  eq("V41: listed subcategories pass", checkSubcategoryList("a.md", { category: "2d", subcategories: ["ui"] }, cats).length, 0);
  has("V41: an unlisted subcategory fails", checkSubcategoryList("a.md", { category: "2d", subcategories: ["audio"] }, cats).join(), "make it a tag (V41)");
  eq("V41: a category without a list is not checked", checkSubcategoryList("a.md", { category: "3d", subcategories: ["x"] }, cats).length, 0);
  const report = singletonTagReport([{ tags: ["a", "b"] }, { tags: ["a", "c"] }, { tags: [] }]);
  eq("singleton report: counts unique tags", report.unique, 3);
  eq("singleton report: lists one-off tags", report.singles.join(), "b,c");
  eq("singleton report: flags a share over a fifth", report.over, true);
  // V42 (#144): license_url names a page the Evidence quotes.
  const { checkLicenseUrl } = await import("../checks.mjs");
  const { normalizeEntry: ne144 } = await import("./entry-fields.mjs");
  const lBody = "## Evidence\n\n- Live [terms](https://a.test/terms) (2026-11-18): \"Free for games\"\n";
  eq("V42: a quoted license page passes", checkLicenseUrl("a.md", { url: "https://a.test/", license_url: "https://a.test/terms" }, lBody).length, 0);
  has("V42: an unquoted page fails", checkLicenseUrl("a.md", { url: "https://a.test/", license_url: "https://a.test/other" }, lBody).join(), "not quoted in Evidence");
  has("V42: repeating url fails", checkLicenseUrl("a.md", { url: "https://a.test/terms", license_url: "https://a.test/terms" }, lBody).join(), "defaults to url");
  has("V42: not a URL fails", checkLicenseUrl("a.md", { url: "https://a.test/", license_url: "terms page" }, lBody).join(), "http(s) URL");
  eq("V42: unset passes", checkLicenseUrl("a.md", { url: "https://a.test/" }, lBody).length, 0);
  eq("license_url: data defaults to url", ne144({ id: "a", url: "https://a.test/" }, "x.md").license_url, "https://a.test/");
  eq("license_url: data keeps a set value", ne144({ id: "a", url: "https://a.test/", license_url: "https://a.test/terms" }, "x.md").license_url, "https://a.test/terms");
  // #189: "free alternatives to ..." pages list active matches only.
  const alt = await import("./alternatives-page.mjs");
  const altEntries = [
    { id: "a", name: "A", status: "active", category: "3d", tags: ["low-poly"], subcategories: [] },
    { id: "b", name: "B", status: "needs-review", category: "3d", tags: ["low-poly"], subcategories: [] },
    { id: "c", name: "C", status: "active", category: "audio", tags: ["low-poly"], subcategories: [] },
    { id: "d", name: "D", status: "active", category: "3d", tags: [], subcategories: ["modular"] },
    { id: "e", name: "E", status: "active", category: "tools", tags: [], subcategories: [] },
    { id: "x", name: "X", status: "active", category: "3d", tags: ["low-poly"], subcategories: [] },
  ];
  const altDef = { slug: "s", title: "Free alternatives to S", context: "c", categories: ["3d"], tags: ["low-poly"], subcategories: ["modular"], ids: ["e"], exclude: ["x"] };
  eq("alternatives: active matches by tag, subcategory and id, less exclude", alt.alternativesFor(altDef, altEntries).map((e) => e.id).join(), "a,d,e");
  eq("alternatives: a valid page passes", alt.checkAlternatives([altDef], altEntries, { "3d": {}, tools: {} }).length, 0);
  has("alternatives: too few matches fails", alt.checkAlternatives([{ ...altDef, ids: [], subcategories: [] }], altEntries, { "3d": {} }).join(), "needs at least 3");
  has("alternatives: an unknown id fails", alt.checkAlternatives([{ ...altDef, ids: ["nope"] }], altEntries, { "3d": {} }).join(), 'unknown entry "nope"');
  has("alternatives: a bad slug fails", alt.checkAlternatives([{ ...altDef, slug: "Bad Slug" }], altEntries, { "3d": {} }).join(), "kebab-case");
  eq("alternatives: linked from the categories it lists", alt.alternativesForCategory([altDef], altEntries, "tools").length, 1);
  eq("alternatives: not from a category it does not list", alt.alternativesForCategory([altDef], altEntries, "audio").length, 0);
  const altSitemap = (await import("./exports.mjs")).sitemapXml({ site: { siteUrl: "https://x.test/s/" }, entries: [], stamp: "2026-11-18", alternatives: [{ slug: "s" }] });
  has("alternatives: in the sitemap", altSitemap, "<loc>https://x.test/s/alternatives/s/</loc>");
  // The hero's real example entry: newest dated quote, its page and the date.
  {
    const { newestQuote, heroExampleHtml } = await import("./home-page.mjs");
    const ev = '- Live page (2026-07-19): License **CC0** "Old words"\n- Re-read [at the source](https://k.test/p) (2026-11-18): unchanged, “License Creative Commons CC0”\n';
    eq("hero example: picks the newest dated quote", JSON.stringify(newestQuote(ev)), JSON.stringify({ date: "2026-11-18", quote: "License Creative Commons CC0", link: "https://k.test/p" }));
    eq("hero example: nothing without a dated quote", newestQuote("- Live page: CC0\n"), null);
    const e = { id: "k", name: "Kit <1>", license: "CC0", commercial: true, attribution_required: false, url: "https://k.test/" };
    const html = heroExampleHtml(e, ev);
    has("hero example: escapes the name and links the entry", html, '<a href="entry/k/">Kit &lt;1&gt;</a>');
    has("hero example: states license, commercial use and credit", html, "CC0 · commercial OK · no credit needed");
    has("hero example: links the page quoted and the date read", html, 'Quoted from <a href="https://k.test/p">k.test/p</a>, read 2026-11-18');
    eq("hero example: empty for a missing entry", heroExampleHtml(null, ev), "");
  }
  // #189: the homepage links every alternatives page with its count.
  {
    const { alternativeRowsHtml } = await import("./home-page.mjs");
    const rows = alternativeRowsHtml([{ slug: "a", title: "Free alternatives to stock music" }, { slug: "b", title: "Free alternatives to X" }], { a: 8, b: 1 });
    has("alternatives rows: link and capitalized name", rows, '<a href="alternatives/a/">Stock music<span>8 free sources</span>');
    has("alternatives rows: singular count", rows, "1 free source</span>");
  }
  // #118: outreach pull request tracking.
  {
    const o = await import("./outreach.mjs");
    eq("outreach: parses a reference", JSON.stringify(o.parsePrRef("ellisonleao/magictools#538")), JSON.stringify({ owner: "ellisonleao", repo: "magictools", number: 538 }));
    eq("outreach: rejects a bad reference", o.parsePrRef("magictools 538"), null);
    const body = o.writeState("Tracking.", { state: "open", seen: [1] });
    eq("outreach: state round-trips through the body", JSON.stringify(o.readState(body)), JSON.stringify({ state: "open", seen: [1] }));
    eq("outreach: rewriting keeps one marker", (o.writeState(body, { state: "merged", seen: [] }).match(/outreach-state/g) || []).length, 1);
    const pr = { state: "open", merged_at: null, html_url: "https://g.test/o/r/pull/1" };
    const act = [{ id: 5, user: "TMHSDigital", kind: "comment", url: "u0" }, { id: 7, user: "bot[bot]", kind: "review", state: "CHANGES_REQUESTED", url: "u1" }];
    const first = o.plan("o/r#1", pr, act, null, "TMHSDigital");
    eq("outreach: the first run records quietly", first.comment, null);
    eq("outreach: our own activity is not tracked", JSON.stringify(first.state.seen), "[7]");
    eq("outreach: nothing new, nothing posted", o.plan("o/r#1", pr, act, first.state, "TMHSDigital").comment, null);
    const later = o.plan("o/r#1", pr, [...act, { id: 9, user: "maint", kind: "comment", url: "u2" }], first.state, "TMHSDigital");
    has("outreach: a new comment is reported", later.comment, "comment by `maint`: u2");
    const review = o.plan("o/r#1", pr, act, { state: "open", seen: [] }, "TMHSDigital");
    has("outreach: requested changes are flagged", review.comment, "needs a reply or an update");
    const merged = o.plan("o/r#1", { ...pr, state: "closed", merged_at: "2026-11-19" }, act, first.state, "TMHSDigital");
    eq("outreach: a merge closes as completed", merged.close, "completed");
    eq("outreach: a close without merge closes as not planned", o.plan("o/r#1", { ...pr, state: "closed" }, act, first.state, "TMHSDigital").close, "not_planned");
    has("outreach: logins are inert", o.plan("o/r#1", pr, [{ id: 3, user: "@everyone`x", kind: "comment", url: "u" }], { state: "open", seen: [] }, "me").comment, "`@everyone'x`");
  }
  // #306 (regression of #27): the entry template passes the vocabulary checks.
  {
    const ck = await import("../checks.mjs");
    const read = (p) => JSON.parse(fsTest.readFileSync(new URL(p, import.meta.url), "utf8"));
    const tpl = parseFrontmatter(fsTest.readFileSync(new URL("../../catalog/TEMPLATE.md", import.meta.url), "utf8")).meta;
    const cfg = read("../config.json");
    const tplErrors = [
      ...ck.checkSubcategoryList("TEMPLATE.md", tpl, cfg.categories),
      ...ck.checkFormatVocabulary("TEMPLATE.md", tpl, read("../format-vocabulary.json")),
      ...ck.checkValueAliases("TEMPLATE.md", tpl, read("../value-aliases.json")),
      ...ck.checkLicenseVocabulary("TEMPLATE.md", tpl, read("../license-vocabulary.json")),
    ];
    eq("template: passes the vocabulary checks", tplErrors.join(" | "), "");
  }
  // #117: every entry page has its own social card.
  const { entryCardRef, entryCardHtml } = await import("./og-card.mjs");
  const { baseHeadHtml } = await import("./shared.mjs");
  const cardEntry = { id: "kit", name: "Kit <b>&", license: "CC0", commercial: true, verified: "2026-11-01", status: "active", category: "2d" };
  eq("entry card: served next to the page", entryCardRef(cardEntry).path, "entry/kit/card.png");
  has("entry card: alt names the license and date", entryCardRef(cardEntry).alt, "CC0 license, read at the source 2026-11-01");
  const cardHtml = entryCardHtml(cardEntry, { siteTitle: "FGDA", categoryLabel: "2D" });
  has("entry card: escapes the name", cardHtml, "Kit &lt;b&gt;&amp;");
  has("entry card: shows the read date", cardHtml, "License read at the source 2026-11-01");
  has("entry card: shows the commercial verdict", cardHtml, "Commercial use OK");
  const ownHead = baseHeadHtml({ site: { siteUrl: "https://x.test/s/", title: "T", tagline: "g" }, title: "t", description: "d", url: "u", hasCard: true, ownCard: entryCardRef(cardEntry) });
  has("entry card: og:image points at the entry's card", ownHead, 'property="og:image" content="https://x.test/s/entry/kit/card.png"');
  has("entry card: twitter:image too", ownHead, 'name="twitter:image" content="https://x.test/s/entry/kit/card.png"');
  // #97: delivery is a closed list beside formats, with its own filter.
  const fv = JSON.parse(fsTest.readFileSync(new URL("../format-vocabulary.json", import.meta.url), "utf8"));
  const { DELIVERY_GROUPS, passesFilters: pf, FILTER_DEFAULTS: FD } = await import("./search.mjs");
  const { checkFormatVocabulary } = await import("../checks.mjs");
  for (const d of Object.keys(fv.delivery)) {
    eq(`delivery: "${d}" sits in exactly one filter group`, Object.values(DELIVERY_GROUPS).filter((g) => g.delivery.includes(d)).length, 1);
  }
  eq("delivery: groups name only listed values", Object.values(DELIVERY_GROUPS).flatMap((g) => g.delivery).every((d) => d in fv.delivery), true);
  eq("delivery: no delivery kind is left among formats", Object.keys(fv.movedToDelivery).some((f) => fv.formats.includes(f)), false);
  has("V20: an old app format points to delivery", checkFormatVocabulary("a.md", { formats: ["desktop-app"] }, fv).join(), "write delivery: [desktop-app]");
  has("V20: an unknown delivery value fails", checkFormatVocabulary("a.md", { formats: [], delivery: ["dvd"] }, fv).join(), 'delivery "dvd" is not one of');
  eq("V20: a listed delivery value passes", checkFormatVocabulary("a.md", { formats: ["PNG"], delivery: ["web-app"] }, fv).length, 0);
  eq("delivery filter: a web app passes Web app", pf({ status: "active", delivery: ["web-app"] }, { ...FD, delivery: "web" }), true);
  eq("delivery filter: a desktop app fails Web app", pf({ status: "active", delivery: ["desktop-app"] }, { ...FD, delivery: "web" }), false);
  eq("delivery filter: no delivery fails a chosen group", pf({ status: "active", formats: ["PNG"] }, { ...FD, delivery: "godot" }), false);
  // Every merged tag spelling still finds an entry tagged with the kept one (#96).
  const tagAliases = JSON.parse(fsTest.readFileSync(new URL("../value-aliases.json", import.meta.url), "utf8")).tags;
  const { searchFields: sf, scoreFields: sc, queryTests: qt } = await import("./search.mjs");

  // Plural handling must not truncate words ending in "ss" (#337).
  eq("search: bass does not match base", sc(["base", "", "", ""], qt("bass")), 0);
  eq("search: bass does not match basic", sc(["basic", "", "", ""], qt("bass")), 0);
  eq("search: moss does not match most", sc(["most", "", "", ""], qt("moss")), 0);
  eq("search: bass matches bass", sc(["bass", "", "", ""], qt("bass")) > 0, true);
  eq("search: buttons matches button", sc(["button", "", "", ""], qt("buttons")) > 0, true);

  for (const [old, kept] of Object.entries(tagAliases)) {
    const entry = { id: "x", name: "Pack", tags: [kept], subcategories: [], formats: [], license: "CC0", category: "2d" };
    eq(`merged tag: "${old}" finds an entry tagged "${kept}"`, sc(sf(entry), qt(old)) > 0, true);
  }
  const md = batchIssueMarkdown({ batch: [], repo: "https://g.test/o/r", date: "2026-11-07", total: 1, openQuestions: [{ id: "a", rel: "catalog/2d/a.md", review: "Confirm the music.\nInjected" }] });
  has("reverify issue: open questions listed", md, "**Open questions** (1 needs-review entry");
  has("reverify issue: one line per question", md, "): Confirm the music. Injected");
  lacks("reverify issue: no section without questions", batchIssueMarkdown({ batch: [], repo: "r", date: "d", total: 0 }), "Open questions");
});

/* homepage helpers out of build.mjs (#85) ---------------------------------- */
await section("homepage helpers out of build.mjs (#85)", async () => {
  const h = await import("./home-page.mjs");
  const vocab = { families: { "public-domain": { licenses: ["CC0"] }, "cc-by": { licenses: ["CC-BY-4.0"] } } };
  eq("licenseFamily: a listed license", h.licenseFamily(vocab, "CC0"), "public-domain");
  eq("licenseFamily: anything else is mixed", h.licenseFamily(vocab, "custom"), "mixed");
  eq("licenseFamily: no families at all", h.licenseFamily({}, "CC0"), "mixed");
  eq("ATTRIBUTION_RANK: least owed first", h.ATTRIBUTION_RANK.none < h.ATTRIBUTION_RANK.notice && h.ATTRIBUTION_RANK.notice < h.ATTRIBUTION_RANK.required, true);
  const chips = h.categoryChipsHtml([{ category: "2d" }, { category: "2d" }, { category: "audio" }], { "2d": { label: "2D <x>" }, audio: {}, fonts: { label: "Fonts" } });
  has("chips: All counts every entry", chips, 'All <span class="chip-count">3</span>');
  has("chips: a label is escaped and counted", chips, "2D &lt;x&gt; <span class=\"chip-count\">2</span>");
  has("chips: no label falls back to the key", chips, ">audio <span");
  lacks("chips: an empty category gets no chip", chips, "Fonts");
  const starters = h.starterRowsHtml([{ id: "a", name: "A & B", need: "UI", license: "CC0", commercial: true }]);
  has("starters: name escaped and linked", starters, '<a href="entry/a/">A &amp; B</a>');
  has("starters: license and stance", starters, "CC0 &middot; commercial OK");
  eq("guides: one row per guide", h.guideRowsHtml([{ id: "g", title: "G", path: "docs/g.md" }, { id: "h", title: "H", path: "docs/h.md" }]).split("<li>").length - 1, 2);
  eq("guides: none", h.guideRowsHtml(undefined), "");
  has("stacks: row links the stack page", h.stackRowsHtml([{ meta: { id: "s", title: "S", task: "T" } }]), '<a href="stack/s/">S<span>T</span></a>');
  const site = { title: "Site", tagline: "Tag", siteUrl: "https://x.test/s/", repo: "https://g.test/o/r" };
  eq("robots: the sitemap under the site URL", h.robotsTxt(site), "User-agent: *\nAllow: /\n\nSitemap: https://x.test/s/sitemap.xml\n");
  const nf = h.notFoundHtml(site);
  has("404: noindex", nf, '<meta name="robots" content="noindex" />');
  has("404: loads its module from the site root", nf, '<script type="module" src="https://x.test/s/not-found.js"></script>');
  lacks("404: does not preload its own entry script", nf, 'modulepreload" href="https://x.test/s/not-found.js"');
  const head = h.headMetaHtml(site, { total: 5, listed: 4 }, "2026-11-07T00:00:00Z", false);
  has("head meta: entry count", head, '<meta name="catalog:entries" content="5" />');
  has("head meta: generator stamp", head, "site/build.mjs 2026-11-07T00:00:00Z");

  const { repoOf } = await import("./link-check.mjs");
  eq("repoOf: owner/repo, lower-cased", repoOf("https://github.com/Owner/Repo/tree/main/x"), "owner/repo");
  const { pickPath } = await import("./stacks.mjs");
  eq("pickPath: query and fragment dropped like the resolver", pickPath("stacks/s.md", "../catalog/2d/a.md?x=1#y"), "catalog/2d/a.md");
});

/* theme, manifest and offline worker (#111) -------------------------------- */
await section("theme, manifest and offline worker (#111)", async () => {
  const { webManifest, serviceWorkerJs } = await import("./offline.mjs");
  const { headAssetsHtml, siteHeaderHtml } = await import("./shared.mjs");
  const m = webManifest({ title: "Site", tagline: "Tag" });
  eq("manifest: relative start and scope", `${m.start_url}|${m.scope}`, "./|./");
  eq("manifest: standalone with an icon", `${m.display}|${m.icons[0].src}`, "standalone|favicon.svg");
  const sw = serviceWorkerJs({ version: "2026-11-07T00:00:00Z", precache: ["./", "data.js"] });
  has("worker: cache named by the build", sw, 'const CACHE = "fgda-2026-11-07T00:00:00Z";');
  has("worker: precache list", sw, 'const PRECACHE = ["./","data.js"];');
  has("worker: network first", sw, "fetch(req)");
  has("worker: old caches dropped", sw, "caches.delete(k)");
  has("worker: same origin only", sw, "self.location.origin");
  const head = headAssetsHtml("../../").join("\n");
  has("head: theme script, blocking, from the root", head, '<script src="../../theme.js"></script>');
  has("head: manifest link", head, '<link rel="manifest" href="../../manifest.webmanifest" />');
  has("header: theme toggle, hidden until theme.js runs", siteHeaderHtml({ root: "", repo: "https://g.test/o/r" }), 'id="theme-toggle" hidden');
});

/* credits audit (#187) ----------------------------------------------------- */
await section("credits audit (#187)", async () => {
  const { urlKey, auditIndex, auditLines, auditedEntries } = await import("./credits-audit.mjs");
  eq("urlKey: www, case, trailing slash and query dropped", urlKey("https://WWW.Kenney.nl/Assets/?x=1#y").key, "kenney.nl/assets");
  eq("urlKey: not http", urlKey("ftp://x.test/a"), null);
  eq("urlKey: not a URL", urlKey("nope"), null);
  const entries = [
    { id: "kenney", name: "Kenney", url: "https://kenney.nl/assets" },
    { id: "kenney-ui", name: "Kenney UI Pack", url: "https://kenney.nl/assets/ui-pack" },
    { id: "incompetech", name: "Incompetech", url: "https://incompetech.com/music/" },
    { id: "kit", name: "Kit", url: "https://kit.test/" },
  ];
  const v = auditLines([
    "UI: https://www.kenney.nl/assets/ui-pack/download.",
    "Props https://kenney.nl/assets/other-pack",
    "Music: Kevin MacLeod (https://incompetech.com/)",
    "https://kenney.nl/blog/post",
    "Music by incompetech, licensed CC-BY",
    "my own sprites, kit included",
    "https://unknown.test/thing",
    "",
  ].join("\n"), auditIndex(entries));
  eq("audit: empty lines skipped", v.length, 7);
  eq("audit: the longest URL prefix wins", v[0].entries.map((e) => e.id).join(), "kenney-ui");
  eq("audit: a deeper URL under an entry's url matches it", `${v[1].via}:${v[1].entries[0].id}`, "url:kenney");
  eq("audit: a bare site root names the site, not one source", `${v[2].via}:${v[2].entries[0].id}`, "site:incompetech");
  eq("audit: same site, no prefix: candidates", `${v[3].via}:${v[3].entries.length}`, "site:2");
  eq("audit: a name without a URL", `${v[4].via}:${v[4].entries[0].id}`, "name:incompetech");
  eq("audit: short names never match by name", v[5].via, "none");
  eq("audit: unknown site", v[6].via, "none");
  eq("audit: settled entries, each once, no candidates", auditedEntries(v).map((e) => e.id).sort().join(), "incompetech,kenney,kenney-ui");
});

/* credits audit: listings and publishers (#187) ----------------------------- */
await section("credits audit: listings and publishers (#187)", async () => {
  const { auditIndex, auditLines } = await import("./credits-audit.mjs");
  const { creditsFile, owes } = await import("./owes.mjs");
  const entries = [
    { id: "lib", name: "Library", url: "https://pub.test" },
    { id: "series", name: "Series", url: "https://pub.test/assets?series=A" },
    { id: "pack", name: "Pack One", url: "https://pub.test/assets/pack-one", publisher: "Pubhouse" },
    { id: "pack2", name: "Pack Two", url: "https://pub.test/assets/pack-two", publisher: "Pubhouse" },
  ];
  const v = auditLines("https://pub.test/assets/other\nhttps://pub.test/assets?series=A\nSprites by Pubhouse", auditIndex(entries));
  eq("audit: a filtered listing is not a prefix of other pages", v[0].entries.map((e) => e.id).join(), "lib");
  eq("audit: a filtered listing matches itself", v[1].entries.map((e) => e.id).join(), "series");
  eq("audit: a named publisher lists its entries", `${v[2].via}:${v[2].entries.map((e) => e.id).join("+")}`, "name:pack+pack2");
  has("credits file: the header says where it came from", creditsFile(owes([]), { madeFrom: "a credits audit" }), "Made from a credits audit on");
  has("credits file: shortlist by default", creditsFile(owes([])), "Made from a shortlist on");
});

/* CLI and MCP server over data.json (#115) -------------------------------- */
await section("catalog queries, CLI and MCP (#115)", async () => {
  const { searchAssets, getAsset, checkLicense, listStacks } = await import("./catalog-query.mjs");
  const data = {
    site: { siteUrl: "https://x.test/s/" },
    stacks: [{ id: "st", title: "Stack" }],
    entries: [
      { id: "a", name: "Pixel Font A", page: "entry/a/", category: "fonts", license: "SIL OFL", licenseFamily: "permissive", commercial: true, attribution_required: false, attributionClass: "notice", formats: ["TTF"], tags: ["pixel"], status: "active", verified: "2026-10-01" },
      { id: "b", name: "Pixel Pack B", page: "entry/b/", category: "2d", license: "CC-BY-4.0", licenseFamily: "cc-by", commercial: true, attribution_required: true, attribution_string: "Art by B", formats: ["PNG"], tags: ["pixel"], status: "active", verified: "2026-10-01" },
      { id: "c", name: "Pixel NC", page: "entry/c/", category: "2d", license: "CC-BY-NC-4.0", commercial: false, attribution_required: true, formats: ["PNG"], tags: ["pixel"], status: "needs-review", review: "Confirm the NC scope.", verified: "2026-10-01" },
      { id: "d", name: "Old pixel", page: "entry/d/", category: "2d", license: "CC0", commercial: true, attribution_required: false, formats: [], tags: ["pixel"], status: "deprecated", verified: null },
      { id: "u", name: "UE Pixel", page: "entry/u/", category: "3d", license: "custom", commercial: true, attribution_required: false, engine_lock: "unreal", formats: ["Unreal"], tags: ["pixel"], status: "active", verified: "2026-10-01" },
      { id: "g", name: "Godot Pixel", page: "entry/g/", category: "3d", license: "custom", commercial: true, attribution_required: false, engine_lock: "godot", formats: ["godot-project"], tags: ["pixel"], status: "active", verified: "2026-10-01" },
    ],
  };
  eq("query: deprecated entries are not listed", searchAssets(data, { q: "pixel" }).map((a) => a.id).includes("d"), false);
  eq("query: commercial drops a non-commercial entry", searchAssets(data, { q: "pixel", commercial: true }).map((a) => a.id).includes("c"), false);
  eq("query: license by value or family", `${searchAssets(data, { license: "sil ofl" }).map((a) => a.id)}|${searchAssets(data, { license: "cc-by" }).map((a) => a.id)}`, "a|b");
  eq("query: format, case-insensitive", searchAssets(data, { format: "ttf" }).map((a) => a.id).join(), "a");
  eq("query: an engine lock hides the entry for another engine", searchAssets(data, { q: "pixel", engine: "godot" }).map((a) => a.id).includes("u"), false);
  for (const engine of ["Godot", " GoDoT "]) {
    eq(`query: ${engine} hides an Unreal-only entry`, searchAssets(data, { q: "pixel", engine }).some((a) => a.id === "u"), false);
    has(`check: ${engine} reports an engine lock`, checkLicense(data, "u", { engine }).problems.join(), "unreal only");
  }
  eq("query: Unity hides an Unreal-only entry", searchAssets(data, { engine: " Unity " }).some((a) => a.id === "u"), false);
  has("check: Unity reports an Unreal-only entry", checkLicense(data, "u", { engine: " Unity " }).problems.join(), "unreal only");
  for (const engine of [" Unreal Engine ", "UE"]) {
    eq(`query: ${engine} keeps an Unreal-only entry`, searchAssets(data, { engine }).some((a) => a.id === "u"), true);
    eq(`check: ${engine} matches an Unreal-only entry`, checkLicense(data, "u", { engine }).ok, true);
    eq(`query: ${engine} hides a Godot-only entry`, searchAssets(data, { engine }).some((a) => a.id === "g"), false);
    has(`check: ${engine} reports a Godot-only entry`, checkLicense(data, "g", { engine }).problems.join(), "godot only");
  }
  const nativeOnly = { ...data, entries: [{ ...data.entries[4], engine_lock: undefined, formats: ["unreal-project"] }] };
  eq("query: Godot hides an Unreal-native entry", searchAssets(nativeOnly, { engine: "Godot" }).length, 0);
  has("check: Godot reports an Unreal-native entry", checkLicense(nativeOnly, "u", { engine: "Godot" }).problems.join(), "another engine than godot");
  eq("query: an omitted engine leaves Unreal-only entries visible", searchAssets(data).some((a) => a.id === "u"), true);
  eq("check: an omitted engine does not apply the engine lock", checkLicense(data, "u").ok, true);
  for (const engine of ["godo", "", "   ", "constructor", "__proto__", null]) {
    throws(`query: ${JSON.stringify(engine)} is an error even with no entries`, () => searchAssets({ entries: [] }, { engine }), "Unknown engine");
    const invalid = checkLicense(data, "u", { engine });
    eq(`check: ${JSON.stringify(engine)} is not a pass`, invalid.ok, false);
    has(`check: ${JSON.stringify(engine)} reports an unknown engine`, invalid.problems.join(), "Unknown engine");
    eq(`check: ${JSON.stringify(engine)} is marked as invalid input`, invalid.error, "invalid_engine");
  }
  eq("query: page is absolute", getAsset(data, "a").page, "https://x.test/s/entry/a/");
  eq("query: unknown id", getAsset(data, "zz"), null);
  const quoted = { ...data, entries: [{ ...data.entries[0], evidence: [{ date: "2026-08-01", source: "Page", quote: "old" }, { date: "2026-10-01", source: "Page", quote: "new" }, { text: "undated" }] }] };
  eq("query: get returns the newest dated quote (#355)", getAsset(quoted, "a").latest_evidence.quote, "new");
  eq("check: carries the newest dated quote (#355)", checkLicense(quoted, "a").asset.latest_evidence.date, "2026-10-01");
  eq("query: search results leave the quote out", "latest_evidence" in searchAssets(quoted, { q: "pixel" })[0], false);
  eq("query: no evidence, no field", "latest_evidence" in getAsset(data, "a"), false);
  const nc = checkLicense(data, "c");
  eq("check: non-commercial and needs-review are problems", `${nc.ok}|${nc.problems.length}`, "false|2");
  has("check: the open question is given", nc.problems.join(), "Confirm the NC scope.");
  eq("check: a credit is owed, not a problem", `${checkLicense(data, "b").ok}|${checkLicense(data, "b").owes.join()}`, "true|credit: Art by B");
  has("check: a notice license owes the notice", checkLicense(data, "a").owes.join(), "notice");
  has("check: engine lock", checkLicense(data, "u", { engine: "godot" }).problems.join(), "unreal only");
  eq("check: non-commercial use skips the commercial problem", checkLicense(data, "c", { commercial: false }).problems.length, 1);
  eq("stacks: with pages", listStacks(data)[0].page, "https://x.test/s/stack/st/");

  const { handle, TOOLS } = await import("../cli/mcp.mjs");
  const init = handle({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } }, data);
  eq("mcp: initialize echoes the version and offers tools", `${init.result.protocolVersion}|${"tools" in init.result.capabilities}`, "2025-06-18|true");
  eq("mcp: notifications get no answer", handle({ jsonrpc: "2.0", method: "notifications/initialized" }, data), null);
  eq("mcp: four tools", handle({ jsonrpc: "2.0", id: 2, method: "tools/list" }, data).result.tools.map((t) => t.name).join(), TOOLS.map((t) => t.name).join());
  const call = handle({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "get_asset", arguments: { id: "b" } } }, data);
  has("mcp: a tool answers with JSON text", call.result.content[0].text, '"attribution_string": "Art by B"');
  eq("mcp: an unknown id is an error result", handle({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "get_asset", arguments: { id: "zz" } } }, data).result.isError, true);
  eq("mcp: an unknown method is a JSON-RPC error", handle({ jsonrpc: "2.0", id: 5, method: "resources/list" }, data).error.code, -32601);
  const mcpCall = (name, args) => handle({ jsonrpc: "2.0", id: 6, method: "tools/call", params: { name, arguments: args } }, data).result;
  for (const name of ["search_assets", "check_license"]) {
    eq(`mcp: ${name} advertises canonical engines`, JSON.stringify(TOOLS.find((t) => t.name === name).inputSchema.properties.engine.enum), JSON.stringify(["godot", "unity", "unreal"]));
    for (const engine of ["godo", "", "constructor", null]) {
      const invalid = mcpCall(name, { id: "u", engine });
      eq(`mcp: ${name} rejects ${JSON.stringify(engine)}`, invalid.isError, true);
      has(`mcp: ${name} explains the invalid engine`, invalid.content[0].text, "Unknown engine");
    }
  }
  const mcpCheck = mcpCall("check_license", { id: "u", engine: " Godot " });
  eq("mcp: Godot reports an Unreal-only entry as unsuitable", JSON.parse(mcpCheck.content[0].text).ok, false);
  eq("mcp: a valid engine mismatch is not a tool error", mcpCheck.isError, undefined);
  has("mcp: Godot reports the engine lock", mcpCheck.content[0].text, "unreal only");
  eq("mcp: Godot filters Unreal-only search results", JSON.parse(mcpCall("search_assets", { engine: "Godot" }).content[0].text).some((a) => a.id === "u"), false);
  eq("mcp: Unreal Engine matches an Unreal-only entry", JSON.parse(mcpCall("check_license", { id: "u", engine: "Unreal Engine" }).content[0].text).ok, true);
  eq("mcp: Unreal Engine does not match a Godot-only entry", JSON.parse(mcpCall("check_license", { id: "g", engine: "Unreal Engine" }).content[0].text).ok, false);

  const { main } = await import("../cli/fgda.mjs");
  const fsm = (await import("node:fs")).default;
  const osm = (await import("node:os")).default;
  const file = `${osm.tmpdir()}/fgda-cli-test-${process.pid}.json`;
  fsm.writeFileSync(file, JSON.stringify(data));
  try {
    const runCli = async (...args) => {
      const output = [];
      try {
        return { status: await main([...args, "--data", file], (s) => output.push(s)), output: output.join("\n") };
      } catch (error) {
        return { error };
      }
    };
    const godotCheck = await runCli("check", "u", "--engine", " Godot ");
    eq("cli: Godot exits 1 for an Unreal-only entry", godotCheck.status, 1);
    has("cli: Godot explains the engine lock", godotCheck.output, "unreal only");
    const godotSearch = await runCli("search", "--engine", "Godot", "--json");
    eq("cli: Godot search succeeds", godotSearch.status, 0);
    eq("cli: Godot search filters Unreal-only entries", JSON.parse(godotSearch.output).some((a) => a.id === "u"), false);
    eq("cli: UE alias matches an Unreal-only entry", (await runCli("check", "u", "--engine", "UE")).status, 0);
    eq("cli: UE alias rejects a Godot-only entry", (await runCli("check", "g", "--engine", "UE")).status, 1);
    for (const command of ["search", "check"]) {
      for (const engine of ["godo", "", "constructor"]) {
        const invalid = await runCli(command, "u", "--engine", engine);
        has(`cli: ${command} rejects ${JSON.stringify(engine)} with a usage error`, invalid.error?.message, "Unknown engine");
      }
    }
    has("cli: invalid engine takes precedence over a missing id", (await runCli("check", "missing", "--engine", "godo")).error?.message, "Unknown engine");
    const lines = [];
    eq("cli: check exits 1 when it does not fit", await main(["check", "c", "--data", file], (s) => lines.push(s)), 1);
    has("cli: and says why", lines.join("\n"), "not for commercial use");
    const json = [];
    eq("cli: search exits 0", await main(["search", "pixel", "--license", "cc-by", "--json", "--data", file], (s) => json.push(s)), 0);
    eq("cli: --json is parseable", JSON.parse(json.join("\n"))[0].id, "b");
    const { main: mcpMain } = await import("../cli/mcp.mjs");
    eq("mcp: server entry point is importable", typeof mcpMain, "function");
    let mcpArgs;
    eq("cli: mcp subcommand starts the server", await main(["mcp", "--data", file], () => {}, async (args) => { mcpArgs = args; return 0; }), 0);
    eq("cli: mcp forwards the data option", mcpArgs.join(" "), `--data ${file}`);
    // A bad line or a throwing tool gets a JSON-RPC error and the server lives on (#341).
    const { replyTo, callTool: ct } = await import("../cli/mcp.mjs");
    const reply = (raw, d = data) => JSON.parse(replyTo(raw, d));
    eq("mcp: a blank line gets no reply", replyTo("  ", data), null);
    eq("mcp: text that is not JSON is a parse error", reply("{nope").error.code, -32700);
    for (const raw of ["null", "7", '"x"', "[]", "true"]) eq(`mcp: ${raw} is an invalid request`, reply(raw).error.code, -32600);
    eq("mcp: a notification gets no reply", replyTo(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }), data), null);
    const thrown = reply(JSON.stringify({ jsonrpc: "2.0", id: 9, method: "tools/call", params: { name: "search_assets", arguments: {} } }), null);
    eq("mcp: a throwing tool call is an internal error", thrown.error.code, -32603);
    eq("mcp: and keeps the request id", thrown.id, 9);
    const invalidEngine = reply(JSON.stringify({ jsonrpc: "2.0", id: 10, method: "tools/call", params: { name: "search_assets", arguments: { engine: "godo" } } }));
    eq("mcp: an invalid engine is a tool error in JSON-RPC", invalidEngine.result.isError, true);
    eq("mcp: an invalid engine keeps the request id", invalidEngine.id, 10);
    eq("mcp: a valid call still answers", reply(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" })).id, 1);
    const hits = (limit) => JSON.parse(ct({ ...data, entries: Array.from({ length: 130 }, (_, i) => ({ ...data.entries[0], id: `e${i}` })) }, "search_assets", { limit }).content[0].text).length;
    eq("mcp: limit is capped at 100", hits(5000), 100);
    eq("mcp: limit below 1 becomes 1", hits(0), 1);
    let flagError = "";
    await mcpMain(["--dta", file]).catch((err) => { flagError = err.message; });
    has("mcp: a mistyped flag stops with the usage line", flagError, "usage: fgda mcp");
    // The run guard compares real paths, so a bin symlink still runs the CLI (#334).
    const { runsAsMain } = await import("./cli.mjs");
    const cliUrl = new URL("../cli/fgda.mjs", import.meta.url);
    const cliPath = (await import("node:url")).fileURLToPath(cliUrl);
    eq("run guard: the file itself", runsAsMain(cliUrl.href, cliPath), true);
    eq("run guard: another script", runsAsMain(cliUrl.href, file), false);
    eq("run guard: no script", runsAsMain(cliUrl.href, undefined), false);
    const link = `${osm.tmpdir()}/fgda-cli-link-${process.pid}`;
    let linked = false;
    try {
      fsm.symlinkSync(cliPath, link);
      linked = true;
    } catch {
      // Windows without the symlink privilege: the real-path cases above still run.
    }
    if (linked) {
      try {
        eq("run guard: through a symlink", runsAsMain(cliUrl.href, link), true);
      } finally {
        fsm.rmSync(link, { force: true });
      }
    }
  } finally {
    fsm.rmSync(file, { force: true });
  }
});

/* license-change feeds (#186) --------------------------------------------- */
await section("license-change feeds (#186)", async () => {
  const { changeEventsFromLog, changesFeedXml } = await import("./changes.mjs");
  const { changesOpml } = await import("./client-state.mjs");
  const log = [
    "\0aaa 2026-07-01",
    "diff --git a/catalog/2d/a.md b/catalog/2d/a.md",
    "+license: CC0",
    "+status: needs-review",
    "\0bbb 2026-08-01",
    "diff --git a/catalog/2d/a.md b/catalog/3d/a.md",
    "-license: CC0",
    "+license: CC-BY-4.0",
    "-status: needs-review",
    "+status: needs-review",
    "-verified: 2026-07-01",
    "+verified: 2026-08-01",
    "diff --git a/catalog/2d/README.md b/catalog/2d/README.md",
    "-status: x",
    "+status: y",
    "\0ccc 2026-09-01",
    "diff --git a/catalog/3d/a.md b/catalog/3d/a.md",
    "-commercial: true",
    "+commercial: false",
  ].join("\n");
  const ev = changeEventsFromLog(log);
  eq("changes: the creating commit is not a change", (ev.get("a") || []).some((e) => e.commit === "aaa"), false);
  eq("changes: a moved file keeps its history, unchanged values skipped", ev.get("a").map((e) => `${e.date} ${e.field} ${e.from}>${e.to}`).join("|"), "2026-08-01 license CC0>CC-BY-4.0|2026-09-01 commercial true>false");
  eq("changes: README files are not entries", ev.has("README"), false);
  const feed = changesFeedXml({ entry: { id: "a", name: "A & B" }, events: ev.get("a"), siteUrl: "https://x.test/s/", generatedAt: "2026-11-07T00:00:00Z" });
  has("feed: newest first", feed.indexOf("Commercial use true → false") < feed.indexOf("License CC0 → CC-BY-4.0") ? "ok" : "no", "ok");
  has("feed: self link", feed, '<link rel="self" href="https://x.test/s/entry/a/changes.xml" />');
  has("feed: escaped title", feed, "A &amp; B: license changes");
  has("feed: updated is the last change", feed, "<updated>2026-09-01T00:00:00Z</updated>");
  has("feed: an entry without changes is a valid empty feed", changesFeedXml({ entry: { id: "z", name: "Z" }, events: [], siteUrl: "https://x.test/s/", generatedAt: "2026-11-07T00:00:00Z" }), "<updated>2026-11-07T00:00:00Z</updated>");
  const opml = changesOpml([{ id: "a", name: "A <1>" }, { id: "b", name: "B" }], "https://x.test/s/");
  has("opml: one outline per entry", opml, 'xmlUrl="https://x.test/s/entry/b/changes.xml"');
  has("opml: names escaped", opml, 'text="A &lt;1&gt;"');
});

/* entry badge (#117) ------------------------------------------------------ */
await section("entry badge (#117)", async () => {
  const { badgeSvg, badgeSnippets, textWidth } = await import("./badge.mjs");
  const svg = badgeSvg({ id: "a", license: "CC-BY-4.0", licenseFamily: "cc-by", verified: "2026-10-13" });
  has("badge: license and read date", svg, "CC-BY-4.0 · read 2026-10-13");
  has("badge: accessible name", svg, 'aria-label="Free Game Dev Assets: CC-BY-4.0 · read 2026-10-13"');
  has("badge: colored by family", svg, 'fill="#00796b"');
  has("badge: unknown family is gray", badgeSvg({ id: "b", license: "custom", licenseFamily: "custom", verified: null }), 'fill="#5a6472"');
  has("badge: escaped", badgeSvg({ id: "c", license: "A<&>", verified: null }), "A&lt;&amp;&gt;");
  eq("badge: wider text, wider badge", textWidth("MMMM") > textWidth("iiii"), true);
  const s = badgeSnippets({ id: "a" }, "https://x.test/s/");
  eq("badge: markdown links the entry", s.markdown, "[![License read by Free Game Dev Assets](https://x.test/s/badge/a.svg)](https://x.test/s/entry/a/)");
  has("badge: html too", s.html, '<img src="https://x.test/s/badge/a.svg"');
});

/* plugin feed (#277) ------------------------------------------------------ */
await section("plugin feed (#277)", async () => {
  const { pluginEntry, pluginFeed, PLUGIN_FEED_FORMAT } = await import("./plugin-feed.mjs");
  const { schemaErrors } = await import("./schema-check.mjs");
  const fsm = (await import("node:fs")).default;
  const schema = JSON.parse(fsm.readFileSync(new URL("../plugin-feed.schema.json", import.meta.url), "utf8"));
  const base = { url: "https://x.test/", page: "entry/x/", category: "2d", license: "CC0", licenseFamily: "public-domain", attributionClass: "none", commercial: true, attribution_required: false, formats: ["PNG"], tags: [], status: "active", verified: "2026-11-01", summary: "s" };
  const addon = pluginEntry({ ...base, id: "addon", name: "Addon", formats: ["godot-addon"], tags: ["godot"] });
  eq("plugin feed: a Godot addon works only in Godot", addon.works_in.join(","), "godot");
  eq("plugin feed: a Godot addon is made for Godot", addon.made_for.join(","), "godot");
  const locked = pluginEntry({ ...base, id: "locked", name: "Locked", engine_lock: "unreal" });
  eq("plugin feed: an Unreal-locked entry works only in Unreal", locked.works_in.join(","), "unreal");
  const pack = pluginEntry({ ...base, id: "pack", name: "Pack", formats: ["PNG", "WAV"] });
  eq("plugin feed: an engine-agnostic pack works everywhere", pack.works_in.join(","), "godot,unity,unreal");
  eq("plugin feed: an engine-agnostic pack is made for none", pack.made_for.length, 0);
  eq("plugin feed: no attribution_string, null credit line", pack.credit_line, null);
  eq("plugin feed: optional fields are null, not missing", [pack.license_spdx, pack.publisher].join("|"), "|");
  eq("plugin feed: attribution_string is the credit line", pluginEntry({ ...base, id: "c", name: "C", attribution_required: true, attribution_string: "Art by {author}" }).credit_line, "Art by {author}");
  const feed = pluginFeed({
    entries: [{ ...base, id: "a", name: "A" }, { ...base, id: "gone", name: "Gone", status: "deprecated" }],
    version: "v2026.11.09", generatedAt: "2026-11-09T00:00:00Z", site: { siteUrl: "https://x.test/" },
    categories: { "2d": { label: "2D" } }, licenseFamilies: { "public-domain": "Public domain" },
  });
  eq("plugin feed: deprecated entries are left out", feed.entries.map((e) => e.id).join(","), "a");
  eq("plugin feed: format", feed.format, PLUGIN_FEED_FORMAT);
  eq("plugin feed: category labels", feed.categories["2d"], "2D");
  eq("plugin feed: matches its schema", schemaErrors(schema, feed).join("; "), "");
  eq("plugin feed: schema refuses an unknown entry key", schemaErrors(schema, { ...feed, entries: [{ ...feed.entries[0], extra: 1 }] }).length > 0, true);
});

await section("og card capture", async () => {
  const { chromeArgs, chromeCandidates, pngSize } = await import("./og-card.mjs");
  const ihdr = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(ihdr, 0);
  ihdr.write("IHDR", 12, "latin1");
  ihdr.writeUInt32BE(1200, 16);
  ihdr.writeUInt32BE(630, 20);
  eq("og card: PNG size read from IHDR", JSON.stringify(pngSize(ihdr)), '{"width":1200,"height":630}');
  eq("og card: not a PNG", pngSize(Buffer.from("GIF89a-not-a-png-at-all!")), null);
  eq("og card: too short", pngSize(ihdr.subarray(0, 20)), null);
  eq("og card: not a buffer", pngSize("png"), null);
  eq("og card: CHROME_PATH first", chromeCandidates("linux", { CHROME_PATH: "/x/chrome" })[0], "/x/chrome");
  eq("og card: linux looks on PATH", chromeCandidates("linux", {}).includes("google-chrome"), true);
  eq("og card: windows uses Program Files", chromeCandidates("win32", { PROGRAMFILES: "C:\\PF" })[0], "C:\\PF\\Google\\Chrome\\Application\\chrome.exe");
  const args = chromeArgs({ url: "http://127.0.0.1:1/", out: "/t/o.png", profileDir: "/t/p" });
  eq("og card: url is the last argument", args.at(-1), "http://127.0.0.1:1/");
  eq("og card: 1200x630 window", args.includes("--window-size=1200,630"), true);
  eq("og card: no scrollbar", args.includes("--hide-scrollbars"), true);
  eq("og card: light mode", args.includes("--blink-settings=preferredColorScheme=1"), true);
  eq("og card: fresh profile", args.includes("--user-data-dir=/t/p"), true);
});

await section("incremental catalog rendering", async () => {
  const entries = Array.from({ length: 125 }, (_, i) => ({ id: i + 1 }));
  eq("render batch: first batch is capped", batchEntries(entries, 60).length, 60);
  eq("render batch: first item is preserved", batchEntries(entries, 60)[0].id, 1);
  eq("render batch: source list is not mutated", entries.length, 125);
  eq("render batch: zero limit is empty", batchEntries(entries, 0).length, 0);
  eq("render batch: negative limit is empty", batchEntries(entries, -5).length, 0);
  const mixed = [["a", "2d"], ["b", "3d"], ["c", "x"], ["d", "2d"], ["e", "3d"]].map(([id, category]) => ({ id, category }));
  const ids = (list) => list.map((e) => e.id).join("");
  eq("render batch: grouped, a batch follows the category order", ids(displayOrder(mixed, ["3d", "2d"])), "beadc");
  eq("render batch: ungrouped, the order is kept", ids(displayOrder(mixed)), "abcde");
  eq("render batch: ordering leaves the source list alone", ids(mixed), "abcde");
  eq("render batch: next batch advances by size", nextBatchLimit(60, 125, 60), 120);
  eq("render batch: final batch clamps to total", nextBatchLimit(120, 125, 60), 125);
  eq("render batch: completed list stays capped", nextBatchLimit(125, 125, 60), 125);
  eq("render batch: invalid batch size defaults safely", nextBatchLimit(10, 25, 0), 11);
});

/* report (keep last) ------------------------------------------------------ */
if (failures.length) {
  console.error(`lib.test failed (${failures.length}):`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`lib.test ok: ${passed} assertions in ${sectionsRun} sections${ONLY ? ` matching "${ONLY}"` : ""}`);
