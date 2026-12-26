#!/usr/bin/env node
/**
 * Browser tests for the catalog page's own code (site/public/app.js and
 * shortlist.js, #350): search, filters, shared links, the shortlist, and a
 * load of one page of each other kind. Run after the build:
 *
 *   npm run build && npm run test:page
 *
 * They drive the built site in one headless Chrome (or Chromium, or Edge;
 * set CHROME_PATH to pick) over the DevTools protocol, with no dependencies.
 * Expected results are worked out here from data.json, never with the page's
 * own search module, and each test also fails on any script error. Every
 * test gets a fresh browser profile, so storage never carries over.
 *
 * TEST_ONLY=<words> runs only the tests whose name contains those words. An
 * argument names another built site to test. Without a browser the run is
 * skipped, except in CI, where that is a failure.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cdp, devtoolsUrl, findChrome, removeProfile } from "./lib/devtools.mjs";
import { createSiteServer, resolveRequest, slashRedirect } from "./serve.mjs";

const DIST = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), "dist"));
const TIMEOUT = 10000;
const BATCH = 60; // app.js RESULT_BATCH_SIZE

if (!fs.existsSync(path.join(DIST, "data.json"))) {
  console.error(`${DIST} has no data.json; run npm run build first`);
  process.exit(1);
}
const chrome = findChrome();
if (!chrome) {
  const inCi = Boolean(process.env.CI);
  console.error(`page.test ${inCi ? "failed" : "skipped"}: no Chrome, Chromium or Edge found (set CHROME_PATH)`);
  process.exit(inCi ? 1 : 0);
}

/* ------------------------------------------------- what the page should show */

const data = JSON.parse(fs.readFileSync(path.join(DIST, "data.json"), "utf8"));
const bodies = JSON.parse(fs.readFileSync(path.join(DIST, "search-bodies.json"), "utf8"));
const listed = data.entries.filter((e) => e.status !== "deprecated");
const idsOf = (list) => list.map((e) => e.id).sort();
const commercialOk = (e) => e.commercial === true || e.commercial === "varies";
const plain = (s) => String(s).toLowerCase();

/** A word that only one listed entry's Notes or Evidence contain, so finding it proves the body search. */
function bodyOnlyWord() {
  const inData = plain(JSON.stringify(data.entries));
  const owners = new Map();
  for (const [id, body] of Object.entries(bodies)) {
    for (const w of new Set(plain(body).match(/\b[a-z]{9,14}\b/g) || [])) owners.set(w, [...(owners.get(w) || []), id]);
  }
  const words = [...owners.keys()];
  for (const [w, ids] of owners) {
    if (ids.length === 1 && listed.some((e) => e.id === ids[0]) && !inData.includes(w) && words.filter((x) => x.includes(w)).length === 1) return { word: w, id: ids[0] };
  }
  throw new Error("no word is unique to one entry body");
}

/* ------------------------------------------------------------ small harness */

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
const show = (v) => JSON.stringify(v)?.slice(0, 300);
function eq(what, got, want) {
  if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: got ${show(got)}, want ${show(want)}`);
}
function ok(what, cond) {
  if (!cond) throw new Error(what);
}

// Runs in every page before its own scripts. The clipboard and downloads are
// recorded, never used: headless Chrome can share the desktop's clipboard.
const RECORDER = `
  window.__copied = [];
  Object.defineProperty(navigator, "clipboard", { value: { writeText: async (t) => { window.__copied.push(t); } } });
  window.__files = [];
  const makeUrl = URL.createObjectURL.bind(URL);
  URL.createObjectURL = (blob) => { window.__lastBlob = blob; return makeUrl(blob); };
  HTMLAnchorElement.prototype.click = function () {
    if (this.download) window.__files.push({ name: this.download, blob: window.__lastBlob });
    else HTMLElement.prototype.click.call(this);
  };`;

let c;
let origin;
// A path the test server answers with a 503.
let withheld = null;
const errorsBySession = new Map();

class Tab {
  constructor(context) {
    this.context = context;
  }

  async open(url) {
    const { targetId } = await c.send("Target.createTarget", { url: "about:blank", browserContextId: this.context });
    this.session = (await c.send("Target.attachToTarget", { targetId, flatten: true })).sessionId;
    errorsBySession.set(this.session, []);
    await Promise.all([
      this.send("Page.enable"),
      this.send("Runtime.enable"),
      this.send("Page.addScriptToEvaluateOnNewDocument", { source: RECORDER }),
      this.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false }),
      this.send("Emulation.setFocusEmulationEnabled", { enabled: true }),
      // No smooth scrolling: a page still moving would slide out from under a click.
      this.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] }),
    ]);
    await this.goto(url);
    return this;
  }

  send(method, params = {}) {
    return c.send(method, params, this.session);
  }

  async goto(url) {
    const loaded = c.once("Page.loadEventFired", this.session);
    await this.send("Page.navigate", { url: origin + url });
    await loaded;
  }

  async reload() {
    const loaded = c.once("Page.loadEventFired", this.session);
    await this.send("Page.reload");
    await loaded;
  }

  async eval(expression) {
    const r = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`in page: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
    return r.result.value;
  }

  /** Waits until the expression is truthy; a timeout names what never happened. */
  async until(what, expression) {
    const end = Date.now() + TIMEOUT;
    for (;;) {
      // Mid-navigation the page has no context to ask; ask again.
      const v = await this.eval(expression).catch(() => null);
      if (v) return v;
      if (Date.now() > end) throw new Error(`timed out waiting for: ${what}`);
      await new Promise((r) => setTimeout(r, 25));
    }
  }

  /** A real mouse click in the middle of the element, so anything covering it fails the test. */
  async click(selector) {
    const at = await this.eval(`(async () => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return "no element";
      el.scrollIntoView({ block: "center", behavior: "instant" });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const hit = document.elementFromPoint(x, y);
      if (!r.width) return "not visible";
      return el.contains(hit) || hit?.contains(el) ? { x, y } : "covered by " + (hit?.outerHTML || "nothing").slice(0, 80);
    })()`);
    if (typeof at === "string") throw new Error(`click ${selector}: ${at}`);
    for (const type of ["mousePressed", "mouseReleased"]) {
      await this.send("Input.dispatchMouseEvent", { type, x: at.x, y: at.y, button: "left", clickCount: 1 });
    }
  }

  async type(text) {
    await this.eval(`(() => { const s = document.querySelector("#search"); s.focus(); s.select(); })()`);
    await this.send("Input.insertText", { text });
  }

  async key(key, code = key, keyCode = 0) {
    const text = key === "Enter" ? { text: "\r" } : {};
    await this.send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: keyCode, ...text });
    await this.send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: keyCode });
  }

  /** Picks an option the way the keyboard or a list does: value, then change. */
  select(selector, value) {
    return this.eval(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (![...el.options].some((o) => o.value === ${JSON.stringify(value)} && !o.disabled)) throw new Error("no option ${value}");
      el.value = ${JSON.stringify(value)};
      el.dispatchEvent(new Event("change", { bubbles: true }));
    })()`);
  }

  back() {
    return this.eval("history.back()");
  }

  text(selector) {
    return this.eval(`document.querySelector(${JSON.stringify(selector)}).textContent.replace(/\\s+/g, " ").trim()`);
  }

  count() {
    return this.text("#result-count");
  }

  query() {
    return this.eval("location.search");
  }

  /** The ids of the cards on screen, in page order. */
  cards() {
    return this.eval(`[...document.querySelectorAll("#entry-grid .entry-card")].filter((el) => el.checkVisibility()).map((el) => el.dataset.id)`);
  }

  chips() {
    return this.eval(`[...document.querySelectorAll("#active-filters:not([hidden]) .chip-remove")].map((el) => el.dataset.clear)`);
  }

  /** Opens every batch, so the whole result is on the page. */
  async allCards() {
    while (await this.eval(`!document.querySelector(".show-more-results").hidden`)) await this.click(".show-more-results");
    return (await this.cards()).sort();
  }

  /** The unfiltered page: a preview of every category, so all sources count as shown. */
  whole() {
    return this.until("the whole catalog", `document.querySelector("#result-count").textContent === "${listed.length} of ${listed.length} sources shown" && location.search === ""`);
  }

  /** Types a search and waits until it has run over the notes too, which load on the first search. */
  async search(text) {
    await this.type(text);
    await this.until(`the search for ${text}`, `new URLSearchParams(location.search).get("q") === ${JSON.stringify(text)}`);
    await this.until("the notes", `performance.getEntriesByType("resource").some((r) => r.name.endsWith("/search-bodies.json") && r.responseEnd)`);
    await this.eval("new Promise((r) => setTimeout(r, 150))");
  }

  counts(n, pool = listed.length) {
    const want = n > BATCH ? `${n} of ${pool} sources match, first ${BATCH} shown` : `${n} of ${pool} sources shown`;
    return this.until(`the count to read "${want}"`, `document.querySelector("#result-count").textContent === ${JSON.stringify(want)}`);
  }
}

/* -------------------------------------------------------------------- load */

const dataNote = `[...document.querySelectorAll("#catalog .empty")].some((el) => el.textContent.includes("failed to load") && el.checkVisibility())`;

test("load: the page starts, with every listed source counted", async ({ open }) => {
  const t = await open("/");
  await t.whole();
  eq("no data warning", await t.eval(dataNote), false);
  const perCat = await t.eval(`Object.fromEntries([...document.querySelectorAll("#category-filters .chip")].map((el) => [el.dataset.cat, Number(el.querySelector(".chip-count").textContent)]))`);
  const want = { all: listed.length };
  for (const cat of Object.keys(data.categories)) want[cat] = listed.filter((e) => e.category === cat).length;
  eq("category counts", perCat, want);
});

test("load: without the data file the built list stays, with a note", async ({ open }) => {
  withheld = "/data.js";
  const t = await open("/");
  await t.until("the note", dataNote);
  ok("the prerendered cards are still there", (await t.cards()).length > 20);
});

test("load: an old #entry- link goes to the entry's page", async ({ open }) => {
  const t = await open(`/#entry-${listed[0].id}`);
  await t.until("the entry page", `location.pathname === "/entry/${listed[0].id}/"`);
});

/* ------------------------------------------------------------------ search */

test("search: typing filters the list, best match first", async ({ open }) => {
  const t = await open("/");
  const target = listed.find((e) => e.id === "kenney-smoke-particles") || listed[0];
  await t.search(target.name);
  const shown = await t.cards();
  eq("the entry named exactly that comes first", shown[0], target.id);
  ok("the list got shorter", shown.length < 60);
  eq("the count agrees with the cards", Number((await t.count()).split(" ")[0]), shown.length);
  eq("a search reads as a list", await t.eval(`[...new Set([...document.querySelectorAll("#entry-grid .entry-card")].filter((e) => e.checkVisibility()).map((e) => e.dataset.view))].join()`), "list");
});

test("search: every result has the word, and no source with it in its name is missing", async ({ open }) => {
  const t = await open("/");
  await t.search("dungeon");
  const shown = await t.allCards();
  const named = idsOf(listed.filter((e) => plain(e.name).includes("dungeon")));
  ok("some sources have the word in their name", named.length > 2);
  eq("named sources missing from the results", named.filter((id) => !shown.includes(id)), []);
  const byId = new Map(listed.map((e) => [e.id, e]));
  eq("results without the word", shown.filter((id) => !plain(JSON.stringify(byId.get(id)) + bodies[id]).includes("dungeon")), []);
});

test("search: a word found only in an entry's notes finds it", async ({ open }) => {
  const { word, id } = bodyOnlyWord();
  const t = await open("/");
  await t.type(word);
  await t.counts(1);
  eq(`the entry whose notes say "${word}"`, await t.cards(), [id]);
});

test("search: Escape clears it, Enter keeps it in the history", async ({ open }) => {
  const t = await open("/");
  await t.type("dungeon");
  await t.key("Enter", "Enter", 13);
  await t.until("the search in the URL", `location.search === "?q=dungeon"`);
  eq("Enter moves focus to the result count", await t.eval("document.activeElement.id"), "result-count");
  await t.back();
  await t.whole();
  eq("Back empties the box", await t.eval(`document.querySelector("#search").value`), "");
  await t.type("dungeon");
  await t.until("the search to run again", `location.search === "?q=dungeon"`);
  // Chrome clears a search field on Escape by itself; as a text field only the page does.
  await t.eval(`document.querySelector("#search").type = "text"`);
  await t.key("Escape", "Escape", 27);
  await t.whole();
  eq("Escape clears the URL", await t.query(), "");
});

test("search: nothing found offers the closest name and a way out", async ({ open }) => {
  const t = await open("/");
  await t.type("quaternious");
  await t.until("the empty state", `document.querySelector("#empty-state").checkVisibility()`);
  eq("no cards are left on screen", await t.cards(), []);
  ok("the request link carries the search", (await t.eval(`document.querySelector("#empty-request").href`)).includes("quaternious"));
  const name = await t.text("#empty-suggest [data-suggest]");
  ok(`a suggestion is close (${name})`, plain(name).includes("quaternius"));
  await t.click("#empty-suggest [data-suggest]");
  await t.until("the suggested search", `document.querySelector("#search").value === ${JSON.stringify(name)}`);
  ok("the suggestion finds something", (await t.cards()).length > 0);
  await t.type("zzzzqqq");
  await t.until("the empty state again", `document.querySelector("#empty-state").checkVisibility()`);
  await t.click("#empty-reset");
  await t.whole();
});

/* ----------------------------------------------------------------- filters */

test("filters: a category shows only its sources, and Back returns", async ({ open }) => {
  const t = await open("/");
  const audio = listed.filter((e) => e.category === "audio");
  await t.click(`#category-filters [data-cat="audio"]`);
  await t.counts(audio.length);
  eq("cards", await t.allCards(), idsOf(audio));
  eq("URL", await t.query(), "?cat=audio");
  eq("the chip is checked", await t.eval(`[...document.querySelectorAll('#category-filters [aria-checked="true"]')].map((e) => e.dataset.cat)`), ["audio"]);
  await t.back();
  await t.whole();
  eq("All is checked again", await t.eval(`[...document.querySelectorAll('#category-filters [aria-checked="true"]')].map((e) => e.dataset.cat)`), ["all"]);
});

test("filters: arrow keys move through the categories", async ({ open }) => {
  const t = await open("/");
  const cats = Object.keys(data.categories);
  await t.eval(`document.querySelector('#category-filters [data-cat="all"]').focus()`);
  await t.key("ArrowRight", "ArrowRight", 39);
  await t.counts(listed.filter((e) => e.category === cats[0]).length);
  eq("focus follows", await t.eval("document.activeElement.dataset.cat"), cats[0]);
  await t.key("End", "End", 35);
  await t.counts(listed.filter((e) => e.category === cats.at(-1)).length);
});

test("filters: commercial use and no credit narrow the list together", async ({ open }) => {
  const t = await open("/?cat=2d");
  const ok2d = listed.filter((e) => e.category === "2d" && commercialOk(e));
  await t.click("#filter-commercial");
  await t.counts(ok2d.length);
  eq("commercial cards", await t.allCards(), idsOf(ok2d));
  eq("the per-file note shows", await t.eval(`document.querySelector("#commercial-note").checkVisibility()`), true);
  await t.click("#filter-no-attr");
  const both = ok2d.filter((e) => e.attribution_required === false);
  ok("the second filter removes something", both.length < ok2d.length);
  await t.counts(both.length);
  eq("cards with both", await t.allCards(), idsOf(both));
  eq("chips", await t.chips(), ["category", "commercialOnly", "noAttr"]);
});

test("filters: license, format and status, with counts that keep their promise", async ({ open }) => {
  const t = await open("/");
  await t.eval(`document.querySelector(".more-filters").open = true`);
  const inFamily = (e) => e.licenseFamily === "public-domain";
  const promised = Number((await t.text(`#license-family option[value="public-domain"]`)).match(/\((\d+)\)$/)?.[1]);
  eq("the number beside the option", promised, listed.filter(inFamily).length);
  await t.select("#license-family", "public-domain");
  await t.counts(promised);
  const wav = data.filters.formatGroups.wav.formats;
  const both = listed.filter((e) => inFamily(e) && e.formats.some((f) => wav.includes(f)));
  await t.select("#format-group", "wav");
  await t.counts(both.length);
  eq("cards", await t.allCards(), idsOf(both));
  eq("More filters says how many are on", await t.text("#more-count"), "2 on");
  await t.click("#filter-active");
  const review = both.filter((e) => e.status !== "active");
  await t.counts(review.length);
  eq("cards without the active ones", await t.allCards(), idsOf(review));
});

test("filters: deprecated sources stay out until asked for", async ({ open }) => {
  const t = await open("/");
  const gone = data.entries.filter((e) => e.status === "deprecated");
  ok("the catalog has deprecated sources", gone.length > 0);
  await t.eval(`document.querySelector(".more-filters").open = true`);
  await t.click("#filter-deprecated");
  await t.counts(data.entries.length, data.entries.length);
  await t.click(`#category-filters [data-cat="${gone[0].category}"]`);
  ok("a deprecated card shows", (await t.allCards()).includes(gone[0].id));
});

test("filters: a chip removes its own filter, Clear filters keeps the search", async ({ open }) => {
  const t = await open("/?cat=3d&q=kenney&commercial=1&noattr=1");
  eq("chips", await t.chips(), ["category", "q", "commercialOnly", "noAttr"]);
  await t.click(`#active-filters [data-clear="category"]`);
  eq("the others stay", await t.chips(), ["q", "commercialOnly", "noAttr"]);
  eq("URL", await t.query(), "?q=kenney&commercial=1&noattr=1");
  eq("focus goes to the next chip", await t.eval("document.activeElement.dataset.clear"), "q");
  await t.click("#panel-clear");
  eq("only the search is left", await t.chips(), ["q"]);
  eq("the checkbox follows", await t.eval(`document.querySelector("#filter-commercial").checked`), false);
  await t.click(`#active-filters [data-clear="all"]`);
  await t.whole();
  eq("the search box is empty", await t.eval(`document.querySelector("#search").value`), "");
});

test("filters: long results open a batch at a time, in order", async ({ open }) => {
  const t = await open("/?cat=tools");
  const tools = listed.filter((e) => e.category === "tools");
  ok("tools has more than one batch", tools.length > BATCH);
  await t.counts(tools.length);
  const first = await t.cards();
  eq("the first batch", first.length, BATCH);
  await t.click(".show-more-results");
  const second = await t.cards();
  eq("the second batch", second.length, Math.min(BATCH * 2, tools.length));
  eq("the first batch did not move", second.slice(0, BATCH), first);
  eq("focus is on the first new card", await t.eval("document.activeElement.dataset.id"), second[BATCH]);
  eq("nothing is missing at the end", await t.allCards(), idsOf(tools));
});

test("filters: the sort reorders the list and is a step Back undoes", async ({ open }) => {
  const t = await open("/?cat=audio");
  const byName = await t.cards();
  await t.select("#sort", "verified");
  await t.until("the sort in the URL", `location.search.includes("sort=verified")`);
  const dates = (await t.cards()).map((id) => data.entries.find((e) => e.id === id).verified);
  eq("newest check first", dates, [...dates].sort().reverse());
  await t.back();
  await t.until("the old URL", `location.search === "?cat=audio"`);
  eq("the first order is back", await t.cards(), byName);
  eq("the menu follows", await t.eval(`document.querySelector("#sort").value`), "name");
});

test("filters: Cards or List holds after a reload", async ({ open }) => {
  const t = await open("/?cat=audio");
  const views = `[...new Set([...document.querySelectorAll("#entry-grid .entry-card")].filter((e) => e.checkVisibility()).map((e) => e.dataset.view))].join()`;
  for (const view of ["cards", "list"]) {
    await t.click(`#results-view [data-view="${view}"]`);
    eq(`${view} at once`, await t.eval(views), view);
    await t.reload();
    eq(`${view} after a reload`, await t.eval(views), view);
    eq("the pressed button", await t.eval(`document.querySelector('#results-view [aria-pressed="true"]')?.dataset.view`), view);
  }
});

/* ------------------------------------------------------------ shared links */

test("links: a shared link opens the same view", async ({ open, stranger }) => {
  const t = await open("/");
  await t.click(`#category-filters [data-cat="2d"]`);
  await t.click("#filter-commercial");
  await t.type("pixel");
  await t.until("the whole view in the URL", `location.search === "?cat=2d&q=pixel&commercial=1"`);
  await t.eval(`document.querySelector(".more-filters").open = true`);
  await t.select("#license-family", "public-domain");
  // The notes finish loading before the two views are compared.
  await t.send("Runtime.evaluate", { expression: `fetch("search-bodies.json").then((r) => r.text())`, awaitPromise: true });
  await t.click("#copy-view-link");
  await t.until("the confirmation", `document.querySelector("#view-actions-status").textContent === "Link copied"`);
  const [link] = await t.eval("window.__copied");
  ok("the link goes to the catalog section", link.startsWith(origin) && link.endsWith("#catalog"));
  const other = await stranger(link.slice(origin.length));
  const count = await t.count();
  await other.until(`the same count (${count})`, `document.querySelector("#result-count").textContent === ${JSON.stringify(count)}`);
  eq("cards", await other.allCards(), await t.allCards());
  eq("chips", await other.chips(), ["category", "q", "license", "commercialOnly"]);
  eq("search box", await other.eval(`document.querySelector("#search").value`), "pixel");
  eq("checkbox", await other.eval(`document.querySelector("#filter-commercial").checked`), true);
  eq("menu", await other.eval(`document.querySelector("#license-family").value`), "public-domain");
  eq("More filters is open, since one of its filters is set", await other.eval(`document.querySelector(".more-filters").open`), true);
});

test("links: values the page does not know are dropped", async ({ open }) => {
  const t = await open("/?sort=bogus&cat=nope&licence=zzz&commercial=yes&q=");
  await t.whole();
  eq("URL", await t.query(), "");
  const kept = await open("/?sort=bogus&cat=audio");
  await kept.counts(listed.filter((e) => e.category === "audio").length);
  eq("the good part stays", await kept.query(), "?cat=audio");
});

test("links: markup in a shared search stays text", async ({ open }) => {
  const nasty = `<img src=x onerror="window.__ran=1">`;
  const t = await open(`/?q=${encodeURIComponent(nasty)}`);
  await t.until("the chip", `document.querySelector('#active-filters [data-clear="q"]')?.textContent.includes("<img src=x")`);
  eq("nothing was inserted", await t.eval(`document.querySelectorAll("#active-filters img, #empty-state img").length + (window.__ran || 0)`), 0);
});

test("links: Back restores a filter under More filters and opens it", async ({ open }) => {
  const t = await open("/?cat=audio&licence=public-domain");
  await t.eval(`document.querySelector(".more-filters").open = true`);
  await t.click(`#category-filters [data-cat="3d"]`);
  await t.click(`#active-filters [data-clear="license"]`);
  await t.eval(`document.querySelector(".more-filters").open = false`);
  await t.back();
  await t.until("the earlier view", `location.search === "?cat=audio&licence=public-domain"`);
  eq("menu", await t.eval(`document.querySelector("#license-family").value`), "public-domain");
  eq("More filters is open", await t.eval(`document.querySelector(".more-filters").open`), true);
});

test("links: the CSV and JSON downloads hold the view's sources", async ({ open }) => {
  const t = await open("/?cat=audio&commercial=1");
  const want = idsOf(listed.filter((e) => e.category === "audio" && commercialOk(e)));
  await t.click(`[data-results-export="json"]`);
  await t.click(`[data-results-export="csv"]`);
  const files = await t.eval(`Promise.all(window.__files.map(async (f) => ({ name: f.name, text: await f.blob.text() })))`);
  eq("file names", files.map((f) => f.name), ["free-game-dev-assets.json", "free-game-dev-assets.csv"]);
  eq("JSON", idsOf(JSON.parse(files[0].text)), want);
  eq("CSV rows", want.filter((id) => !new RegExp(`^"?${id}"?,`, "m").test(files[1].text)), []);
});

/* --------------------------------------------------------------- shortlist */

const star = (id) => `#entry-${id} .shortlist-toggle`;
const listNames = `[...document.querySelectorAll("#shortlist-items li a")].map((a) => a.textContent)`;

test("shortlist: a starred source is listed, and still there after a reload", async ({ open }) => {
  const [a, b] = listed.filter((e) => e.category === "audio").sort((x, y) => x.name.localeCompare(y.name));
  const t = await open("/?cat=audio");
  eq("the panel is hidden while empty", await t.eval(`document.querySelector("#shortlist").checkVisibility()`), false);
  await t.click(star(a.id));
  await t.click(star(b.id));
  eq("names", await t.eval(listNames), [a.name, b.name]);
  eq("the button says so", await t.eval(`[document.querySelector("${star(a.id)}").getAttribute("aria-pressed"), document.querySelector("${star(a.id)}").textContent]`), ["true", "On shortlist"]);
  await t.reload();
  eq("count after a reload", await t.text("#shortlist-count"), "2");
  eq("names after a reload", await t.eval(listNames), [a.name, b.name]);
  eq("the button after a reload", await t.eval(`document.querySelector("${star(a.id)}").getAttribute("aria-pressed")`), "true");
  await t.click(star(a.id));
  eq("a second click takes it off", await t.eval(listNames), [b.name]);
  await t.click(`[data-shortlist-remove="${b.id}"]`);
  eq("the panel hides when empty", await t.eval(`document.querySelector("#shortlist").checkVisibility()`), false);
  eq("nothing is stored", await t.eval(`localStorage.getItem("fgda:shortlist")`), "[]");
});

test("shortlist: works on cards the page builds later, and through searches", async ({ open }) => {
  const t = await open("/");
  const prerendered = await t.eval(`[...document.querySelectorAll("#entry-grid .entry-card")].map((el) => el.dataset.id)`);
  const late = listed.find((e) => e.category === "tools" && !prerendered.includes(e.id));
  await t.type(late.name);
  await t.until("its card", `document.querySelector("#entry-${late.id}")?.checkVisibility()`);
  await t.click(star(late.id));
  await t.type("dungeon");
  await t.until("another search", `location.search === "?q=dungeon"`);
  // Taken off while its card is out of the page.
  await t.click(`[data-shortlist-remove="${late.id}"]`);
  await t.type(late.name);
  await t.until("its card again", `document.querySelector("#entry-${late.id}")?.checkVisibility()`);
  eq("the button is up to date", await t.text(star(late.id)), "Add to shortlist");
});

test("shortlist: another tab follows, and unknown ids drop out", async ({ open }) => {
  const [a, b] = listed;
  const t = await open("/");
  await t.eval(`localStorage.setItem("fgda:shortlist", JSON.stringify(["${a.id}", "gone-from-the-catalog", "constructor"]))`);
  await t.reload();
  eq("only the real one", await t.eval(listNames), [a.name]);
  const second = await open(`/entry/${b.id}/`);
  await second.click(`[data-shortlist="${b.id}"]`);
  await t.until("the first tab to list both", `document.querySelector("#shortlist-count").textContent === "2"`);
  eq("names", await t.eval(listNames), [a.name, b.name]);
});

test("shortlist: the credits file holds the credit line, and Clear empties it", async ({ open }) => {
  const credit = listed.find((e) => e.attribution_required === true && e.attribution_string && !/[{"&<]/.test(e.attribution_string));
  const none = listed.find((e) => e.licenseFamily === "public-domain" && e.attribution_required === false && e.status === "active");
  const t = await open("/");
  await t.eval(`localStorage.setItem("fgda:shortlist", ${JSON.stringify(JSON.stringify([credit.id, none.id]))})`);
  await t.reload();
  ok("the panel says who needs credit", (await t.text("#shortlist-owes")).includes(credit.name));
  for (const format of ["md", "txt"]) await t.click(`[data-shortlist-action="${format}"]`);
  const files = await t.eval(`Promise.all(window.__files.map(async (f) => ({ name: f.name, text: await f.blob.text() })))`);
  eq("file names", files.map((f) => f.name), ["CREDITS.md", "CREDITS.txt"]);
  for (const f of files) ok(`${f.name} has the credit line`, f.text.includes(credit.attribution_string));
  await t.click(`[data-shortlist-action="clear"]`);
  eq("the panel hides", await t.eval(`document.querySelector("#shortlist").checkVisibility()`), false);
  await t.reload();
  eq("still empty after a reload", await t.text("#shortlist-count"), "0");
});

/* ------------------------------------------------------------- other pages */

test("pages: one of each other kind loads without a script error", async ({ open }) => {
  const id = listed[0].id;
  const stack = fs.readdirSync(path.join(DIST, "stack"), { withFileTypes: true }).find((d) => d.isDirectory()).name;
  const urls = [`/entry/${id}/`, `/category/audio/`, `/stack/${stack}/`, "/guide/licenses/", "/freshness/", "/alternatives/"];
  const t = await open("/audit/");
  for (const url of urls) {
    await t.goto(url);
    ok(`${url} has a heading`, await t.eval(`document.querySelector("h1")?.textContent.trim().length > 0`));
  }
});

test("pages: a mistyped address suggests the entry meant", async ({ open }) => {
  const target = listed.find((e) => e.id === "kenney-smoke-particles") || listed[0];
  const t = await open(`/entry/${target.id.slice(0, -2)}/`);
  await t.until("the suggestion", `document.querySelector('#suggestions a[href$="entry/${target.id}/"]')?.checkVisibility()`);
});

test("pages: the credits audit recognizes a source by its address", async ({ open }) => {
  const known = listed.find((e) => e.id === "kenney-smoke-particles") || listed[0];
  const t = await open("/audit/");
  await t.eval(`document.querySelector("#audit-input").value = ${JSON.stringify(known.url)}`);
  await t.click('#audit-form [type="submit"]');
  await t.until("one match", `document.querySelectorAll("li.audit-match").length === 1`);
});

/* --------------------------------------------------------------------- run */

async function main() {
  const only = plain(process.env.TEST_ONLY || "").split(/\s+/).filter(Boolean);
  const chosen = tests.filter((t) => only.every((w) => plain(t.name).includes(w)));
  if (!chosen.length) throw new Error(`no test name contains "${process.env.TEST_ONLY}"`);
  const site = createSiteServer(DIST);
  // The 404 page loads everything from the live site's address, so that it
  // works at any depth; here that address is this server.
  const notFound = fs.readFileSync(path.join(DIST, "404.html"), "utf8");
  const server = http.createServer((req, res) => {
    if (req.url === withheld) res.writeHead(503).end();
    else if (req.method === "GET" && !path.extname(req.url.split("?")[0]) && !slashRedirect(DIST, req.url) && !resolveRequest(DIST, req.url)) {
      res.writeHead(404, { "content-type": "text/html; charset=utf-8" }).end(notFound.replaceAll(data.site.siteUrl, `${origin}/`));
    } else site.emit("request", req, res);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), "page-test-"));
  const child = spawn(chrome, [
    "--headless=new", "--disable-gpu", "--mute-audio", "--no-first-run", "--no-default-browser-check", "--disable-extensions",
    // Nothing but the local site is reachable, so a test never counts as a visit.
    "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1",
    "--remote-debugging-port=0", `--user-data-dir=${profileDir}`, "about:blank",
  ], { stdio: ["ignore", "ignore", "pipe"] });
  child.stderr.resume();
  let failed = 0;
  try {
    const ws = new WebSocket(await devtoolsUrl(profileDir, child));
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve, { once: true });
      ws.addEventListener("error", () => reject(new Error("DevTools WebSocket failed")), { once: true });
    });
    c = cdp(ws);
    ws.addEventListener("message", (ev) => {
      const { method, params, sessionId } = JSON.parse(ev.data);
      const errors = errorsBySession.get(sessionId);
      if (!errors) return;
      if (method === "Runtime.exceptionThrown") errors.push(params.exceptionDetails.exception?.description || params.exceptionDetails.text);
      if (method === "Runtime.consoleAPICalled" && params.type === "error") errors.push(params.args.map((a) => a.value ?? a.description).join(" "));
    });
    for (const { name, fn } of chosen) {
      withheld = null;
      const contexts = [];
      const tabs = [];
      const context = async () => {
        const { browserContextId } = await c.send("Target.createBrowserContext");
        contexts.push(browserContextId);
        return browserContextId;
      };
      const own = await context();
      const openIn = async (where, url) => {
        const tab = new Tab(where);
        tabs.push(tab);
        return tab.open(url);
      };
      let error = null;
      try {
        await fn({ open: (url) => openIn(own, url), stranger: async (url) => openIn(await context(), url) });
      } catch (e) {
        error = e.message;
      }
      const thrown = tabs.flatMap((t) => errorsBySession.get(t.session) || []);
      if (error || thrown.length) {
        failed += 1;
        console.error(`FAIL ${name}`);
        if (error) console.error(`  ${error}`);
        for (const e of new Set(thrown)) console.error(`  script error: ${e.split("\n").slice(0, 3).join(" ")}`);
      }
      for (const id of contexts) await c.send("Target.disposeBrowserContext", { browserContextId: id });
    }
    await c.send("Browser.close").catch(() => {});
    ws.close();
  } finally {
    child.kill();
    server.closeAllConnections?.();
    server.close();
    await removeProfile(profileDir);
  }
  if (failed) {
    console.error(`page.test failed: ${failed} of ${chosen.length} tests`);
    process.exit(1);
  }
  console.log(`page.test ok: ${chosen.length} browser tests`);
}

await main();
