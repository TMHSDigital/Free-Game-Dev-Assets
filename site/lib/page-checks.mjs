/** Checks run on every generated page; the build fails on any error. */
import path from "node:path";
import { ANY_SCHEME_RE, CSP_META, EXTERNAL_SCHEME_RE, SEO_DESCRIPTION_MAX, SEO_TITLE_MAX } from "./shared.mjs";

const unescape = (s) => s.replace(/&(amp|lt|gt|quot|#39);/g, (m) => ({ "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" })[m]);

const LEAKS = [
  [/\*\*/, "a double asterisk"],
  [/\]\(/, "a markdown link"],
  [/`/, "a backtick"],
];

// The ARIA 1.2 states and properties a page may use. A misspelled one
// ("aria-labeledby") is ignored by every browser without a word.
const ARIA_ATTRS = new Set(
  ("activedescendant atomic autocomplete braillelabel brailleroledescription busy checked colcount colindex colspan controls current " +
    "describedby description details disabled errormessage expanded flowto haspopup hidden invalid keyshortcuts label labelledby level live " +
    "modal multiline multiselectable orientation owns placeholder posinset pressed readonly relevant required roledescription rowcount rowindex " +
    "rowspan selected setsize sort valuemax valuemin valuenow valuetext").split(" ")
);

/** ARIA attributes that do not exist, and label references to ids the page lacks. */
export function checkAria(html, file) {
  const errors = [];
  const ids = pageIds(html);
  const seen = new Set();
  for (const [tag] of String(html).matchAll(/<[a-z][^>]*>/gi)) {
    for (const [, name, value] of tag.matchAll(/\saria-([a-z]+)(?:="([^"]*)")?/gi)) {
      if (!ARIA_ATTRS.has(name)) seen.add(`${file}: aria-${name} is not an ARIA attribute, so browsers ignore it`);
      if (name !== "labelledby" && name !== "describedby") continue;
      for (const id of unescape(value || "").split(/\s+/).filter(Boolean)) {
        if (!ids.has(id)) seen.add(`${file}: aria-${name}="${id}" names no id on this page`);
      }
    }
  }
  errors.push(...seen);
  return errors;
}

/** Every id="..." in a page, unescaped. */
export function pageIds(html) {
  return new Set([...String(html).matchAll(/\sid="([^"]+)"/g)].map((m) => unescape(m[1])));
}

/** The fragment of a link, decoded, or null when it has none worth checking ("#" alone, a text fragment). */
function fragmentOf(href) {
  const i = href.indexOf("#");
  if (i === -1) return null;
  const raw = href.slice(i + 1);
  if (!raw || raw.startsWith(":~:")) return null;
  try {
    return decodeURIComponent(unescape(raw));
  } catch {
    return unescape(raw);
  }
}

/**
 * `kindOf(rel)` says whether a dist path is a "file", a "dir" (with an
 * index.html) or missing. `idsOf(rel)`, when given, returns the ids of the
 * built page at that dist path (or null when it cannot tell), so a link's
 * #fragment is checked against the page it points at.
 */
export function checkPage(html, { file, kindOf, idsOf = null }) {
  const errors = [];
  const text = html
    .replace(/<script[\s\S]*?<\/script[^>]*>/gi, " ")
    .replace(/<style[\s\S]*?<\/style[^>]*>/gi, " ")
    .replace(/<code>[\s\S]*?<\/code>/g, " ")
    .replace(/<[^>]+>/g, " ");
  for (const [re, what] of LEAKS) if (re.test(text)) errors.push(`${file}: leaked markdown (${what})`);
  // Fonts are self-hosted (site/public/fonts/); a third-party font request is a privacy and speed regression.
  if (/fonts\.googleapis\.com|fonts\.gstatic\.com/.test(html)) errors.push(`${file}: references Google Fonts`);
  const h1 = (html.match(/<h1[\s>]/g) || []).length;
  if (h1 !== 1) errors.push(`${file}: expected one h1, found ${h1}`);
  if (!/<link rel="canonical" href="[^"]+"/.test(html)) errors.push(`${file}: missing canonical link`);
  if (!html.includes(CSP_META)) errors.push(`${file}: missing the Content-Security-Policy meta tag (shared.mjs CSP_META)`);
  if (!/<title>[^<\s][^<]*<\/title>/.test(html)) errors.push(`${file}: missing or empty title`);
  errors.push(...checkAria(html, file));
  // Search results cut titles around 60 characters and descriptions around 160.
  const title = unescape(html.match(/<title>([^<]*)<\/title>/)?.[1] || "");
  if (title.length > SEO_TITLE_MAX) errors.push(`${file}: title is ${title.length} characters, over ${SEO_TITLE_MAX}`);
  const description = unescape(html.match(/<meta name="description" content="([^"]*)"/)?.[1] || "");
  if (description.length > SEO_DESCRIPTION_MAX) errors.push(`${file}: description is ${description.length} characters, over ${SEO_DESCRIPTION_MAX}`);
  const dir = path.posix.dirname(file);
  let ownIds = null;
  for (const m of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
    const href = m[1];
    if (EXTERNAL_SCHEME_RE.test(href)) continue;
    if (href.startsWith("#")) {
      const frag = fragmentOf(href);
      ownIds ??= pageIds(html);
      if (frag !== null && !ownIds.has(frag)) errors.push(`${file}: link ${href} names no id on this page`);
      continue;
    }
    const scheme = href.match(ANY_SCHEME_RE);
    if (scheme) {
      errors.push(`${file}: link ${href} uses the unsupported scheme "${scheme[1].toLowerCase()}:"`);
      continue;
    }
    const clean = href.split(/[?#]/)[0];
    let target = path.posix.normalize(path.posix.join(dir, clean || ".")).replace(/\/$/, "");
    if (target === ".") target = "";
    if (target.startsWith("..")) {
      errors.push(`${file}: link ${href} leaves the site`);
      continue;
    }
    const kind = kindOf(target);
    if (!kind) {
      errors.push(`${file}: link ${href} does not resolve`);
      continue;
    }
    const frag = fragmentOf(href);
    if (frag !== null && idsOf) {
      const page = kind === "dir" ? (target ? `${target}/index.html` : "index.html") : target;
      const ids = page.endsWith(".html") ? idsOf(page) : null;
      if (ids && !ids.has(frag)) errors.push(`${file}: link ${href} names no id on ${page}`);
    }
  }
  return errors;
}
