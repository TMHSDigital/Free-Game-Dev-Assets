#!/usr/bin/env node
/**
 * Renders each listed entry's own social card, site/dist/entry/<id>/card.png
 * (#117), which the entry page's og:image points at. Run after the build:
 *
 *   npm run build && node site/entry-cards.mjs
 *
 * One headless Chrome (or Chromium, or Edge; set CHROME_PATH to pick) is
 * driven over the DevTools protocol, so the whole catalog takes about a
 * minute instead of one browser launch per entry. No dependencies: Node's
 * built-in WebSocket speaks the protocol. The cards are build output only,
 * never committed; ci.yml renders them before the Pages upload.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cdp, devtoolsUrl, findChrome, removeProfile } from "./lib/devtools.mjs";
import { ENTRY_CARD_NAME, entryCardHtml, OG_CARD_HEIGHT, OG_CARD_WIDTH, pngSize } from "./lib/og-card.mjs";
import { createSiteServer } from "./serve.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(__dirname, "dist");
const STAGE = "_entry-cards";

async function main() {
  const dataPath = path.join(DIST, "data.json");
  if (!fs.existsSync(dataPath)) {
    console.error("site/dist has no data.json; run npm run build first");
    process.exit(1);
  }
  const data = JSON.parse(fs.readFileSync(dataPath, "utf8"));
  const labels = Object.fromEntries(Object.entries(data.categories || {}).map(([id, c]) => [id, c.label]));
  const entries = data.entries.filter((e) => fs.existsSync(path.join(DIST, "entry", e.id, "index.html")));
  const chrome = findChrome();
  if (!chrome) {
    console.error("No Chrome, Chromium or Edge found; set CHROME_PATH");
    process.exit(1);
  }

  // Stage one HTML file per card inside dist so the fonts load same-origin.
  const stageDir = path.join(DIST, STAGE);
  fs.rmSync(stageDir, { recursive: true, force: true });
  fs.mkdirSync(stageDir);
  for (const e of entries) {
    fs.writeFileSync(path.join(stageDir, `${e.id}.html`), entryCardHtml(e, { siteTitle: data.site?.title || "Free Game Dev Assets", categoryLabel: labels[e.category] || e.category, fontRoot: "/" }));
  }

  const server = createSiteServer(DIST);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), "entry-cards-"));
  const child = spawn(chrome, [
    "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", "--no-default-browser-check",
    "--disable-extensions", "--force-color-profile=srgb", "--remote-debugging-port=0",
    `--user-data-dir=${profileDir}`, "about:blank",
  ], { stdio: ["ignore", "ignore", "pipe"] });
  child.stderr.resume();

  let written = 0;
  try {
    const ws = new WebSocket(await devtoolsUrl(profileDir, child));
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve, { once: true });
      ws.addEventListener("error", () => reject(new Error("DevTools WebSocket failed")), { once: true });
    });
    const c = cdp(ws);
    const { targetId } = await c.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await c.send("Target.attachToTarget", { targetId, flatten: true });
    await c.send("Page.enable", {}, sessionId);
    await c.send("Emulation.setDeviceMetricsOverride", { width: OG_CARD_WIDTH, height: OG_CARD_HEIGHT, deviceScaleFactor: 1, mobile: false }, sessionId);
    for (const e of entries) {
      const loaded = c.once("Page.loadEventFired", sessionId);
      await c.send("Page.navigate", { url: `http://127.0.0.1:${port}/${STAGE}/${encodeURIComponent(e.id)}.html` }, sessionId);
      await loaded;
      await c.send("Runtime.evaluate", { expression: "document.fonts.ready.then(() => true)", awaitPromise: true }, sessionId);
      const { data: b64 } = await c.send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: OG_CARD_WIDTH, height: OG_CARD_HEIGHT, scale: 1 } }, sessionId);
      const png = Buffer.from(b64, "base64");
      const size = pngSize(png);
      if (!size || size.width !== OG_CARD_WIDTH || size.height !== OG_CARD_HEIGHT) throw new Error(`${e.id}: expected a ${OG_CARD_WIDTH}x${OG_CARD_HEIGHT} PNG`);
      fs.writeFileSync(path.join(DIST, "entry", e.id, ENTRY_CARD_NAME), png);
      written++;
    }
    await c.send("Browser.close").catch(() => {});
    ws.close();
  } finally {
    child.kill();
    server.close();
    fs.rmSync(stageDir, { recursive: true, force: true });
    await removeProfile(profileDir);
  }
  console.log(`Rendered ${written} entry cards (${OG_CARD_WIDTH}x${OG_CARD_HEIGHT}) into site/dist/entry/<id>/${ENTRY_CARD_NAME}`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
