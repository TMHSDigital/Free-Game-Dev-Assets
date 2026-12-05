/**
 * A category page. The list is complete without this script; with it the
 * page gains the Cards / List toggle, a filter box and the two licence
 * switches in the sidebar (counts beside each), and the sidebar folds
 * behind a button on small screens. The filter state is kept in the URL
 * (?q=, commercial=1, noattr=1), so a filtered list can be shared.
 */
import { chooseView, readChosenView, readStoredView, applyView } from "./views.js";

(() => {
  const grid = document.getElementById("entry-grid");
  if (!grid) return;
  const $ = (id) => document.getElementById(id);
  const cards = [...grid.querySelectorAll(".entry-card")];
  const heading = grid.querySelector(".group-heading");
  const cat = heading?.getAttribute("data-cat") || "";
  const defaultView = heading?.getAttribute("data-view") || "list";

  /* Cards / List ------------------------------------------------------ */
  const toggle = $("results-view");
  function showView(view) {
    applyView(grid, cat, view);
    for (const btn of toggle.querySelectorAll("button")) btn.setAttribute("aria-pressed", btn.getAttribute("data-view") === view ? "true" : "false");
  }
  if (toggle) {
    toggle.hidden = false;
    showView(readChosenView() || readStoredView(defaultView) || defaultView);
    toggle.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-view]");
      if (!btn) return;
      chooseView(btn.getAttribute("data-view"));
      showView(btn.getAttribute("data-view"));
    });
  }

  /* Filters ----------------------------------------------------------- */
  const panel = $("page-filters");
  const box = $("page-filter");
  const commercial = $("page-commercial");
  const noAttr = $("page-no-attr");
  if (!panel || !box) return;
  panel.hidden = false;

  // Each card's text, once: name, summary, tags shown, formats.
  const text = new Map(cards.map((c) => [c, c.textContent.toLowerCase().replace(/\s+/g, " ")]));
  const isCommercial = (c) => ["true", "varies"].includes(c.getAttribute("data-commercial"));
  const isFree = (c) => c.getAttribute("data-credit") === "no";
  const words = () => box.value.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (c, w) => w.every((word) => text.get(c).includes(word));

  const params = new URLSearchParams(location.search);
  box.value = params.get("q") || "";
  commercial.checked = params.get("commercial") === "1";
  noAttr.checked = params.get("noattr") === "1";

  const count = $("result-count");
  const total = cards.length;
  const word = (n) => `${n} ${n === 1 ? "source" : "sources"}`;

  function apply() {
    const w = words();
    const typed = cards.filter((c) => matches(c, w));
    let shown = 0;
    for (const c of cards) {
      const on = typed.includes(c) && (!commercial.checked || isCommercial(c)) && (!noAttr.checked || isFree(c));
      c.hidden = !on;
      if (on) shown++;
    }
    // A switch's count is the list with it on, the other one as it is.
    document.querySelector('[data-facet="commercial"]').textContent = String(typed.filter((c) => isCommercial(c) && (!noAttr.checked || isFree(c))).length);
    document.querySelector('[data-facet="noattr"]').textContent = String(typed.filter((c) => isFree(c) && (!commercial.checked || isCommercial(c))).length);
    const filtered = w.length || commercial.checked || noAttr.checked;
    count.textContent = filtered ? `${shown} of ${word(total)}` : word(total);
    const n = heading?.querySelector(".group-n");
    if (n) n.textContent = String(shown);
    $("page-empty").hidden = shown > 0;
    // Nothing here: the same words across every category.
    const all = new URLSearchParams();
    if (box.value.trim()) all.set("q", box.value.trim());
    $("page-search-all").href = `../../${all.size ? `?${all}` : ""}#catalog`;
    const next = new URLSearchParams();
    if (box.value.trim()) next.set("q", box.value.trim());
    if (commercial.checked) next.set("commercial", "1");
    if (noAttr.checked) next.set("noattr", "1");
    try {
      history.replaceState(null, "", `${location.pathname}${next.size ? `?${next}` : ""}${location.hash}`);
    } catch {
      // The list is right; only the address bar is stale.
    }
  }

  let timer = 0;
  box.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(apply, 100);
  });
  box.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && box.value) {
      box.value = "";
      apply();
    }
  });
  commercial.addEventListener("change", apply);
  noAttr.addEventListener("change", apply);
  $("page-reset").addEventListener("click", () => {
    box.value = "";
    commercial.checked = false;
    noAttr.checked = false;
    apply();
    box.focus();
  });
  apply();

  /* Small screens: the sidebar folds behind its button ---------------- */
  const sidebar = $("sidebar");
  const fold = $("filters-toggle");
  if (sidebar && fold) {
    fold.hidden = false;
    sidebar.classList.add("is-collapsed");
    fold.addEventListener("click", () => {
      const open = sidebar.classList.toggle("is-collapsed") === false;
      fold.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }
})();
