/**
 * Theme choice (#111): dark by default, light when the reader picks it, kept
 * in this browser. Loaded as a plain blocking script in <head> so the colours
 * are right before the first paint; the Content-Security-Policy allows no
 * inline script, so this file is it. The header button switches between the
 * two. It also registers the offline service worker (sw.js). Pages work
 * without it.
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
})();
