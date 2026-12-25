/**
 * Headless Chrome (or Chromium, or Edge) over the DevTools protocol, shared
 * by site/og-card.mjs, site/entry-cards.mjs and site/readme-art.mjs. No
 * dependencies: Node's built-in WebSocket speaks the protocol.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromeCandidates } from "./og-card.mjs";

/** The first installed browser from chromeCandidates, or null. */
export function findChrome() {
  for (const bin of chromeCandidates(process.platform, process.env)) {
    if (path.isAbsolute(bin) && !fs.existsSync(bin)) continue;
    // Chrome on Windows prints nothing for --version; existing is enough there.
    if (process.platform === "win32") return bin;
    const r = spawnSync(bin, ["--version"], { encoding: "utf8", timeout: 20000 });
    if (r.status === 0) return bin;
  }
  return null;
}

/** Resolves the browser's DevTools WebSocket URL once Chrome writes DevToolsActivePort. */
export async function devtoolsUrl(profileDir, child) {
  const file = path.join(profileDir, "DevToolsActivePort");
  for (let i = 0; i < 300; i++) {
    if (child.exitCode !== null) throw new Error(`Chrome exited early (${child.exitCode})`);
    if (fs.existsSync(file)) {
      const [port, wsPath] = fs.readFileSync(file, "utf8").split("\n");
      if (port && wsPath) return `ws://127.0.0.1:${port.trim()}${wsPath.trim()}`;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("Chrome did not open a DevTools port in 30 s");
}

/** Deletes a temp folder that held a browser profile. Windows keeps it locked until Chrome's helpers have gone, so retry for 5 s. */
export async function removeProfile(dir) {
  for (let i = 0; i < 20 && fs.existsSync(dir); i++) {
    if (i) await new Promise((r) => setTimeout(r, 250));
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {}
  }
}

/** A minimal DevTools protocol client: send(method, params, sessionId) and once(event, sessionId). */
export function cdp(ws) {
  let nextId = 1;
  const pending = new Map();
  const waiters = [];
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(`${msg.error.message} (${msg.error.code})`));
      else resolve(msg.result);
      return;
    }
    for (let i = waiters.length - 1; i >= 0; i--) {
      const w = waiters[i];
      if (w.method === msg.method && w.sessionId === msg.sessionId) {
        waiters.splice(i, 1);
        w.resolve(msg.params);
      }
    }
  });
  return {
    send(method, params = {}, sessionId) {
      const id = nextId++;
      ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
      return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
    },
    once(method, sessionId) {
      return new Promise((resolve) => waiters.push({ method, sessionId, resolve }));
    },
  };
}
