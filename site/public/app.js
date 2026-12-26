import { activeFilterChips, facetCounts, FILTER_DEFAULTS, FILTERS, gapIssueUrl, closestEntries, computeResults as computeResultsFor, passesFilters as passes, placementKey, queryTests as compileQuery, readState, scoreFields, searchFields, shouldGroup as shouldGroupFor, slugOf, sorterFor, SORTS, stateQuery, ENGINES, viewEvents } from "./search.js";
import { CARD_LIMIT, LIST_LIMIT, entryCardHtml, escapeHtml, groupHeadingHtml, groupMoreHtml, PERSPECTIVE_LABELS } from "./cards.mjs";
import { chooseView as storeChosenView, readChosenView, readStoredView } from "./views.js";
import { catalogCsv } from "./exports.js";
import { isListed, PERSPECTIVES } from "./shared.mjs";
import { batchEntries, displayOrder, nextBatchLimit } from "./rendering.mjs";

(() => {
  const data = window.__CATALOG__;
  if (!data) {
    // The page is prerendered, so leave what the build produced in place and
    // only say that filtering is unavailable.
    const note = document.createElement("p");
    note.className = "empty";
    note.textContent =
      "Catalog data failed to load, so search and filters are off. The list below is the full catalog as built.";
    document.querySelector("#catalog .results-bar").after(note);
    return;
  }

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  const DEFAULTS = FILTER_DEFAULTS;
  const state = { ...DEFAULTS };
  // License families and format groups come from the build (license-vocabulary.json, format-vocabulary.json).
  const LICENSE_FAMILIES = data.filters?.licenseFamilies || {};
  const FORMAT_GROUPS = data.filters?.formatGroups || {};

  const categoryLabels = data.categories || {};

  // The choices of each filter whose options come from data, value -> chip
  // label; a FILTERS row with fixed `options` needs nothing here (#252).
  const CHOICE_LABELS = {
    category: Object.fromEntries(Object.entries(categoryLabels).map(([k, c]) => [k, c.label || k])),
    sort: Object.fromEntries(Object.keys(SORTS).map((k) => [k, k])),
    perspective: PERSPECTIVE_LABELS,
    license: LICENSE_FAMILIES,
    engine: Object.fromEntries(Object.entries(ENGINES).map(([k, e]) => [k, e.label])),
    format: Object.fromEntries(Object.entries(FORMAT_GROUPS).map(([k, g]) => [k, g.label])),
  };
  const choicesOf = (f) => f.options || CHOICE_LABELS[f.field] || {};
  // Where a <select> option reads differently from the chip.
  const OPTION_TEXT = { perspective: Object.fromEntries(Object.entries(PERSPECTIVES).map(([k, p]) => [k, p.option])) };
  const repo = data.site.repo;
  // No prototype: "#entry-constructor" must not look like an entry.
  const byId = Object.assign(Object.create(null), Object.fromEntries(data.entries.map((e) => [e.id, e])));

  // Old permalinks (#entry-<id>) now have real pages.
  const legacy = location.hash.match(/^#entry-(.+)$/);
  let legacyId = null;
  try {
    legacyId = legacy ? decodeURIComponent(legacy[1]) : null;
  } catch {
    // A malformed escape is not an entry; the page loads as usual.
  }
  if (legacyId && byId[legacyId]) {
    location.replace(`entry/${encodeURIComponent(legacyId)}/`);
    return;
  }
  // Ages are measured at build time, like the prerendered cards and the
  // freshness line, so the page never disagrees with itself. A weekly
  // scheduled build keeps the build time recent.
  const built = Date.parse(data.generatedAt);
  const NOW = Number.isNaN(built) ? Date.now() : built;

  /* ------------------------------------------------------------ helpers */

  /* -------------------------------------------------------- url <-> state */

  /**
   * A hand-edited or stale link can carry values the page has no control
   * for. Each one falls back to its default, and apply() then rewrites the
   * URL without it.
   */
  function readUrl() {
    Object.assign(
      state,
      readState(
        location.search,
        DEFAULTS,
        Object.fromEntries(FILTERS.filter((f) => f.kind === "choice").map((f) => [f.field, [f.default, ...Object.keys(choicesOf(f))]]))
      )
    );
  }

  const RESULTS_KEY = "fgda:results";

  /**
   * Mirrors the state into the URL. A deliberate choice (a category chip, the
   * sort) pushes a history entry so Back returns to the previous view;
   * keystrokes and checkbox toggles replace, so Back is not a hundred steps
   * of typing. Both in try/catch: Safari throws past 100 calls in 30 s.
   */
  // The query string writeUrl last put in the address bar.
  let lastSearch = location.search;

  function writeUrl({ push = false } = {}) {
    const qs = stateQuery(state, DEFAULTS);
    const next = `${location.pathname}${qs ? `?${qs}` : ""}${location.hash}`;
    lastSearch = qs ? `?${qs}` : "";
    try {
      const same = next === `${location.pathname}${location.search}${location.hash}`;
      if (push && !same) history.pushState(null, "", next);
      else history.replaceState(null, "", next);
    } catch {
      // The view is already right; only the address bar is stale.
    }
    // Entry pages link back to these results (entry.js reads this).
    try {
      if (qs) sessionStorage.setItem(RESULTS_KEY, qs);
      else sessionStorage.removeItem(RESULTS_KEY);
    } catch {
      // Storage can be unavailable; the entry pages then link to the plain catalog.
    }
  }

  /* ---------------------------------------------------------- filtering */

  const passesFilters = (entry) => passes(entry, state, FORMAT_GROUPS, NOW);

  /** One pass over the catalog per change (search.js, tested in lib.test.mjs). */
  function computeResults() {
    return computeResultsFor(data.entries, state, { passes: passesFilters, score: searchScore, hasQuery: queryTests().length > 0 });
  }

  /* ------------------------------------------------------------- search */

  // Each entry's searchable fields, normalized once, on the first search (search.js).
  let searchIndex = null;
  // Entry bodies (Notes and Evidence) arrive on the first search (#92); the
  // index is rebuilt once with them and the view re-filtered.
  let bodies = null;
  let bodiesRequested = false;
  function loadBodies() {
    if (bodiesRequested) return;
    bodiesRequested = true;
    fetch("search-bodies.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((map) => {
        if (!map) return;
        bodies = map;
        searchIndex = null;
        if (state.q.trim()) apply();
      })
      .catch(() => {
        // Offline or blocked: search keeps to names, tags and summaries.
      });
  }
  function fieldsOf(entry) {
    if (!searchIndex) searchIndex = new Map(data.entries.map((e) => [e.id, searchFields(e, bodies?.[e.id] || "")]));
    return searchIndex.get(entry.id) || [];
  }

  let compiled = { q: null, tests: [] };
  function queryTests() {
    if (state.q.trim()) loadBodies();
    if (compiled.q !== state.q) compiled = { q: state.q, tests: compileQuery(state.q) };
    return compiled.tests;
  }

  const searchScore = (entry) => (queryTests().length ? scoreFields(fieldsOf(entry), queryTests()) : 1);

  /** The chosen sort, with entries made for the chosen engine first (search.js). */
  const sorter = () => sorterFor(state);

  /* ---------------------------------------------------------- rendering */

  /** A category's view on this page: the config default (cards or list). */
  function viewFor(cat) {
    return categoryLabels[cat]?.view === "cards" ? "cards" : "list";
  }

  /*
   * One Cards / List choice for the whole page, in the results bar. Until
   * it is made, each category keeps its configured view (and a choice made
   * on a category page), and a search reads as a list. The choice is also
   * stored for both kinds of category page (views.js), so they follow it.
   */
  let chosenView = readChosenView();

  function chooseView(view) {
    chosenView = view;
    storeChosenView(view);
  }

  /** The view a category is showing right now. */
  function viewNow(cat) {
    if (chosenView) return chosenView;
    if (state.q.trim()) return "list";
    return readStoredView(viewFor(cat)) || viewFor(cat);
  }

  const limitFor = (cat) => (viewNow(cat) === "cards" ? CARD_LIMIT : LIST_LIMIT);

  function cardHtml(entry) {
    return entryCardHtml(entry, { root: "", repo, now: NOW, view: viewFor(entry.category), label: categoryLabels[entry.category]?.label });
  }

  /** Grouped by category only under the default sort and no category filter (search.js). The prerendered page is always the grouped default. */
  const shouldGroup = () => shouldGroupFor(state);

  function renderCategoryFilters() {
    const host = $("#category-filters");
    const buttons = [
      { id: "all", label: "All" },
      ...Object.keys(categoryLabels).map((id) => ({
        id,
        label: categoryLabels[id]?.label || id,
      })),
    ];
    // One choice at a time, so the row is a radio group, not a set of
    // independent toggles (aria-pressed announced each chip as its own switch).
    host.setAttribute("role", "radiogroup");
    host.innerHTML = buttons
      .map(
        (b) =>
          `<button type="button" class="chip" role="radio" data-cat="${escapeHtml(b.id)}" aria-checked="false">${escapeHtml(b.label)} <span class="chip-count" data-count-for="${escapeHtml(b.id)}"></span></button>`
      )
      .join("");
    host.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-cat]");
      if (!btn) return;
      state.category = btn.getAttribute("data-cat");
      apply({ push: true });
    });
    // Arrow keys move through the group as they do in a native radio set.
    host.addEventListener("keydown", (e) => {
      const chips = $$("#category-filters .chip");
      const at = chips.indexOf(document.activeElement);
      if (at === -1) return;
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      const to = e.key === "Home" ? 0 : e.key === "End" ? chips.length - 1 : step === undefined ? -1 : (at + step + chips.length) % chips.length;
      if (to === -1) return;
      e.preventDefault();
      chips[to].focus();
      state.category = chips[to].getAttribute("data-cat");
      // Moving through the group is browsing, not a step to go Back to.
      apply();
    });
  }

  function syncCategoryChips({ counts, total }) {
    $$("#category-filters .chip").forEach((chip) => {
      const cat = chip.getAttribute("data-cat");
      const on = cat === state.category;
      chip.classList.toggle("is-active", on);
      chip.setAttribute("aria-checked", on ? "true" : "false");
      const slot = chip.querySelector(".chip-count");
      if (slot) slot.textContent = cat === "all" ? String(total) : String(counts.get(cat) || 0);
      chip.classList.toggle("is-empty", cat !== "all" && !(counts.get(cat) || 0));
    });
  }

  /** Chips describing what is currently filtering the list, each removable. */
  function renderActiveFilters() {
    const host = $("#active-filters");
    const chips = activeFilterChips(state, DEFAULTS, CHOICE_LABELS);

    // The filter keeps aggregators whose files differ, which a reader
    // filtering for "safe to ship" must see, not find in a tooltip.
    $("#commercial-note").hidden = !state.commercialOnly;
    // The small-screen disclosure counts what its hidden panel is doing.
    const set = chips.filter((c) => c.key !== "q").length;
    $("#filters-toggle").textContent = set ? `Filters (${set})` : "Filters";
    renderPanelState(chips);

    if (!chips.length) {
      host.hidden = true;
      host.innerHTML = "";
      return;
    }
    host.hidden = false;
    host.innerHTML = `
      <span class="active-filters-label">Filtering by</span>
      ${chips
        .map(
          (c) =>
            `<button type="button" class="chip chip-remove" data-clear="${escapeHtml(c.key)}">${escapeHtml(c.label)}<span aria-hidden="true"> ×</span><span class="sr-only"> (remove)</span></button>`
        )
        .join("")}
      <button type="button" class="chip chip-clear" data-clear="all">Clear all</button>`;
  }

  // The filters inside "More filters": a count on its summary says how many
  // are set while it is closed.
  const MORE_FIELDS = new Set(["active", "review", "perItem", "deprecated", "license", "delivery", "engine", "format", "perspective", "fresh"]);
  const FACET_CHOICES = Object.fromEntries(FILTERS.map((f) => [f.field, choicesOf(f)]));

  /**
   * The number beside every filter option: how many results choosing it
   * would give with the other filters as they are (search.js facetCounts).
   * An option that would give none is grayed out, unless it is the one set.
   */
  function renderFacets() {
    const counts = facetCounts(data.entries, state, {
      passes: (e, s) => passes(e, s, FORMAT_GROUPS, NOW),
      inScope: (e) => (state.category === "all" || e.category === state.category) && searchScore(e) > 0,
      choices: FACET_CHOICES,
    });
    for (const f of FILTERS) {
      if (!f.control || f.field === "sort" || counts[f.field] === undefined) continue;
      if (f.kind === "switch") {
        const slot = $(`[data-facet="${f.field}"]`);
        if (slot) slot.textContent = String(counts[f.field]);
        continue;
      }
      for (const opt of $(f.control).options) {
        if (!opt.dataset.label) opt.dataset.label = opt.textContent;
        const n = counts[f.field][opt.value] ?? 0;
        opt.textContent = `${opt.dataset.label} (${n})`;
        opt.disabled = n === 0 && opt.value !== state[f.field] && opt.value !== f.default;
      }
    }
  }

  /** The More filters count, Clear filters, and the summary of a hidden set. */
  function renderPanelState(chips) {
    const more = chips.filter((c) => MORE_FIELDS.has(c.key)).length;
    const badge = $("#more-count");
    badge.hidden = !more;
    badge.textContent = more ? `${more} on` : "";
    $("#panel-clear").hidden = !chips.some((c) => c.key !== "q");
  }

  function headingHtml(cat, count) {
    return groupHeadingHtml({ cat, label: categoryLabels[cat]?.label || cat, count, view: viewFor(cat), root: "" });
  }

  /*
   * The grid keeps one node per entry and per category heading for the life
   * of the page. The prerendered rows are adopted as they are; any other
   * entry is rendered here, once, the first time a result needs it. Filtering
   * then toggles `hidden`, and nodes move only when the order changes.
   */
  const cardNodes = new Map();
  const headingNodes = new Map();
  // "Show all N in <category>" links under the homepage previews.
  const moreNodes = new Map();
  let flatHeading = null;
  let placedKey = null;
  // A search or filter shows its first batch of cards; "Show more" under the
  // grid adds the next one (#346).
  const RESULT_BATCH_SIZE = 60;
  let visibleLimit = RESULT_BATCH_SIZE;
  // The view visibleLimit was counted for: another search or filter starts
  // again at one batch, a Cards / List switch keeps what is open.
  let limitView = null;
  let lastRanked = false;
  const showMoreButton = document.createElement("button");
  showMoreButton.type = "button";
  showMoreButton.className = "show-more-results";
  showMoreButton.hidden = true;
  showMoreButton.addEventListener("click", () => {
    const shownCards = () => $$("#entry-grid .entry-card:not([hidden])");
    const before = new Set(shownCards());
    visibleLimit = nextBatchLimit(visibleLimit, lastList.length, RESULT_BATCH_SIZE);
    placedKey = null;
    renderGrid({ list: lastList, ranked: lastRanked });
    // Reading goes on at the first new card. The button moves below the new
    // batch, and is gone after the last one.
    const next = shownCards().find((el) => !before.has(el));
    next?.querySelector("a.entry-link")?.focus({ preventScroll: true });
  });

  function adoptNodes() {
    const grid = $("#entry-grid");
    grid.insertAdjacentElement("afterend", showMoreButton);
    for (const el of $$(".entry-card", grid)) cardNodes.set(el.getAttribute("data-id"), el);
    for (const el of $$(".group-heading", grid)) headingNodes.set(el.getAttribute("data-cat"), el);
    for (const el of $$(".group-more", grid)) moreNodes.set(el.getAttribute("data-cat"), el);
    const tpl = document.createElement("template");
    tpl.innerHTML = [
      ...Object.keys(categoryLabels)
        .filter((cat) => !headingNodes.has(cat))
        .map((cat) => headingHtml(cat, 0)),
      ...Object.keys(categoryLabels)
        .filter((cat) => !moreNodes.has(cat))
        .map((cat) => groupMoreHtml({ cat, label: categoryLabels[cat]?.label || cat, count: 0, root: "" })),
    ].join("");
    for (const el of [...tpl.content.children]) {
      if (el.matches(".entry-card")) cardNodes.set(el.getAttribute("data-id"), el);
      else if (el.matches(".group-more")) moreNodes.set(el.getAttribute("data-cat"), el);
      else headingNodes.set(el.getAttribute("data-cat"), el);
    }
    // Anything else the grid held (a stale prerender) goes.
    for (const el of [...grid.children]) {
      if (!el.matches(".entry-card, .group-heading, .group-more")) el.remove();
    }
    // Card titles are h4 under the h3 category headings. A flat list has no
    // category headings, so this one keeps the outline from skipping a level.
    flatHeading = document.createElement("h3");
    flatHeading.className = "sr-only";
    flatHeading.textContent = "Matching entries";
  }

  // The build prerenders each category's preview only. A search, a filter or
  // a "Show all" renders the cards of its own results, once each, so the
  // first keystroke builds what it shows, not the whole catalog (#346).
  // Set when new cards were made; renderGrid announces them once they are in
  // the DOM (shortlist.js wires its buttons on the event).
  let announceRendered = false;
  function ensureNodes(list) {
    const missing = list.filter((e) => !cardNodes.has(e.id));
    if (!missing.length) return;
    const tpl = document.createElement("template");
    tpl.innerHTML = missing.map(cardHtml).join("");
    for (const el of [...tpl.content.children]) cardNodes.set(el.getAttribute("data-id"), el);
    announceRendered = true;
    // Under a plain sort the placement key does not change with the filter,
    // so force the next render to place the new nodes.
    placedKey = null;
  }

  // The prerender has CARD_LIMIT nodes for a cards-default category. Shown
  // as a List (LIST_LIMIT rows), its preview needs a few more: render just
  // those, not the whole catalog, so a stored List choice keeps the fast load.
  function ensurePreviewNodes(list) {
    const byCat = new Map();
    for (const e of list.slice().sort(sorter())) {
      if (!byCat.has(e.category)) byCat.set(e.category, []);
      byCat.get(e.category).push(e);
    }
    const preview = [];
    for (const [, entries] of byCat) preview.push(...entries.slice(0, limitFor(entries[0].category)));
    ensureNodes(preview);
  }

  /**
   * "Did you mean" for a search that matched nothing: the closest entry names,
   * by the same similarity the 404 page uses. A typo ("quaternious", "kenny")
   * is the moment a visitor leaves, and the fix is one click.
   */
  function renderSuggestions(query) {
    const host = $("#empty-suggest");
    if (!host) return;
    const q = String(query || "").trim();
    // Only entries the other filters would show: a suggestion that the
    // Audio chip then hides would lead straight back to this empty state.
    const pool = q
      ? data.entries.filter((e) => (state.category === "all" || e.category === state.category) && passes(e, { ...state, q: "" }, FORMAT_GROUPS, NOW))
      : [];
    const matches = q ? closestEntries(slugOf(q), pool) : [];
    if (!matches.length) {
      host.hidden = true;
      host.textContent = "";
      return;
    }
    host.hidden = false;
    host.textContent = "Did you mean: ";
    matches.forEach((entry, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "link-button";
      btn.textContent = entry.name;
      btn.setAttribute("data-suggest", entry.name);
      host.append(btn);
      if (i < matches.length - 1) host.append(", ");
    });
    host.append("?");
  }

  /** Puts every node in `order`, moving nothing already in place. `replace` also drops the nodes not in it. */
  function placeNodes(order, { replace = false } = {}) {
    const grid = $("#entry-grid");
    const current = grid.children;
    if (order.length === current.length && order.every((n, i) => current[i] === n)) return;
    // A card that was out of the page missed any shortlist change made
    // meanwhile, so have shortlist.js read the buttons again.
    if (order.some((n) => !n.isConnected)) announceRendered = true;
    if (replace) {
      grid.replaceChildren(...order);
      return;
    }
    grid.append(...order);
  }

  function renderGrid({ list, ranked }) {
    const grid = $("#entry-grid");
    const empty = $("#empty-state");
    const group = shouldGroup();
    // The denominator is what the status switches could show: deprecated
    // entries count only once their switch is on, so the default view reads
    // "418 of 418", matching the hero and the README.
    const pool = state.deprecated ? data.entries.length : data.entries.filter(isListed).length;
    empty.hidden = list.length > 0;
    renderSuggestions(list.length ? "" : state.q);
    if (!list.length) {
      // The search that came up empty goes into the gap report's title.
      $("#empty-request").href = gapIssueUrl(repo, state.q, state.category === "all" ? "" : categoryLabels[state.category]?.label || state.category);
      $("#empty-new-source").href = `${repo}/issues/new?template=new-source.yml`;
    }

    // The default page (no search, no filter) previews each category and
    // links to its page, as the prerender does. Any filter or search shows
    // the matching set a batch at a time, cut in the order the page shows it,
    // so the next batch always lands below the last.
    const preview = group && !stateQuery(state, DEFAULTS);
    const visibleList = preview ? list : batchEntries(displayOrder(list, group ? Object.keys(categoryLabels) : null), visibleLimit);
    $("#result-count").textContent =
      visibleList.length < list.length
        ? `${list.length} of ${pool} sources match, first ${visibleList.length} shown`
        : `${list.length} of ${pool} sources shown`;
    lastRanked = ranked;
    if (!preview) ensureNodes(visibleList);
    else ensurePreviewNodes(list);

    // Under a plain sort the order of all nodes depends only on the sort
    // and the engine, so filtering only toggles visibility. A ranked search
    // reorders on every change (search.mjs placementKey).
    const key = placementKey(state, { ranked, group, list });
    if (key !== placedKey) {
      placedKey = key;
      const all = ranked ? visibleList : data.entries.slice().sort(sorter());
      // Entries not rendered yet (the preview page) are simply not placed.
      const node = (e) => cardNodes.get(e.id);
      const order = [flatHeading];
      if (group) {
        for (const cat of Object.keys(categoryLabels)) {
          order.push(headingNodes.get(cat));
          for (const e of all) if (e.category === cat && node(e)) order.push(node(e));
          order.push(moreNodes.get(cat));
        }
        // Entries outside the configured categories never show grouped.
        for (const e of all) if (!categoryLabels[e.category] && node(e)) order.push(node(e));
      } else {
        order.push(...headingNodes.values(), ...moreNodes.values(), ...all.map(node).filter(Boolean));
      }
      // Ranked searches only keep the current visible batch in the DOM. Older
      // result nodes stay cached in cardNodes and are reinserted if needed.
      placeNodes(order, { replace: ranked });
    }

    const shown = new Set(visibleList.filter((e) => !group || categoryLabels[e.category]).map((e) => e.id));
    const visibleCats = new Set(visibleList.map((e) => e.category));
    const perCat = new Map();
    for (const e of list) {
      if (group && !categoryLabels[e.category]) continue;
      perCat.set(e.category, (perCat.get(e.category) || 0) + 1);
    }
    const seenPerCat = new Map();
    for (const el of grid.children) {
      if (!el.matches(".entry-card")) continue;
      const id = el.getAttribute("data-id");
      const cat = el.getAttribute("data-cat");
      let visible = shown.has(id);
      if (visible && preview) {
        const n = seenPerCat.get(cat) || 0;
        seenPerCat.set(cat, n + 1);
        if (n >= limitFor(cat)) visible = false;
      }
      el.hidden = !visible;
      const view = viewNow(cat);
      if (el.getAttribute("data-view") !== view) el.setAttribute("data-view", view);
    }
    // The results bar toggle shows the view every listed category is in, or
    // neither button pressed when they differ (the configured mix).
    const views = new Set(list.map((e) => viewNow(e.category)));
    for (const btn of $$("#results-view button")) {
      btn.setAttribute("aria-pressed", views.size === 1 && views.has(btn.getAttribute("data-view")) ? "true" : "false");
    }
    for (const [cat, el] of moreNodes) {
      const total = perCat.get(cat) || 0;
      const show = preview && total > limitFor(cat);
      el.hidden = !show;
      if (show) el.textContent = `Show all ${total} in ${categoryLabels[cat]?.label || cat}`;
    }
    flatHeading.hidden = group || !list.length;
    for (const [cat, el] of headingNodes) {
      // The count is the category's whole match; the heading waits for its first card.
      const n = group && visibleCats.has(cat) ? perCat.get(cat) || 0 : 0;
      el.hidden = !n;
      if (n) el.querySelector(".group-n").textContent = String(n);
      el.setAttribute("data-view", viewNow(cat));
    }
    if (announceRendered) {
      announceRendered = false;
      document.dispatchEvent(new CustomEvent("fgda:cards-rendered"));
    }
    const remaining = Math.max(0, list.length - visibleList.length);
    showMoreButton.hidden = preview || remaining === 0;
    if (remaining) showMoreButton.textContent = `Show ${Math.min(RESULT_BATCH_SIZE, remaining)} more (${remaining} remaining)`;
    groupHeadings = [...grid.children].filter((el) => el.matches(".group-heading") && !el.hidden);
    // The first visible heading sits flush with the top of the list.
    for (const el of headingNodes.values()) el.classList.toggle("is-lead", el === groupHeadings[0]);
    scheduleSyncSpy();
  }

  /* ------------------------------------------------- scroll position */

  let groupHeadings = [];
  let currentGroup = null;
  let ticking = false;
  let spyTicking = false;
  function scheduleSyncSpy() {
    if (spyTicking) return;
    spyTicking = true;
    requestAnimationFrame(() => {
      spyTicking = false;
      syncSpy();
    });
  }

  /**
   * Marks which category you are currently scrolled into. The chips stay pure
   * filters; this is a separate, quieter signal, because one control carrying
   * two meanings is how a filter row stops being readable.
   */
  function syncSpy() {
    const bar = $(".topbar");
    // Anchored jumps (chip links, #entry- permalinks) would otherwise land
    // underneath the sticky header. Publish its measured height and let CSS
    // scroll-margin use it. On small screens the header scrolls away, and
    // nothing needs clearing.
    // On wide screens the results bar (count, view, sort) sticks under it too.
    const stuck = !!bar && getComputedStyle(bar).position === "sticky";
    const results = $(".results-bar");
    const barStuck = stuck && !!results && getComputedStyle(results).position === "sticky";
    const covered = (stuck ? bar.getBoundingClientRect().height : 0) + (barStuck ? results.getBoundingClientRect().height : 0);
    document.documentElement.style.setProperty("--sticky-h", `${Math.round(covered)}px`);
    const cutoff = covered + 8;
    let found = null;
    for (const h of groupHeadings) {
      if (h.getBoundingClientRect().top <= cutoff) found = h.getAttribute("data-cat");
      else break;
    }
    if (found === currentGroup) return;
    currentGroup = found;
    // "You are in" is a line of its own. It used to underline a second chip,
    // which read (and was announced) as a second selected filter.
    const line = $("#current-group");
    if (!line) return;
    const label = found !== null && groupHeadings.length > 1 ? categoryLabels[found]?.label || found : null;
    line.textContent = label ? `In ${label}` : "";
  }

  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      syncSpy();
      const btn = $("#to-top");
      const controls = $(".topbar")?.getBoundingClientRect();
      // Keep the button out of the way while the search box is on screen.
      const controlsVisible = controls && controls.top < window.innerHeight && controls.bottom > 0;
      if (btn) btn.hidden = window.scrollY < 600 || !!controlsVisible;
    });
  }

  // Typing waits for a pause before filtering; every other control is immediate.
  const SEARCH_DELAY = 120;
  let searchTimer = 0;

  // The entries the current view shows, for "Download these" (#110).
  let lastList = [];

  // Usage counts (#120, count.js): a view is reported once it has stayed the
  // same for two seconds, so typing does not send every keystroke, and each
  // event name at most once per page load.
  let countTimer;
  const counted = new Set();
  function countView(resultCount) {
    clearTimeout(countTimer);
    countTimer = setTimeout(() => {
      for (const name of viewEvents(state, DEFAULTS, resultCount)) {
        if (counted.has(name)) continue;
        counted.add(name);
        window.fgdaCount?.event(name);
      }
    }, 2000);
  }

  function apply({ push = false } = {}) {
    clearTimeout(searchTimer);
    const view = stateQuery(state, DEFAULTS);
    if (view !== limitView) {
      // Null only on the first render, which may bring back a saved limit.
      if (limitView !== null) visibleLimit = RESULT_BATCH_SIZE;
      limitView = view;
    }
    const results = computeResults();
    lastList = results.list;
    syncCategoryChips(results);
    renderActiveFilters();
    renderFacets();
    renderGrid(results);
    $("#panel-done").textContent = results.list.length === 1 ? "Show 1 result" : `Show ${results.list.length} results`;
    writeUrl({ push });
    countView(results.list.length);
  }

  // The starter table and the guide list are prerendered by the build and
  // never change after it, so the page does not render them again (#258).


  /* ------------------------------------------------------ scroll memory */

  // Back from an entry page should land where you were, even when the
  // browser reloads this page instead of restoring it from its cache.
  const scrollKey = () => `fgda:scroll:${location.pathname}${location.search}`;

  const limitKey = () => `fgda:shown:${location.pathname}${location.search}`;

  function rememberScroll() {
    try {
      sessionStorage.setItem(scrollKey(), String(Math.round(window.scrollY)));
      sessionStorage.setItem(limitKey(), String(visibleLimit));
    } catch {
      // Storage can be unavailable; scrolling back is a convenience.
    }
  }

  const cameBack = () => performance.getEntriesByType("navigation")[0]?.type === "back_forward";

  /** Before the first render: as many cards as were open, so the saved position exists again. */
  function restoreLimit() {
    try {
      const saved = Number(sessionStorage.getItem(limitKey()));
      sessionStorage.removeItem(limitKey());
      if (cameBack() && saved > RESULT_BATCH_SIZE) visibleLimit = saved;
    } catch {
      // Storage can be unavailable; the first batch is shown.
    }
  }

  function restoreScroll() {
    let y = null;
    try {
      y = sessionStorage.getItem(scrollKey());
      sessionStorage.removeItem(scrollKey());
    } catch {
      return;
    }
    // Only Back and Forward return to a position. A link to the homepage
    // (the brand, the breadcrumb) is a new visit and starts where it asks.
    if (y !== null && cameBack()) {
      requestAnimationFrame(() => window.scrollTo(0, Number(y)));
    }
  }

  // Restored from the back/forward cache: the page kept its own position,
  // so drop the saved one before a later visit can reuse it.
  window.addEventListener("pageshow", (e) => {
    if (!e.persisted) return;
    try {
      sessionStorage.removeItem(scrollKey());
      sessionStorage.removeItem(limitKey());
    } catch {
      // Nothing to clear.
    }
  });

  /* ----------------------------------------------------------- controls */

  /** "Copy link to this view" and "Download these" beside the result count (#110). */
  function bindViewActions() {
    const host = $("#view-actions");
    if (!host) return;
    host.hidden = false;
    const status = $("#view-actions-status");
    $("#copy-view-link").addEventListener("click", async () => {
      const url = location.href.split("#")[0] + "#catalog";
      try {
        await navigator.clipboard.writeText(url);
        status.textContent = "Link copied";
      } catch {
        // Clipboard refused: show the link so it can be copied by hand.
        status.textContent = url;
      }
    });
    for (const btn of $$("[data-results-export]", host)) {
      btn.addEventListener("click", () => {
        const csv = btn.getAttribute("data-results-export") === "csv";
        const text = csv ? catalogCsv(lastList, data.site?.siteUrl || "") : `${JSON.stringify(lastList, null, 2)}\n`;
        const url = URL.createObjectURL(new Blob([text], { type: csv ? "text/csv" : "application/json" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = csv ? "free-game-dev-assets.csv" : "free-game-dev-assets.json";
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        status.textContent = `Downloaded ${lastList.length} ${lastList.length === 1 ? "entry" : "entries"}`;
      });
    }
  }

  function bindControls() {
    const search = $("#search");
    search.value = state.q;

    // The header search filters as you type. Enter keeps the view in the
    // history and moves to the results; without this script the form loads
    // ?q= at #catalog instead.
    $("#search-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      clearTimeout(searchTimer);
      state.q = search.value;
      apply({ push: true });
      $("#catalog").scrollIntoView();
      $("#result-count").focus({ preventScroll: true });
    });
    search.addEventListener("input", (e) => {
      state.q = e.target.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        apply();
        // Typing in the header while reading the guides further down: bring
        // the results up so the filtering is seen. The box keeps focus.
        const box = $("#catalog").getBoundingClientRect();
        if (box.bottom < 0 || box.top > window.innerHeight) $("#catalog").scrollIntoView({ block: "start" });
      }, SEARCH_DELAY);
    });

    // Every filter control, from the FILTERS table (#252). A select whose
    // markup holds only its default option is filled from its choices.
    for (const f of FILTERS) {
      if (!f.control) continue;
      const el = $(f.control);
      if (f.kind === "switch") {
        el.checked = state[f.field];
        el.addEventListener("change", (e) => {
          state[f.field] = e.target.checked;
          apply();
        });
        continue;
      }
      if (el.options.length <= 1) {
        el.insertAdjacentHTML(
          "beforeend",
          Object.entries(OPTION_TEXT[f.field] || choicesOf(f))
            .map(([value, label]) => `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`)
            .join("")
        );
      }
      el.value = state[f.field];
      el.addEventListener("change", (e) => {
        state[f.field] = e.target.value;
        // A new sort is a new view worth a Back step; a narrowed list is not.
        apply(f.field === "sort" ? { push: true } : undefined);
      });
    }

    // Back and Forward step through the pushed views.
    window.addEventListener("popstate", () => {
      // A hash-only move (#stacks, #catalog) also fires popstate; the
      // filters did not change, and re-reading them would wipe typing
      // that the debounce has not written yet.
      if (location.search === lastSearch) return;
      lastSearch = location.search;
      readUrl();
      syncControls();
      openMoreIfSet();
      apply();
    });

    // The whole card is the title link (a stretched ::after), so every click
    // that leaves for an entry page lands here.
    $("#entry-grid").addEventListener("click", (e) => {
      // A modified click opens a new tab and this page stays where it is.
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (e.target.closest("a.entry-link")) rememberScroll();
    });
    // The floating Search button steps aside while a card's own links have
    // keyboard focus (styles.css body.card-focus).
    $("#entry-grid").addEventListener("focusin", (e) => {
      document.body.classList.toggle("card-focus", !!e.target.closest(".entry-links"));
    });
    $("#entry-grid").addEventListener("focusout", () => document.body.classList.remove("card-focus"));
    // "Show all N in <category>" opens that category in place; without this
    // script the same link leads to the static category page.
    $("#entry-grid").addEventListener("click", (e) => {
      const more = e.target.closest("a.group-more");
      if (!more || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      state.category = more.getAttribute("data-cat");
      apply({ push: true });
      // The category headings are hidden under a category filter, so land on
      // the first card of the list instead (it clears the sticky bar).
      $("#entry-grid .entry-card:not([hidden])")?.scrollIntoView({ block: "start" });
      $("#result-count").focus({ preventScroll: true });
    });
    // Cards / List for the whole page; re-render so the preview limit
    // follows the view.
    const viewToggle = $("#results-view");
    viewToggle.hidden = false;
    viewToggle.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-view]");
      if (!btn) return;
      chooseView(btn.getAttribute("data-view"));
      apply();
    });
    // Starter rows link to entry pages too.
    $("#starter-table").addEventListener("click", (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (e.target.closest("a")) rememberScroll();
    });

    // The button pressed is gone after the re-render. Focus goes to the chip
    // that took its place, or to the result count, never back to the top of
    // the document.
    $("#active-filters").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-clear]");
      if (!btn) return;
      const key = btn.getAttribute("data-clear");
      const index = $$("#active-filters [data-clear]").indexOf(btn);
      if (key === "all") Object.assign(state, DEFAULTS);
      else state[key] = DEFAULTS[key];
      syncControls();
      apply();
      const left = $$("#active-filters [data-clear]");
      const next = key === "all" ? null : left[Math.min(index, left.length - 1)];
      (next || $("#result-count")).focus();
    });

    $("#empty-reset").addEventListener("click", () => {
      Object.assign(state, DEFAULTS);
      syncControls();
      apply();
      $("#result-count").focus();
    });

    // A suggestion runs that search in the box, keeping the other filters.
    $("#empty-suggest").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-suggest]");
      if (!btn) return;
      state.q = btn.getAttribute("data-suggest");
      search.value = state.q;
      apply({ push: true });
      $("#result-count").focus();
    });

    // On wide screens the filters sit in the sidebar. Below that (styles.css,
    // 960px) the sidebar folds away behind the Filters button above the
    // results, so the first entry is not pushed under a screen of chips.
    // Only with this script can it fold, so no-script pages keep it open.
    const sidebar = $("#sidebar");
    const toggle = $("#filters-toggle");
    toggle.hidden = false;
    sidebar.classList.add("is-collapsed");
    const setPanel = (open) => {
      sidebar.classList.toggle("is-collapsed", !open);
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      onScroll();
    };
    toggle.addEventListener("click", () => setPanel(sidebar.classList.contains("is-collapsed")));

    // Under the filters: Clear filters, and on small screens a button that
    // folds the panel away and goes to the results it has narrowed.
    $("#panel-actions").hidden = false;
    $("#panel-clear").addEventListener("click", () => {
      Object.assign(state, DEFAULTS, { q: state.q });
      syncControls();
      apply();
      $("#result-count").focus();
    });
    $("#panel-done").addEventListener("click", () => {
      setPanel(false);
      $("#catalog").scrollIntoView({ block: "start" });
      $("#result-count").focus({ preventScroll: true });
    });
    // Escape inside the open panel folds it and returns to its button.
    sidebar.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || sidebar.classList.contains("is-collapsed") || toggle.hidden || getComputedStyle(toggle).display === "none") return;
      setPanel(false);
      toggle.focus();
    });

    openMoreIfSet();

    const top = $("#to-top");
    // Returns to the catalog's search and filters, which on small screens have
    // scrolled away. It used to scroll to the page top and then focus search
    // further down, leaving keyboard users typing into a field off screen.
    top.addEventListener("click", () => {
      const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
      $("#catalog").scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
      search.focus({ preventScroll: true });
    });

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    onScroll();

    // Escape clears the search. "/" and the other keys are in theme.js,
    // which every page loads.
    document.addEventListener("keydown", (e) => {
      const el = document.activeElement;
      if (e.key === "Escape" && el === search && search.value) {
        search.value = "";
        state.q = "";
        apply();
      }
    });

  }

  /** A link or Back that sets a filter under "More filters" opens it, so what is narrowing the list is on screen. */
  function openMoreIfSet() {
    if (activeFilterChips(state, DEFAULTS, CHOICE_LABELS).some((c) => MORE_FIELDS.has(c.key))) $(".more-filters").open = true;
  }

  function syncControls() {
    $("#search").value = state.q;
    for (const f of FILTERS) {
      if (!f.control) continue;
      if (f.kind === "switch") $(f.control).checked = state[f.field];
      else $(f.control).value = state[f.field];
    }
  }

  /* --------------------------------------------------------------- init */

  readUrl();
  adoptNodes();
  renderCategoryFilters();
  bindControls();
  bindViewActions();
  syncControls();
  restoreLimit();
  apply();
  restoreScroll();

})();
