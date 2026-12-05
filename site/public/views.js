/**
 * Cards / List. The same markup serves both views (site/lib/cards.mjs);
 * applyView flips `data-view` on a category's heading and cards. The
 * choice is remembered per kind of category (card-default or list-default)
 * and, once made with a results bar toggle, for every page. Pages work
 * without this script; it only adds the control.
 */

const KEY = (defaultView) => `fgda:view:${defaultView}-default`;

export function readStoredView(defaultView) {
  try {
    const v = localStorage.getItem(KEY(defaultView));
    return v === "cards" || v === "list" ? v : null;
  } catch {
    return null;
  }
}

export function storeView(defaultView, view) {
  try {
    if (view === defaultView) localStorage.removeItem(KEY(defaultView));
    else localStorage.setItem(KEY(defaultView), view);
  } catch {
    // Storage can be unavailable; the view still changes for this visit.
  }
}

/**
 * The page-wide Cards / List choice (the results bar toggle on the catalog
 * and the category pages). It is stored for both kinds of category, so
 * every page follows it. Null until one is made.
 */
const CHOSEN = "fgda:view";

export function readChosenView() {
  try {
    const v = localStorage.getItem(CHOSEN);
    return v === "cards" || v === "list" ? v : null;
  } catch {
    return null;
  }
}

export function chooseView(view) {
  try {
    localStorage.setItem(CHOSEN, view);
  } catch {
    // The view still changes for this visit.
  }
  storeView("cards", view);
  storeView("list", view);
}

/** Sets a category's view on its heading and its cards. */
export function applyView(root, cat, view) {
  for (const el of root.querySelectorAll(`.group-heading[data-cat="${CSS.escape(cat)}"], .entry-card[data-cat="${CSS.escape(cat)}"]`)) {
    el.setAttribute("data-view", view);
  }
}
