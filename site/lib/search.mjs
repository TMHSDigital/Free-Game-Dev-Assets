/**
 * The catalog page's search, filter and URL logic, and the 404 page's
 * closest-entry guess, as pure functions. The build copies this file into
 * site/dist as search.js; app.js and not-found.js import it there, and
 * lib.test.mjs tests it here. Its one import, shared.mjs, sits beside it in
 * both places.
 */
import { PERSPECTIVES, VERIFIED_AGING_DAYS, VERIFIED_FRESH_DAYS, verifiedAge } from "./shared.mjs";

// Searchable words per perspective (shared.mjs PERSPECTIVES).
export const PERSPECTIVE_SEARCH = Object.fromEntries(Object.entries(PERSPECTIVES).map(([k, v]) => [k, v.search]));

// Hyphens and underscores read as spaces: "first person" finds the "first-person" tag.
export function normalize(text) {
  return String(text).toLowerCase().replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Hyphenated compounds written as one word: "low-poly sci-fi" gives
 * "lowpoly scifi", so a reader who types the joined form finds them too.
 */
export function joinedCompounds(text) {
  const out = [];
  for (const m of String(text).toLowerCase().matchAll(/[\p{L}\p{N}]+(?:[-_][\p{L}\p{N}]+)+/gu)) out.push(m[0].replace(/[-_]/g, ""));
  return out.join(" ");
}

/**
 * An entry's searchable text in three fields. Name, publisher and tags are
 * what a reader means by a word, so a hit there ranks above one in the other
 * metadata, which ranks above a summary-only hit. Tags no longer repeat the
 * publisher or license (V19, V21), so those fields are searched directly.
 */
export const FIELD_WEIGHTS = [3, 2, 1, 0.5];
/**
 * `body` is the entry's Notes and Evidence as plain text (search-bodies.json,
 * loaded on the first search; #92). It is the last and lightest field, so a
 * body-only hit ranks below every metadata or summary hit.
 */
export function searchFields(e, body = "") {
  const field = (text) => normalize(`${text} ${joinedCompounds(text)}`);
  return [
    field([e.name, e.publisher || "", ...(e.tags || [])].join(" ")),
    field([e.license, e.category, PERSPECTIVE_SEARCH[e.camera_perspective] || "", ...(e.formats || []), ...(e.delivery || []), ...(e.subcategories || [])].join(" ")),
    field(e.summary || ""),
    body ? normalize(body) : "",
  ];
}

/**
 * An entry body as searchable text: Markdown link and emphasis syntax and
 * URLs dropped, headings kept as words. Built once per entry by build.mjs.
 */
export function bodySearchText(md) {
  return String(md)
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[#*_`>]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * A few words readers use for the same thing as the catalog's own wording.
 * A query word also matches each listed phrase (normalized text, so a phrase
 * may hold a space).
 */
export const SYNONYMS = {
  sfx: ["sound effect"],
  bgm: ["music"],
  model: ["mesh"],
  mesh: ["model"],
  tileset: ["tilemap", "tile set"],
  tilemap: ["tileset", "tile map"],
  // Tag spellings merged in site/value-aliases.json (#96): the old spelling
  // still finds the entries that now carry the kept one.
  ps1: ["psx"],
  gui: ["ui"],
  l10n: ["localization"],
  a11y: ["accessibility"],
  walking: ["locomotion"],
  running: ["locomotion"],
  japanese: ["cjk"],
  // The catalog is in American spelling; British queries find the same entries.
  licence: ["license"],
  licences: ["licenses"],
  licenced: ["licensed"],
  colour: ["color"],
  colours: ["colors"],
  grey: ["gray"],
  armour: ["armor"],
  neighbour: ["neighbor"],
  artefact: ["artifact"],
  artefacts: ["artifacts"],
  greybox: ["graybox"],
  greyscale: ["grayscale"],
};

/**
 * Merged tag spellings of more than one word (#96): the query phrase folds to
 * the kept tag before it is split, so "pixel-art" finds every "pixel" entry,
 * not only those that also say "art" somewhere.
 */
export const QUERY_FOLDS = [
  [/\bpixel art\b/g, "pixel"],
  [/\bgodot 4\b/g, "godot"],
];

/**
 * One test per query word. A word matches at the start of a word in the
 * text, never inside one: "ui" finds "UI kit" but not "build", "art" finds
 * "artwork" but not "earth". A plural query word also matches its singular,
 * since tags are stored one way: "buttons" finds the "button" tag. Each form
 * also matches its SYNONYMS.
 */
export function wordTest(word) {
  const forms = [word];

  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) {
    forms.push(word.slice(0, -1));
  }

  for (const f of [...forms]) {
    forms.push(...(SYNONYMS[f] || []));
  }

  const alt = forms
    .map((f) => f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");

  return new RegExp(`(?:^|[^\\p{L}\\p{N}])(?:${alt})`, "u");
}

export function queryTests(q) {
  let text = normalize(q);
  for (const [re, kept] of QUERY_FOLDS) text = text.replace(re, kept);
  // Quotes, commas and question marks around a word are how people type a
  // search, not part of the word (#338). Inner characters stay, and so do a
  // leading "." and a trailing "+" or "#": ".io", "c++" and "c#" still work.
  return text
    .split(" ")
    .map((w) => w.replace(/^["'“”‘’([{,;:!?*]+/, "").replace(/["'“”‘’)\]},;:!?*.]+$/, ""))
    .filter(Boolean)
    .map(wordTest);
}

/**
 * 0 when the entry misses any query word. Every word must match somewhere,
 * in any order, so "top down" and "arms fps" work. Each word scores by the
 * best field it matched in, so name and tag hits rank first.
 */
export function scoreFields(fields, tests) {
  if (!tests.length) return 1;
  let score = 0;
  for (const re of tests) {
    const i = fields.findIndex((f) => re.test(f));
    if (i === -1) return 0;
    score += FIELD_WEIGHTS[i];
  }
  return score;
}

/**
 * Every filter except the category and the search words. `now` (ms) dates
 * the freshness filter: an entry passes `fresh` when its license was read at
 * most FRESH_DAYS[fresh] days before it.
 */
export function passesFilters(entry, state, formatGroups = {}, now = Date.now()) {
  if (state.fresh && state.fresh !== "any") {
    const { days } = verifiedAge(entry.verified, now);
    if (days === null || days > (FRESH_DAYS[state.fresh] ?? Infinity)) return false;
  }
  if (entry.status === "active" && !state.active) return false;
  if (entry.status === "needs-review" && !state.review) return false;
  if (entry.status === "per-item" && state.perItem === false) return false;
  if (entry.status === "deprecated" && !state.deprecated) return false;
  if (state.commercialOnly && entry.commercial !== true && entry.commercial !== "varies") return false;
  if (state.noAttr && entry.attribution_required !== false) return false;
  if (state.perspective !== "any" && entry.camera_perspective !== state.perspective) return false;
  if (state.license !== "any" && entry.licenseFamily !== state.license) return false;
  if (state.engine && state.engine !== "any" && !worksInEngine(entry, state.engine)) return false;
  if (state.delivery && state.delivery !== "any") {
    const wanted = DELIVERY_GROUPS[state.delivery]?.delivery || [];
    if (!(entry.delivery || []).some((d) => wanted.includes(d))) return false;
  }
  if (state.format !== "any") {
    const wanted = formatGroups[state.format]?.formats || [];
    if (!(entry.formats || []).some((f) => wanted.includes(f))) return false;
  }
  return true;
}

/**
 * The engine filter. An entry is hidden when it only works in another
 * engine: its license is locked to one (engine_lock), or everything it
 * ships is native to one (nativeEngines). Entries made for the chosen
 * engine sort first. Everything else is engine-agnostic and stays listed.
 *
 * `formats` are the engine-native values: a project, addon, plugin or
 * shader that only that engine opens. They are matched against an entry's
 * `formats` and `delivery` together (engineValues), since #97 moved the
 * project, addon and plugin kinds into `delivery`.
 */
export const ENGINES = {
  godot: { label: "Godot", tags: ["godot"], formats: ["godot-project", "godot-addon", "gdextension", "gdshader"] },
  unity: { label: "Unity", tags: ["unity"], formats: ["unity-package"] },
  unreal: { label: "Unreal Engine", tags: ["unreal-engine"], formats: ["unreal-project", "unreal-plugin"] },
};

/** An entry's formats and delivery kinds, the values engine matching reads. */
const engineValues = (entry) => [...(entry.formats || []), ...(entry.delivery || [])];

/**
 * Formats that ride along with an engine-native one without making an entry
 * portable: an Unreal plugin's C++ source, the Godot editor's desktop app.
 */
const ENGINE_COMPANION_FORMATS = new Set(["C++", "desktop-app"]);

/**
 * The engines an entry is native to, or [] when it is engine-agnostic.
 * Plugins and addons (godot-addon, gdextension, unreal-plugin) make an
 * entry native whatever else it lists, since the files only load in that
 * engine. Otherwise an entry is native only when every format it lists
 * belongs to an engine: [WAV, Godot] is a sound pack with a Godot demo,
 * usable anywhere, while [gdshader, Godot] is a Godot project.
 */
export function nativeEngines(entry) {
  const formats = engineValues(entry);
  const engines = Object.keys(ENGINES).filter((k) => formats.some((f) => ENGINES[k].formats.includes(f)));
  if (!engines.length) return [];
  if (formats.some((f) => ["godot-addon", "gdextension", "unreal-plugin"].includes(f))) return engines;
  const portable = formats.some((f) => !ENGINE_COMPANION_FORMATS.has(f) && !Object.values(ENGINES).some((e) => e.formats.includes(f)));
  return portable ? [] : engines;
}

/** False when the entry only works in an engine other than `engine`: by license (engine_lock) or by format. */
export function worksInEngine(entry, engine) {
  if (!ENGINES[engine]) return true;
  if (entry.engine_lock && entry.engine_lock !== engine) return false;
  const native = nativeEngines(entry);
  return !native.length || native.includes(engine);
}

/** 0 when an entry is made for `engine` (tagged for it, native to it or locked to it), else 1. */
export function engineRank(entry, engine) {
  const e = ENGINES[engine];
  if (!e) return 0;
  if (entry.engine_lock === engine) return 0;
  if (engineValues(entry).some((f) => e.formats.includes(f))) return 0;
  return (entry.tags || []).some((t) => e.tags.includes(t)) ? 0 : 1;
}

/** The catalog's sort orders, by `sort` value. Ties fall back to the name. */
export const SORTS = {
  name: (a, b) => a.name.localeCompare(b.name),
  license: (a, b) =>
    (a.licenseRank ?? 3) - (b.licenseRank ?? 3) ||
    a.license.localeCompare(b.license) ||
    a.name.localeCompare(b.name),
  verified: (a, b) =>
    String(b.verified || "").localeCompare(String(a.verified || "")) ||
    a.name.localeCompare(b.name),
  added: (a, b) =>
    String(b.added || "").localeCompare(String(a.added || "")) ||
    a.name.localeCompare(b.name),
};

/** The chosen sort as a comparator, with entries made for the chosen engine first. */
export function sorterFor(state) {
  const by = SORTS[state.sort] || SORTS.name;
  if (!state.engine || state.engine === "any") return by;
  return (a, b) => engineRank(a, state.engine) - engineRank(b, state.engine) || by(a, b);
}

/**
 * Grouping by category is only meaningful under the default sort with no
 * category filter: sorting by date or license inside category buckets would
 * hide the order the reader asked for.
 */
export function shouldGroup(state) {
  return state.sort === "name" && state.category === "all";
}

/**
 * One pass over the catalog for the current state. `passes(entry)` applies
 * every filter but the category; `score(entry)` is the search score (0 is no
 * match, 1 when there is no query); `hasQuery` says a search is active.
 *
 * The pool is what passes every filter but the category, and the chip counts
 * are taken from it: counting with the category applied would make every
 * chip read 0 except the selected one. Under the default sort a search ranks
 * by score, ties by name; otherwise the chosen sort applies.
 */
export function computeResults(entries, state, { passes, score, hasQuery }) {
  const scores = new Map();
  const pool = [];
  for (const e of entries) {
    if (!passes(e)) continue;
    const s = score(e);
    if (!s) continue;
    scores.set(e.id, s);
    pool.push(e);
  }
  const counts = new Map();
  for (const e of pool) counts.set(e.category, (counts.get(e.category) || 0) + 1);
  const list = state.category === "all" ? pool.slice() : pool.filter((e) => e.category === state.category);
  const ranked = state.sort === "name" && hasQuery;
  if (ranked) {
    // Equal scores fall back to the name sort, engine picks first.
    const tie = sorterFor({ ...state, sort: "name" });
    list.sort((a, b) => scores.get(b.id) - scores.get(a.id) || tie(a, b));
  } else list.sort(sorterFor(state));
  return { list, counts, total: pool.length, ranked };
}

/**
 * When this key changes, app.js re-places every card. Under a plain sort
 * the order of all cards depends only on the grouping, the sort and the
 * engine (filters just toggle visibility); a ranked search reorders on every
 * new result list.
 */
export function placementKey(state, { ranked, group, list }) {
  if (ranked) return `rank:${group}:${list.map((e) => e.id).join(",")}`;
  return `${group ? "group" : "flat"}:${state.sort}:${state.engine || "any"}`;
}

/**
 * The "Request an asset" issue form, its title pre-filled with the search
 * that found nothing: `[gap] pixel cars (in 2D)`. Only the title is filled;
 * the form's own fields are left for the reporter.
 */
export function gapIssueUrl(repo, query, categoryLabel = "") {
  const q = String(query || "").replace(/\s+/g, " ").trim().slice(0, 100);
  const title = `[gap] ${q}${categoryLabel ? `${q ? " " : ""}(in ${categoryLabel})` : ""}`.trim();
  return `${repo}/issues/new?template=request-asset.yml&title=${encodeURIComponent(title)}`;
}

/**
 * The Delivery filter's choices (#97): how a source reaches you, grouped from
 * the `delivery` values in site/format-vocabulary.json (a test checks every
 * value sits in exactly one group).
 */
export const DELIVERY_GROUPS = Object.freeze({
  desktop: { label: "Desktop app", delivery: ["desktop-app"] },
  web: { label: "Web app", delivery: ["web-app"] },
  mobile: { label: "Mobile app", delivery: ["mobile-app"] },
  cli: { label: "Command line", delivery: ["cli"] },
  library: { label: "Code library or middleware", delivery: ["library", "npm-package", "middleware"] },
  godot: { label: "Godot addon or project", delivery: ["godot-addon", "gdextension", "godot-project"] },
  unreal: { label: "Unreal plugin or project", delivery: ["unreal-plugin", "unreal-project"] },
  unity: { label: "Unity package", delivery: ["unity-package"] },
  blender: { label: "Blender add-on", delivery: ["blender-extension"] },
});

/**
 * Every catalog filter, in the order the URL writes them (#252). The page's
 * defaults, the URL keys, the controls it binds and syncs, and the chips
 * that show an active filter all come from here, so a new filter is one row
 * plus its control in index.html.
 * - `kind: "choice"`: a <select> (`control`); the chip reads `${chip}: label`.
 *   `options` lists fixed choices; without it app.js supplies them from data.
 * - `kind: "switch"`: a checkbox; written to the URL as 1 or 0. The chip
 *   shows `chipOn` when it is on, `chipOff` when it is off, where set.
 * `category` has chips of its own instead of a control.
 */
export const FILTERS = Object.freeze([
  { field: "category", urlKey: "cat", kind: "choice", default: "all", chip: "category" },
  { field: "sort", urlKey: "sort", kind: "choice", default: "name", control: "#sort", chip: "sort" },
  { field: "perspective", urlKey: "view", kind: "choice", default: "any", control: "#perspective", chip: "view" },
  { field: "license", urlKey: "licence", kind: "choice", default: "any", control: "#license-family", chip: "license" },
  { field: "format", urlKey: "format", kind: "choice", default: "any", control: "#format-group", chip: "format" },
  {
    field: "delivery", urlKey: "delivery", kind: "choice", default: "any", control: "#delivery", chip: "delivery",
    options: Object.fromEntries(Object.entries(DELIVERY_GROUPS).map(([k, g]) => [k, g.label])),
  },
  { field: "engine", urlKey: "engine", kind: "choice", default: "any", control: "#engine", chip: "engine" },
  {
    field: "fresh", urlKey: "fresh", kind: "choice", default: "any", control: "#fresh", chip: "license read",
    options: { "6m": `in the last ${VERIFIED_FRESH_DAYS} days`, "12m": `in the last ${VERIFIED_AGING_DAYS} days` },
  },
  { field: "active", urlKey: "active", kind: "switch", default: true, control: "#filter-active", chipOff: "hiding active" },
  { field: "review", urlKey: "review", kind: "switch", default: true, control: "#filter-review", chipOff: "hiding needs-review" },
  { field: "perItem", urlKey: "peritem", kind: "switch", default: true, control: "#filter-peritem", chipOff: "hiding per-item" },
  { field: "deprecated", urlKey: "deprecated", kind: "switch", default: false, control: "#filter-deprecated", chipOn: "showing deprecated" },
  { field: "commercialOnly", urlKey: "commercial", kind: "switch", default: false, control: "#filter-commercial", chipOn: "commercial OK or per-file review" },
  { field: "noAttr", urlKey: "noattr", kind: "switch", default: false, control: "#filter-no-attr", chipOn: "no attribution only" },
]);

/**
 * The chips for what is filtering the list (#263): the category, the search
 * words, then one per FILTERS row that differs from its default. `labels`
 * maps a choice field to { value: label } for choices that come from data;
 * an unknown value shows as written. The `q` chip is not a filter: callers
 * leave it out of the Filters (n) count.
 */
export function activeFilterChips(state, defaults, labels = {}) {
  const chips = [];
  const labelOf = (f, v) => (f.options || labels[f.field] || {})[v] || v;
  const category = FILTERS[0];
  if (state.category !== defaults.category) chips.push({ key: "category", label: `${category.chip}: ${labelOf(category, state.category)}` });
  if (String(state.q || "").trim()) chips.push({ key: "q", label: `search: ${state.q.trim()}` });
  for (const f of FILTERS.slice(1)) {
    const v = state[f.field];
    if (v === defaults[f.field]) continue;
    if (f.kind === "choice") chips.push({ key: f.field, label: `${f.chip}: ${labelOf(f, v)}` });
    else if (v && f.chipOn) chips.push({ key: f.field, label: f.chipOn });
    else if (!v && f.chipOff) chips.push({ key: f.field, label: f.chipOff });
  }
  return chips;
}

/**
 * How many results each filter choice would give, the other filters held as
 * they are: the numbers beside every option in the sidebar. `passes(e, s)`
 * tests an entry against a state; `inScope(e)` is what no option changes
 * (the category and the search). Choices count against a state with their
 * own field cleared; a switch counts what the list would be with it on, and
 * a status switch counts that status alone.
 *
 * Returns { [field]: { [value]: n } } for choices and { [field]: n } for
 * switches. The sort and category have no counts here (computeResults
 * counts categories).
 */
export function facetCounts(entries, state, { passes, inScope, choices }) {
  const pool = entries.filter(inScope);
  const out = {};
  for (const f of FILTERS) {
    if (!f.control || f.field === "sort") continue;
    if (f.kind === "choice") {
      const base = { ...state, [f.field]: f.default };
      const rows = pool.filter((e) => passes(e, base));
      const counts = { [f.default]: rows.length };
      for (const v of Object.keys(choices[f.field] || f.options || {})) {
        const s = { ...base, [f.field]: v };
        counts[v] = rows.reduce((n, e) => n + (passes(e, s) ? 1 : 0), 0);
      }
      out[f.field] = counts;
      continue;
    }
    const status = STATUS_SWITCHES[f.field];
    const on = { ...state, [f.field]: true };
    out[f.field] = pool.reduce((n, e) => n + ((!status || e.status === status) && passes(e, on) ? 1 : 0), 0);
  }
  return out;
}

/** The status each status switch shows or hides. */
const STATUS_SWITCHES = Object.freeze({ active: "active", review: "needs-review", perItem: "per-item", deprecated: "deprecated" });

/** Days since `verified` each `fresh` choice allows: the freshness page's bands. */
export const FRESH_DAYS = Object.freeze({ "6m": VERIFIED_FRESH_DAYS, "12m": VERIFIED_AGING_DAYS });

/**
 * The filter state of the catalog page and its defaults. The page starts
 * from it, and the URL holds only what differs from it.
 */
export const FILTER_DEFAULTS = Object.freeze({
  q: "",
  ...Object.fromEntries(FILTERS.map((f) => [f.field, f.default])),
});

/** Choice params: URL key -> state field, in the order the URL writes them (after q). */
export const CHOICES = FILTERS.filter((f) => f.kind === "choice").map((f) => [f.urlKey, f.field]);
/** On/off params: URL key -> state field, written as 1 or 0. */
export const SWITCHES = FILTERS.filter((f) => f.kind === "switch").map((f) => [f.urlKey, f.field]);

/** Longest search query kept from a URL or the search box. */
export const MAX_QUERY = 200;

/**
 * State from a query string. A hand-edited or stale link can carry values the
 * page has no control for; each one falls back to its default, and the page
 * then rewrites the URL without it. `allowed` supplies each field's legal values.
 */
export function readState(search, defaults, allowed) {
  const p = new URLSearchParams(search);
  const state = { ...defaults };
  for (const [key, field] of CHOICES) {
    const v = p.get(key);
    if (v !== null && (allowed[field] || []).includes(v)) state[field] = v;
  }
  // A shared link cannot paste a novel into the search box and the chips.
  if (p.has("q")) state.q = p.get("q").slice(0, MAX_QUERY);
  for (const [key, field] of SWITCHES) {
    const v = p.get(key);
    if (v === "1" || v === "0") state[field] = v === "1";
  }
  return state;
}

/** The query string for a state: only what differs from the defaults. */
export function stateQuery(state, defaults) {
  const p = new URLSearchParams();
  // The category reads first in a shared link, then the search, then the rest.
  const [[catKey, catField], ...rest] = CHOICES;
  if (state[catField] !== defaults[catField]) p.set(catKey, state[catField]);
  if (state.q.trim()) p.set("q", state.q.trim());
  for (const [key, f] of rest) {
    if (state[f] !== defaults[f]) p.set(key, state[f]);
  }
  for (const [key, f] of SWITCHES) {
    if (state[f] !== defaults[f]) p.set(key, state[f] ? "1" : "0");
  }
  return p.toString();
}

/**
 * The usage events one settled catalog view sends (#120): what was searched
 * and found nothing, and which filter combination was used. The query is
 * lowercased, whitespace-collapsed and cut to 40 characters; nothing else
 * about the reader goes in. Returns a list of event names, empty when the
 * view is the default one.
 */
export function viewEvents(state, defaults, resultCount) {
  const events = [];
  const q = String(state.q || "").trim().toLowerCase().replace(/\s+/g, " ").slice(0, 40);
  const filters = stateQuery({ ...state, q: "" }, defaults);
  if (filters) events.push(`filters/${filters}`);
  if (resultCount === 0 && (q || filters)) events.push(`no-results/${q || "(filters only)"}${filters ? ` [${filters}]` : ""}`);
  return events;
}

/* ---------------------------------------------------------------- 404 page */

/** Site sections whose pages live at <section>/<id>/. */
const SECTIONS = /^(entry|stack|category|guide)\//;

function missRest(pathname, rootPath) {
  let rest = pathname;
  try {
    rest = decodeURIComponent(rest);
  } catch {
    // A malformed escape: match on the raw path.
  }
  return rest.startsWith(rootPath) ? rest.slice(rootPath.length) : rest;
}

/** The words of a missed address, relative to the site root, as a slug. */
export function missSlug(pathname, rootPath) {
  return slugOf(missRest(pathname, rootPath).replace(SECTIONS, "").replace(/(index)?\.html?$/, ""));
}

/** The section a missed address was in: "entry", "stack", "category", "guide", or "" for anything else. */
export function missSection(pathname, rootPath) {
  return missRest(pathname, rootPath).match(SECTIONS)?.[1] || "";
}

export const slugOf = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/** Letter pairs, so a dropped or swapped letter still leaves most in common. */
function pairs(text) {
  const out = new Map();
  for (let i = 0; i < text.length - 1; i++) {
    const p = text.slice(i, i + 2);
    out.set(p, (out.get(p) || 0) + 1);
  }
  return out;
}

/** Dice coefficient over letter pairs: 1 is identical, 0 shares nothing. */
export function similarity(a, b) {
  const pa = pairs(a);
  const pb = pairs(b);
  let shared = 0;
  let total = 0;
  for (const n of pa.values()) total += n;
  for (const [p, n] of pb) {
    total += n;
    shared += Math.min(n, pa.get(p) || 0);
  }
  return total ? (2 * shared) / total : 0;
}

/**
 * Up to `limit` entries closest to a slug. Deprecated entries still have
 * pages, but a live one is the better guess. A one-word slug ("kenny") is
 * also matched against each word of a name, so a misspelled publisher finds
 * "Kenney UI Pack" instead of drowning in the pack's other letters.
 */
export function closestEntries(slug, entries, { minScore = 0.4, limit = 5 } = {}) {
  const oneWord = !slug.includes("-");
  return entries
    .map((e) => {
      const nameSlug = slugOf(e.name);
      const candidates = [e.id, nameSlug];
      if (oneWord) for (const word of nameSlug.split("-")) if (word.length >= 3) candidates.push(word);
      return {
        entry: e,
        score: Math.max(...candidates.map((c) => similarity(slug, c))) - (e.status === "deprecated" ? 0.1 : 0),
      };
    })
    .filter((m) => m.score >= minScore)
    .sort((a, b) => b.score - a.score || a.entry.name.localeCompare(b.entry.name))
    .slice(0, limit)
    .map((m) => m.entry);
}
