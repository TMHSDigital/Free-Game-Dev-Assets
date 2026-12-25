#!/usr/bin/env node
/**
 * Rewrites the contributor pictures in README.md from GitHub's contributor
 * list: everyone with a commit on main except bots and the maintainer, most
 * commits first. Run
 * monthly by .github/workflows/contributors.yml, or by hand with
 * npm run contributors. Set GITHUB_TOKEN if GitHub's anonymous limit is reached. The README also links GitHub's own
 * page, which is always current, so CI does not check this block.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cliArgs } from "./lib/cli.mjs";
import { syncContributors } from "./lib/scaffold.mjs";

const REPO = "TMHSDigital/Free-Game-Dev-Assets";
/** Contributors GitHub's list misses, because their commit email is on no account. */
const ALSO = ["SecondWindMC"];

cliArgs({}, "node site/contributors.mjs");
const README = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "README.md");
const token = process.env.GITHUB_TOKEN;
const logins = [];
for (let page = 1; ; page += 1) {
  const res = await fetch(`https://api.github.com/repos/${REPO}/contributors?per_page=100&page=${page}`, {
    headers: { accept: "application/vnd.github+json", "user-agent": "free-game-dev-assets", ...(token ? { authorization: `Bearer ${token}` } : {}) },
  });
  if (!res.ok) {
    console.error(`GitHub answered ${res.status}; README.md is unchanged`);
    process.exit(1);
  }
  const people = await res.json();
  logins.push(...people.filter((p) => p.type === "User" && p.login !== REPO.split("/")[0]).map((p) => p.login));
  if (people.length < 100) break;
}
const all = [...new Set([...logins, ...ALSO])];
fs.writeFileSync(README, syncContributors(fs.readFileSync(README, "utf8"), all));
console.log(`README.md lists ${all.length} contributors`);
