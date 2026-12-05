/**
 * Theme choice (#111): dark by default, light when the reader picks it, kept
 * in this browser. Loaded as a plain blocking script in <head> so the colours
 * are right before the first paint; the Content-Security-Policy allows no
 * inline script, so this file is it. The header button switches between the
 * two. It also registers the offline service worker (sw.js) and the keyboard
 * shortcuts every page shares (below). Pages work without it.
 */
(() => {
  // This script's own URL: sw.js sits beside it at the site root.
  const here = document.currentScript ? document.currentScript.src : document.baseURI;
  const KEY = "fgda:theme";
  const BAR = { dark: "#151619", light: "#ffffff" };
  // Anything but "light" (nothing stored, or an older "system" or "dark") is dark.
  const read = () => {
    try {
      return localStorage.getItem(KEY) === "light" ? "light" : "dark";
    } catch {
      return "dark";
    }
  };
  const apply = (choice) => {
    if (choice === "light") document.documentElement.setAttribute("data-theme", "light");
    else document.documentElement.removeAttribute("data-theme");
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", BAR[choice]);
  };
  let current = read();
  apply(current);

  document.addEventListener("DOMContentLoaded", () => {
    apply(current);
    const btn = document.getElementById("theme-toggle");
    if (btn) {
      // The button names the theme it switches to.
      const show = (c) => {
        const other = c === "light" ? "dark" : "light";
        btn.textContent = other === "light" ? "Light" : "Dark";
        btn.setAttribute("aria-label", `Switch to the ${other} theme`);
      };
      btn.hidden = false;
      show(current);
      btn.addEventListener("click", () => {
        const next = current === "light" ? "dark" : "light";
        current = next;
        try {
          if (next === "dark") localStorage.removeItem(KEY);
          else localStorage.setItem(KEY, next);
        } catch {
          // Storage off: the choice lasts for this page only.
        }
        apply(next);
        show(next);
      });
    }
    // Offline copy of the catalog.
    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
      navigator.serviceWorker.register(new URL("sw.js", here)).catch(() => {});
    }
  });

  /* Keyboard shortcuts, on every page. None fires while you are typing in a
     field, or with Ctrl, Cmd or Alt held (those belong to the browser).
       /      focus the search box in the header
       j / k  next / previous result (any page with entry cards); on an
              entry page, the next / previous entry in its category
       s      add the focused result (or this entry) to the shortlist, or take it off
       ?      list these keys */
  const KEYS = [
    ["/", "Search"],
    ["j", "Next result, or the next entry"],
    ["k", "Previous result, or the previous entry"],
    ["s", "Add the current result or entry to your shortlist, or remove it"],
    ["?", "Show these shortcuts"],
    ["Esc", "Clear the search, or close this list"],
  ];
  let help = null;
  const showHelp = () => {
    if (!help) {
      help = document.createElement("dialog");
      help.className = "keys-help";
      help.setAttribute("aria-labelledby", "keys-help-title");
      const rows = KEYS.map(([k, what]) => `<div><dt><kbd>${k}</kbd></dt><dd>${what}</dd></div>`).join("");
      help.innerHTML = `<h2 id="keys-help-title">Keyboard shortcuts</h2><dl>${rows}</dl><form method="dialog"><button class="btn-ghost">Close</button></form>`;
      document.body.append(help);
    }
    if (help.open) help.close();
    else if (typeof help.showModal === "function") help.showModal();
  };
  const visibleCards = () => [...document.querySelectorAll(".entry-card")].filter((c) => c.offsetParent !== null);
  const moveBy = (step) => {
    const cards = visibleCards();
    if (!cards.length) {
      // An entry page: its pager links the neighbours in the category.
      const near = document.querySelector(`.page-pager a[rel="${step > 0 ? "next" : "prev"}"]`);
      if (near) location.href = near.href;
      return;
    }
    const at = cards.indexOf(document.activeElement && document.activeElement.closest(".entry-card"));
    const next = cards[at < 0 ? (step > 0 ? 0 : cards.length - 1) : Math.min(cards.length - 1, Math.max(0, at + step))];
    const link = next.querySelector(".entry-link") || next.querySelector("a");
    if (!link) return;
    link.focus({ preventScroll: true });
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    next.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
  };
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    const el = document.activeElement;
    const typing = el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
    if (typing) return;
    if (e.key === "/") {
      const box = document.querySelector(".header-search input");
      if (!box) return;
      e.preventDefault();
      box.focus();
      box.select();
    } else if (e.key === "j" || e.key === "k") {
      e.preventDefault();
      moveBy(e.key === "j" ? 1 : -1);
    } else if (e.key === "s") {
      const toggle = (el && el.closest(".entry-card")?.querySelector(".shortlist-toggle")) || document.querySelector(".entry-aside .shortlist-toggle:not([hidden])");
      if (!toggle) return;
      e.preventDefault();
      toggle.click();
    } else if (e.key === "?") {
      e.preventDefault();
      showHelp();
    }
  });
  document.addEventListener("click", (e) => {
    if (e.target.closest && e.target.closest("[data-keys-help]")) showHelp();
  });

  // The header's Shortlist link, shown once something is on it. The list
  // itself lives on the catalog page (#shortlist); shortlist.js announces
  // changes, and another tab's changes arrive as a storage event.
  const showShortlist = (n) => {
    const link = document.querySelector(".nav-shortlist");
    if (!link) return;
    link.hidden = !n;
    link.querySelector("[data-shortlist-count]").textContent = n ? String(n) : "";
  };
  const storedShortlist = () => {
    try {
      const ids = JSON.parse(localStorage.getItem("fgda:shortlist") || "[]");
      return Array.isArray(ids) ? ids.length : 0;
    } catch {
      return 0;
    }
  };
  document.addEventListener("DOMContentLoaded", () => showShortlist(storedShortlist()));
  document.addEventListener("fgda:shortlist", (e) => showShortlist(e.detail));
  addEventListener("storage", (e) => {
    if (e.key === "fgda:shortlist") showShortlist(storedShortlist());
  });

  // A guide's "On this page" list marks the section being read: the last
  // heading that has scrolled past the top of the screen. theme.js runs in
  // the head, before the page is parsed, so this waits for it.
  document.addEventListener("DOMContentLoaded", () => {
    const toc = document.querySelector(".guide-toc");
    if (!toc) return;
    const links = [...toc.querySelectorAll("a[href^='#']")];
    const heads = links.map((a) => document.getElementById(decodeURIComponent(a.hash.slice(1)))).filter(Boolean);
    let ticking = false;
    const mark = () => {
      ticking = false;
      let at = 0;
      heads.forEach((h, i) => {
        if (h.getBoundingClientRect().top <= 120) at = i;
      });
      links.forEach((a, i) => (i === at ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
    };
    addEventListener(
      "scroll",
      () => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(mark);
      },
      { passive: true }
    );
    mark();
  });
})();
