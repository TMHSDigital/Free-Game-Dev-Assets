#!/usr/bin/env node
/**
 * Makes the README's banner and search clip in docs/images/readme/, each for
 * GitHub's light and dark themes and for desktop and phone widths.
 *
 *   npm run readme-art                 both
 *   npm run readme-art -- --only banner
 *   npm run readme-art -- --only clip [--url <site>]
 *
 * The banner is drawn from site/public/fonts and the committed thumbnails of
 * the CC0 entries in TILES. It states no count, so a new entry never makes it
 * stale. The clip types a search into the live site (or --url, such as a
 * local `npm run serve`) and is dated in the README caption: change that date
 * when you retake it. Needs Chrome, Chromium or Edge (CHROME_PATH picks one),
 * and ffmpeg for the clip. Nothing runs this in CI.
 */
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cliArgs } from "./lib/cli.mjs";
import { cdp, devtoolsUrl, findChrome, removeProfile } from "./lib/devtools.mjs";
import { parseFrontmatter } from "./lib/frontmatter.mjs";

const SITE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(SITE, "..");
const OUT = path.join(ROOT, "docs", "images", "readme");
const LIVE = "https://tmhsdigital.github.io/Free-Game-Dev-Assets/";

/** The first tile is the large one, and the one QUOTE is about. */
const TILES = [
  { entry: "2d/kenney-tiny-town" },
  { entry: "3d/kenney-castle-kit" },
  { entry: "2d/luizmelo-martial-hero" },
  { entry: "3d/quaternius-stylized-nature-megakit" },
  { entry: "3d/ggbotnet-psx-cars" },
  { entry: "2d/openpeeps" },
];
/** Words and date from an Evidence line of the first tile's entry; checked before drawing. */
const QUOTE = { text: "free to use in personal, educational and commercial projects", date: "2026-09-22", name: "Kenney Tiny Town" };

const THEMES = {
  light: { ink: "#141414", muted: "#5c5f66", ok: "#17713f" },
  dark: { ink: "#e8e6e1", muted: "#a3a6ad", ok: "#5fcf8e" },
};
const BANNER_SIZES = { "": { width: 1280, height: 440 }, "-phone": { width: 440, height: 560 } };
const CLIP_SIZES = { "": { width: 1200, height: 750, scale: 1 }, "-phone": { width: 390, height: 640, scale: 2 } };
const SEARCH = "dungeon";

const dataUri = (file, type) => `data:${type};base64,${fs.readFileSync(path.join(SITE, "public", file)).toString("base64")}`;

/** Refuses art that is not plainly CC0, and a quote its entry does not carry. */
function checkSources() {
  TILES.forEach(({ entry }, i) => {
    const text = fs.readFileSync(path.join(ROOT, "catalog", `${entry}.md`), "utf8");
    const { meta } = parseFrontmatter(text);
    if (meta.license !== "CC0" || meta.status !== "active") throw new Error(`${entry} is no longer an active CC0 entry; pick another tile`);
    if (i === 0 && !text.split("\n").some((l) => l.includes(QUOTE.date) && l.includes(QUOTE.text))) throw new Error(`${entry} has no Evidence line with the banner's quote`);
  });
}

function bannerHtml(theme, phone) {
  const c = THEMES[theme];
  const tiles = TILES.map(({ entry }) => `<img src="${dataUri(`thumbs/${path.basename(entry)}.webp`, "image/webp")}">`).join("");
  return `<!DOCTYPE html><meta charset="utf-8"><style>
@font-face { font-family: "Public Sans"; src: url("${dataUri("fonts/public-sans.woff2", "font/woff2")}") format("woff2"); font-weight: 100 900; }
* { box-sizing: border-box; margin: 0; }
body { width: 100vw; height: 100vh; overflow: hidden; color: ${c.ink}; font-family: "Public Sans"; display: flex; gap: 48px; align-items: center; padding: 4px; }
.words { flex: 1; }
h1 { font-size: 98px; line-height: 0.94; font-weight: 800; letter-spacing: -0.035em; }
q { display: block; margin-top: 34px; padding-left: 18px; border-left: 5px solid ${c.ok}; font-size: 23px; line-height: 1.35; font-weight: 500; quotes: "\\201C" "\\201D"; }
p { margin-top: 8px; padding-left: 23px; font-size: 18px; color: ${c.muted}; }
.sheet { width: 744px; height: 100%; display: grid; grid-template: repeat(3, 1fr) / repeat(3, 1fr); gap: 10px; }
.sheet img { width: 100%; height: 100%; min-height: 0; object-fit: cover; border-radius: 6px; }
.sheet img:first-child { grid-area: 1 / 1 / 3 / 3; outline: 5px solid ${c.ok}; outline-offset: -1px; }
.phone { flex-direction: column; align-items: stretch; gap: 22px; }
.phone .words { flex: none; }
.phone h1 { font-size: 68px; }
.phone q { margin-top: 20px; font-size: 21px; }
.phone p { font-size: 17px; }
.phone .sheet { width: 100%; flex: 1; min-height: 0; gap: 7px; }
</style><body class="${phone ? "phone" : ""}">
<div class="words"><h1>Free<br>Game Dev<br>Assets</h1><q>${QUOTE.text}</q><p>${QUOTE.name}, read ${QUOTE.date}</p></div>
<div class="sheet">${tiles}</div>`;
}

async function shoot(page, params) {
  return Buffer.from((await page("Page.captureScreenshot", params)).data, "base64");
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function drawBanners(page) {
  checkSources();
  await page("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
  const { frameTree } = await page("Page.getFrameTree");
  for (const theme of Object.keys(THEMES)) {
    for (const [suffix, size] of Object.entries(BANNER_SIZES)) {
      await page("Emulation.setDeviceMetricsOverride", { ...size, deviceScaleFactor: 2, mobile: false });
      await page("Page.setDocumentContent", { frameId: frameTree.frame.id, html: bannerHtml(theme, suffix !== "") });
      await page("Runtime.evaluate", { expression: "Promise.all([document.fonts.load('800 20px \"Public Sans\"'), ...[...document.images].map((i) => i.decode())]).then(() => true)", awaitPromise: true });
      write(`banner-${theme}${suffix}.webp`, await shoot(page, { format: "webp", quality: 84 }));
    }
  }
  await page("Emulation.setDefaultBackgroundColorOverride", {});
}

function write(name, bytes) {
  fs.writeFileSync(path.join(OUT, name), bytes);
  console.log(`Wrote docs/images/readme/${name} (${Math.round(bytes.length / 1024)} KB)`);
}

/** One screenshot per step, each held for `ms`, then joined into a looping WebP. */
async function drawClips(page, url, tmp) {
  const js = async (expression) => {
    const r = await page("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`the site did not respond as expected: ${r.exceptionDetails.exception?.description || expression}`);
    return r.result.value;
  };
  for (const theme of Object.keys(THEMES)) {
    for (const [suffix, { width, height, scale }] of Object.entries(CLIP_SIZES)) {
      const dir = fs.mkdtempSync(path.join(tmp, "clip-"));
      const frames = [];
      const hold = async (ms) => {
        const file = `${String(frames.length).padStart(3, "0")}.png`;
        fs.writeFileSync(path.join(dir, file), await shoot(page, { format: "png" }));
        frames.push({ file, ms });
      };
      await page("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: suffix !== "" });
      await page("Page.navigate", { url });
      await sleep(2500);
      // A fresh view each time: no stored list/cards choice, and this theme.
      await js(`localStorage.clear(); if ((document.documentElement.dataset.theme || "dark") !== "${theme}") document.querySelector("#theme-toggle").click(); document.querySelector("#search").focus()`);
      await sleep(400);
      await hold(1100);
      for (let n = 1; n <= SEARCH.length; n++) {
        await js(`{ const s = document.querySelector("#search"); s.value = ${JSON.stringify(SEARCH.slice(0, n))}; s.dispatchEvent(new Event("input", { bubbles: true })); }`);
        await sleep(600);
        await hold(130);
      }
      frames.at(-1).ms = 1300;
      await js(`document.querySelector("#filter-no-attr").click()`);
      await sleep(900);
      await hold(suffix ? 500 : 3200);
      if (suffix) {
        // On a phone the results start below the first screen.
        const to = await js(`Math.round([...document.querySelectorAll("#catalog a, main a")].find((a) => /dungeon/i.test(a.textContent) && a.getBoundingClientRect().height).getBoundingClientRect().top + scrollY - 90)`);
        for (let i = 1; i <= 6; i++) {
          const t = i / 6;
          await js(`scrollTo({ top: ${Math.round(to * t * t * (3 - 2 * t))}, behavior: "instant" })`);
          await sleep(120);
          await hold(80);
        }
        await sleep(500);
        await hold(3000);
      }
      const list = frames.map((f) => `file '${f.file}'\nduration ${f.ms / 1000}`).join("\n");
      // The concat demuxer needs the last file twice to honour its duration.
      fs.writeFileSync(path.join(dir, "frames.txt"), `${list}\nfile '${frames.at(-1).file}'\n`);
      const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-i", "frames.txt", "-fps_mode", "vfr", "-c:v", "libwebp_anim", "-quality", "80", "-compression_level", "5", "-loop", "0", "out.webp"], { cwd: dir, encoding: "utf8", windowsHide: true });
      if (r.status !== 0) throw new Error(`ffmpeg failed: ${r.stderr || r.error?.message}`);
      write(`search-${theme}${suffix}.webp`, fs.readFileSync(path.join(dir, "out.webp")));
    }
  }
}

async function main() {
  const { values: flags } = cliArgs({ only: { type: "string" }, url: { type: "string" } }, "node site/readme-art.mjs [--only banner|clip] [--url <site>]");
  if (flags.only && !["banner", "clip"].includes(flags.only)) throw new Error("--only takes banner or clip");
  const chrome = findChrome();
  if (!chrome) throw new Error("No Chrome, Chromium or Edge found; set CHROME_PATH");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "readme-art-"));
  const profileDir = path.join(tmp, "profile");
  const child = spawn(chrome, [
    "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", "--no-default-browser-check",
    "--disable-extensions", "--force-color-profile=srgb", "--remote-debugging-port=0",
    `--user-data-dir=${profileDir}`, "about:blank",
  ], { stdio: "ignore", windowsHide: true });
  try {
    const ws = new WebSocket(await devtoolsUrl(profileDir, child));
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve, { once: true });
      ws.addEventListener("error", () => reject(new Error("DevTools WebSocket failed")), { once: true });
    });
    const c = cdp(ws);
    const { targetId } = await c.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await c.send("Target.attachToTarget", { targetId, flatten: true });
    const page = (method, params = {}) => c.send(method, params, sessionId);
    await page("Page.enable");
    if (flags.only !== "clip") await drawBanners(page);
    // Tells the site's counter (site/public/count.js) not to count these visits.
    await page("Page.addScriptToEvaluateOnNewDocument", { source: "Object.defineProperty(navigator, 'globalPrivacyControl', { value: true })" });
    if (flags.only !== "banner") await drawClips(page, flags.url || LIVE, tmp);
    await c.send("Browser.close").catch(() => {});
    ws.close();
  } finally {
    child.kill();
    await removeProfile(tmp);
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
