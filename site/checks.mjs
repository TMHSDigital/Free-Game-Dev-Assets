/**
 * Catalog checks added by the 2026-09-22 review (batch B).
 *
 * Each function is pure and returns an array of error strings, so
 * site/checks.test.mjs can drive every one against a known-bad fixture
 * without touching the real catalog. validate.mjs wires them into the run.
 */

import path from "node:path";
import { ID_RE } from "./lib/entry-files.mjs";
import { evidenceSection } from "./lib/frontmatter.mjs";
import { caseMismatch } from "./lib/links.mjs";
import { markdownLinks } from "./lib/markdown.mjs";
import { ENGINE_LOCK_NOTES, isRealDate, MAINTENANCE_NOTES, PERSPECTIVES, STATUS_NOTES } from "./lib/shared.mjs";
import { headingSlug } from "./lib/guide-render.mjs";
import { isAttributionLicense, isPrivateHost, PREVIEW_LICENSES, previewEligibility, recordMismatch, safeImageUrl } from "./lib/thumbs.mjs";
import { parseStack, pickPath, StackError } from "./lib/stacks.mjs";
import { slugOf } from "./lib/search.mjs";

export { evidenceSection };

// A date standing on its own, not part of a longer token such as a path.
const DATE_TOKEN_RE = /(?<![\w/.-])(\d{4}-\d{2}-\d{2})(?![\w/-])/g;

/**
 * The dates written in an Evidence section, sorted. Dates inside URLs are
 * not evidence dates: a link to `.../releases/2026-09-20-notes` says when
 * the release was, not when the page was read.
 */
export function evidenceDates(ev) {
  const prose = ev
    .replace(/\]\([^)]*\)/g, "]")
    .replace(/<https?:[^>]*>/g, "")
    .replace(/https?:\/\/[^\s)>\]]+/g, "");
  return [...prose.matchAll(DATE_TOKEN_RE)].map((m) => m[1]).sort();
}

/** Generic hosts and distributors that are never a rights holder. */
export const GENERIC_HOSTS = new Set([
  "github",
  "github.com",
  "gitlab",
  "gitlab.com",
  "hugging face",
  "huggingface",
  "huggingface.co",
  "itch.io",
  "itch",
  "sourceforge",
  "sourceforge.net",
  "google drive",
  "dropbox",
  "archive.org",
  "internet archive",
  "opengameart",
  "opengameart.org",
  "google fonts",
  "fonts.google.com",
]);

/** Domains that host many rights holders, so publishers there may differ. */
const MULTI_PUBLISHER_DOMAINS = new Set([
  "github.com",
  "gitlab.com",
  "opengameart.org",
  "archive.org",
  "fonts.google.com",
]);

export function empty(v) {
  if (v === undefined || v === null) return true;
  if (typeof v === "string" && v.trim() === "") return true;
  if (Array.isArray(v) && v.length === 0) return true;
  return false;
}

/* ------------------------------------------------------------------ V1 */
/** `license` must be a value the vocabulary documents. */
export function checkLicenseVocabulary(rel, meta, vocab) {
  const errors = [];
  if (empty(meta.license)) return errors;
  const license = String(meta.license);
  if (!Object.prototype.hasOwnProperty.call(vocab.licenses, license)) {
    errors.push(
      `${rel} license "${license}" is not in site/license-vocabulary.json (add it there first, with its SPDX mapping and attribution expectation)`
    );
  }
  return errors;
}

/* --------------------------------------------------------------- V2/V3 */
/**
 * `license_spdx` must agree with what `license` implies:
 *   - a license with one SPDX id must carry it (V3, fillable but absent)
 *   - and must carry that exact id (V2, mismatch)
 *   - a license with no SPDX id must not carry one (V2, invented)
 *   - an ambiguous license must not be resolved by guessing (V2)
 */
export function checkSpdxConsistency(rel, meta, vocab, spdxAllowed) {
  const errors = [];
  if (empty(meta.license)) return errors;
  const license = String(meta.license);
  const spec = vocab.licenses[license];
  if (!spec) return errors; // V1 already reported it
  const recorded = empty(meta.license_spdx) ? null : String(meta.license_spdx);

  if (spec.spdx) {
    if (recorded === null) {
      errors.push(
        `${rel} license "${license}" maps to SPDX "${spec.spdx}" but license_spdx is absent`
      );
    } else if (recorded !== spec.spdx) {
      errors.push(
        `${rel} license "${license}" maps to SPDX "${spec.spdx}" but license_spdx is "${recorded}"`
      );
    } else if (spdxAllowed && !spdxAllowed.has(spec.spdx)) {
      errors.push(
        `${rel} license_spdx "${spec.spdx}" is not in site/spdx-allowed.json`
      );
    }
    return errors;
  }

  if (recorded !== null) {
    const why = spec.spdx_ambiguous
      ? ` ${spec.spdx_ambiguous}`
      : " That license value has no SPDX identifier.";
    errors.push(
      `${rel} license "${license}" must not carry license_spdx "${recorded}".${why}`
    );
  }
  return errors;
}

/* ------------------------------------------------------------------ V4 */
/**
 * A license whose attribution is `required` cannot silently set
 * `attribution_required: false`. Either the flag is true and an
 * attribution_string exists (validate.mjs enforces that pair), or the body
 * states the publisher's waiver on a marker line.
 */
export function checkAttributionConsistency(rel, meta, body, vocab) {
  const errors = [];
  if (empty(meta.license)) return errors;
  const spec = vocab.licenses[String(meta.license)];
  if (!spec || spec.attribution !== "required") return errors;
  if (meta.attribution_required !== false) return errors;
  if (body.includes(vocab.attribution_waiver_marker)) return errors;
  errors.push(
    `${rel} license "${meta.license}" requires attribution but attribution_required is false, ` +
      `and the body has no "${vocab.attribution_waiver_marker}" line explaining the publisher's waiver`
  );
  return errors;
}

/* ------------------------------------------------------------------ V8 */
/**
 * The check that defends the repo's central promise: a `verified` date may
 * never be newer than the evidence it claims to rest on. Bumping `verified`
 * without adding a dated Evidence line is exactly the failure this catches.
 * Also rejects impossible or future Evidence dates, and (V10) an Evidence section
 * that carries no date at all, whatever the entry's status.
 */
export function checkEvidenceDates(rel, meta, body, today) {
  const errors = [];
  const ev = evidenceSection(body);
  if (!ev) return errors; // presence is validate.mjs's job, and only for active
  const dates = evidenceDates(ev);
  if (!dates.length) {
    errors.push(`${rel} ## Evidence section carries no YYYY-MM-DD date`);
    return errors;
  }
  const validDates = dates.filter((date) => {
    if (isRealDate(date)) return true;
    errors.push(`${rel} Evidence date ${date} is not a real YYYY-MM-DD date`);
    return false;
  });
  if (!validDates.length) return errors;
  const newest = validDates[validDates.length - 1];
  if (newest > today) {
    errors.push(`${rel} Evidence date ${newest} is in the future`);
  }
  const verified = empty(meta.verified) ? null : String(meta.verified);
  if (isRealDate(verified) && verified > newest) {
    errors.push(
      `${rel} verified ${verified} is newer than its newest Evidence date ${newest}. ` +
        `A new verified date needs a dated Evidence line from the same check`
    );
  }
  return errors;
}

/* ------------------------------------------------------------------ V9 */
/** A deprecated entry must say why, on a marker line. */
export function checkDeprecationReason(rel, meta, body, vocab) {
  const errors = [];
  if (String(meta.status) !== "deprecated") return errors;
  if (body.includes(vocab.deprecation_reason_marker)) return errors;
  errors.push(
    `${rel} status deprecated needs a "${vocab.deprecation_reason_marker}" line giving the reason`
  );
  return errors;
}

/* ----------------------------------------------------------------- V39 */
/**
 * A needs-review entry says what is unresolved, as one `- Review:` line in
 * its Notes (#211), the way a deprecated one gives its reason (V9). Once the
 * entry is settled the line goes, so a stale question never shows.
 */
export function checkReviewQuestion(rel, meta, body) {
  const has = /^- Review:\s*\S/m.test(String(body));
  if (String(meta.status) === "needs-review" && !has) {
    return [`${rel} status needs-review needs a "- Review: <what is unresolved>" line in Notes (V39)`];
  }
  if (String(meta.status) !== "needs-review" && has) {
    return [`${rel} has a "- Review:" line but status is ${meta.status}: remove it once the question is settled (V39)`];
  }
  return [];
}

/* ----------------------------------------------------------------- V40 */
/**
 * A per-item entry is an aggregator whose license is settled as "set per
 * file or listing" (#99): its `license` is `varies`, and one `- Per item:`
 * line in Notes says how to read each item's license on that site. The line
 * belongs to per-item entries only.
 */
export function checkPerItem(rel, meta, body) {
  const has = /^- Per item:\s*\S/m.test(String(body));
  const perItem = String(meta.status) === "per-item";
  const errors = [];
  if (perItem && !has) errors.push(`${rel} status per-item needs a "- Per item: <how to read each item's license>" line in Notes (V40)`);
  if (perItem && String(meta.license) !== "varies") errors.push(`${rel} status per-item needs license: varies, got ${meta.license} (V40)`);
  if (!perItem && has) errors.push(`${rel} has a "- Per item:" line but status is ${meta.status}; it belongs to per-item entries (V40)`);
  return errors;
}

/**
 * Tags used by exactly one entry (#96). Not an error: a new tag starts as a
 * singleton. Printed by validate as a warning so the share stays visible
 * (the target is under a fifth of all tags); search already reads each
 * entry's text, so a one-off tag the text repeats adds nothing.
 */
export function singletonTagReport(metas, limit = 0.2) {
  const count = new Map();
  for (const m of metas) for (const t of Array.isArray(m.tags) ? m.tags.map(String) : []) count.set(t, (count.get(t) || 0) + 1);
  const singles = [...count].filter(([, n]) => n === 1).map(([t]) => t).sort();
  const share = count.size ? singles.length / count.size : 0;
  return { unique: count.size, singles, share, over: share > limit };
}

/* ----------------------------------------------------------------- V42 */
/**
 * `license_url` (#144) is where the quoted license text lives when that is
 * not the entry's own `url`: a terms page, a LICENSE file, a FAQ. It must be
 * a URL the Evidence actually quotes, so "where it says it" always points at
 * the page a dated quote came from.
 */
export function checkLicenseUrl(rel, meta, body) {
  if (empty(meta.license_url)) return [];
  const u = String(meta.license_url);
  if (!/^https?:\/\/\S+$/.test(u)) return [`${rel} license_url "${u}" must be an http(s) URL (V42)`];
  if (u === String(meta.url)) return [`${rel} license_url repeats url; leave it out, it defaults to url (V42)`];
  if (!String(evidenceSection(body) || "").includes(u)) return [`${rel} license_url "${u}" is not quoted in Evidence; link it on the Evidence line that quotes the license (V42)`];
  return [];
}

/* ----------------------------------------------------------------- V41 */
/**
 * Each category has a short list of subcategories in site/config.json
 * (categories.<id>.subcategories, #96). A value outside it is either a
 * tag (a long-tail description) or belongs to another category; leaving it
 * free let subcategories sprawl to 190 values.
 */
export function checkSubcategoryList(rel, meta, categoryConfig = {}) {
  const allowed = categoryConfig[String(meta.category)]?.subcategories;
  if (!Array.isArray(allowed)) return [];
  const errors = [];
  for (const s of Array.isArray(meta.subcategories) ? meta.subcategories.map(String) : []) {
    if (!allowed.includes(s)) errors.push(`${rel} subcategory "${s}" is not in the ${meta.category} list (site/config.json): use one of ${allowed.join(", ")}, or make it a tag (V41)`);
  }
  return errors;
}

/* ------------------------------------------------------------------ V7 */
/**
 * `publisher` names a rights holder, never a host, and entries sharing a root
 * domain must not disagree about who that is. An entry that leaves `publisher`
 * unset is fine: sibling organizations on one domain are real (the Blender
 * application and Blender Studio's asset bundles both live on blender.org).
 */
export function checkPublisherConsistency(entries) {
  const errors = [];
  const byDomain = new Map();
  for (const e of entries) {
    if (empty(e.meta.publisher)) continue;
    const publisher = String(e.meta.publisher);
    if (GENERIC_HOSTS.has(publisher.toLowerCase())) {
      errors.push(
        `${e.rel} publisher "${publisher}" is a generic host, not a rights holder`
      );
    }
    let domain;
    try {
      domain = new URL(String(e.meta.url)).hostname.replace(/^www\./, "");
    } catch {
      continue;
    }
    if (!byDomain.has(domain)) byDomain.set(domain, new Map());
    const seen = byDomain.get(domain);
    if (!seen.has(publisher)) seen.set(publisher, e.rel);
  }
  for (const [domain, seen] of byDomain) {
    // Hosts where every upload has its own rights holder.
    if (MULTI_PUBLISHER_DOMAINS.has(domain)) continue;
    if (seen.size < 2) continue;
    const listed = [...seen.entries()]
      .map(([p, rel]) => `"${p}" (${rel})`)
      .join(", ");
    errors.push(`domain ${domain} has conflicting publisher values: ${listed}`);
  }
  return errors;
}

/* ----------------------------------------------------------------- V24 */
/** Fields that must parse as YAML lists. `hardware_tags` is checked in V12. */
const LIST_FIELDS = ["subcategories", "formats", "delivery", "tags"];
/** Fields that must parse as booleans, plus the literal words each one also allows. */
const BOOLEAN_FIELDS = { commercial: ["varies", "unknown"], attribution_required: ["unknown"] };

/**
 * The list fields were checked for emptiness but never for being lists, and
 * the two boolean fields accepted the quoted strings "true"/"false". A
 * trailing comment or a pair of quotes then produced an entry that passed
 * validation with no tags, or with "commercial ?" on its card.
 */
export function checkFieldTypes(rel, meta) {
  const errors = [];
  for (const field of LIST_FIELDS) {
    const v = meta[field];
    if (empty(v) || Array.isArray(v)) continue;
    errors.push(`${rel} ${field} must be a list like [a, b] or one "- item" per line; got the text "${String(v)}"`);
  }
  for (const [field, words] of Object.entries(BOOLEAN_FIELDS)) {
    const v = meta[field];
    if (empty(v) || typeof v === "boolean" || words.includes(v)) continue;
    const s = String(v);
    if (s === "true" || s === "false") {
      errors.push(`${rel} ${field} "${s}" is quoted text, not a boolean; write ${field}: ${s} without quotes`);
    } else {
      errors.push(`${rel} ${field} "${s}" is not true|false|${words.join("|")}`);
    }
  }
  return errors;
}

/* ----------------------------------------------------------------- V1 */
/** Keys every entry must fill in. */
export const REQUIRED_KEYS = [
  "id", "name", "url", "category", "subcategories", "license", "commercial",
  "attribution_required", "formats", "tags", "added", "verified", "status",
];
export const STATUS_VALUES = new Set(Object.keys(STATUS_NOTES));

/**
 * The per-entry basics: required keys, id and category against the file's
 * place, status, credit line, the `verified` date, an active entry's dated
 * Evidence, and the category README listing. `readmeText` is the category
 * README's text, or null when it is missing. `today` is the latest allowed
 * date (latestAllowedDate()).
 */
export function checkEntryBasics(rel, meta, body, { stem, dirName, categories, readmeText, today }) {
  const errors = [];
  // `formats` must be present but may be empty (#97): a desktop tool's files
  // are not fixed, and its delivery kind lives in `delivery`.
  const missing = REQUIRED_KEYS.filter((k) => (k === "formats" ? meta[k] === undefined || meta[k] === null : empty(meta[k])));
  if (missing.length) errors.push(`${rel} missing/empty: ${missing.join(", ")}`);
  if (meta.id && String(meta.id) !== stem) {
    errors.push(`${rel} id "${meta.id}" does not match filename`);
  }
  if (meta.id && !ID_RE.test(String(meta.id))) {
    errors.push(`${rel} id "${meta.id}" must be short kebab-case (a-z, 0-9, hyphens); npm run new-entry checks this`);
  }
  if (meta.category && String(meta.category) !== dirName) {
    errors.push(`${rel} category "${meta.category}" does not match directory`);
  }
  if (meta.category && !categories.has(String(meta.category))) {
    errors.push(`${rel} category "${meta.category}" is not a catalog/ directory`);
  }
  const statusKey = meta.status === true ? "true" : meta.status === false ? "false" : String(meta.status);
  if (!empty(meta.status) && !STATUS_VALUES.has(statusKey)) {
    errors.push(`${rel} status "${statusKey}" is not one of ${[...STATUS_VALUES].join("|")}`);
  }
  if (meta.attribution_required === true && empty(meta.attribution_string)) {
    errors.push(`${rel} attribution_required true needs attribution_string`);
  }
  if (meta.verified) {
    const v = String(meta.verified);
    if (!isRealDate(v)) errors.push(`${rel} verified "${v}" is not a real YYYY-MM-DD date`);
    else if (v > today) errors.push(`${rel} verified ${v} is in the future`);
  }
  if (meta.status === "active") {
    const ev = evidenceSection(body);
    if (!ev) errors.push(`${rel} active entry missing ## Evidence`);
    else if (!evidenceDates(ev).length) errors.push(`${rel} active Evidence section has no YYYY-MM-DD date`);
  }
  if (readmeText === null || readmeText === undefined) errors.push(`${rel} category README.md missing`);
  else if (!readmeText.includes(`(${stem}.md)`)) errors.push(`${rel} not listed in category README.md`);
  return errors;
}

/** Every `featured` item in site/config.json names an entry id (a string or { id }). */
export function checkFeatured(featured, ids) {
  const errors = [];
  for (const item of featured || []) {
    const id = typeof item === "string" ? item : item?.id;
    if (!id || !ids.has(id)) errors.push(`featured id "${id}" does not resolve`);
  }
  return errors;
}

/* ----------------------------------------------------------------- V34 */
/**
 * The preview allowlist and the credit rule in lib/thumbs.mjs must agree
 * with the license vocabulary: every allowlisted license exists there, and a
 * license whose vocabulary class is `required` is one the preview caption
 * credits. Otherwise a new attribution license could ship thumbnails with no
 * creator credit.
 */
export function checkPreviewVocabulary(vocab, allow = PREVIEW_LICENSES, credits = isAttributionLicense) {
  const errors = [];
  for (const license of allow) {
    const term = vocab.licenses?.[license];
    if (!term) {
      errors.push(`site/lib/thumbs.mjs PREVIEW_LICENSES has "${license}", which is not in site/license-vocabulary.json`);
      continue;
    }
    const required = term.attribution === "required";
    if (required !== Boolean(credits(license))) {
      errors.push(
        `site/lib/thumbs.mjs: "${license}" has attribution "${term.attribution}" in the vocabulary but isAttributionLicense says ${credits(license)}; previews under it would ${required ? "lack the creator credit" : "carry a credit the license does not ask for"}`
      );
    }
  }
  return errors;
}

/* ----------------------------------------------------------------- V38 */
/**
 * `attribution_required: false` on a license that requires credit (CC-BY,
 * ODbL: `attribution: "required"` in the vocabulary) is only true when the
 * rights holder waived it, so Evidence must quote that waiver on a dated
 * line: one that talks about credit or attribution and says it is optional,
 * not required or waived.
 */
export function checkAttributionWaiver(rel, meta, body, vocab) {
  if (meta.attribution_required !== false) return [];
  if (vocab?.licenses?.[String(meta.license)]?.attribution !== "required") return [];
  const ev = evidenceSection(body) || "";
  const quoted = ev.split("\n").some(
    (line) =>
      evidenceDates(line).length &&
      /\b(?:credit|attribution|attribute)\b/i.test(line) &&
      /\b(?:optional|not required|no need|do not have to|don't have to|waive[sd]?|not necessary|not needed)\b/i.test(line)
  );
  return quoted
    ? []
    : [`${rel} says attribution_required false on ${meta.license}, which requires credit; quote the rights holder's waiver on a dated Evidence line`];
}

/* ----------------------------------------------------------------- V37 */
/**
 * AI-generated content stays labeled. An entry whose body says some of its
 * content "is" or "are" AI-generated carries the `ai-generated` tag, and
 * docs/ai-assets.md links every tagged entry, since Steam's Content Survey
 * asks a developer to disclose AI content they ship. "No generative AI" and
 * "not AI-generated" do not count.
 */
// Exclude short negated subjects such as "no library sounds are AI-generated".
const AI_CLAIM_RE = /\b(?<!\bno(?:\s+(?!(?:and|but|or|that)\b)[\w-]+){1,3}\s+)(?:is|are)\s+(?:partly\s+|partially\s+|mostly\s+)?AI[- ]generated\b/i;

export function checkAiTag(rel, meta, body) {
  const tags = Array.isArray(meta.tags) ? meta.tags.map(String) : [];
  if (tags.includes("ai-generated")) return [];
  for (const sentence of String(body).split(/(?<=[.!?])\s+|\n/)) {
    if (AI_CLAIM_RE.test(sentence)) {
      return [`${rel} says content is AI-generated ("${sentence.trim().slice(0, 80)}") but has no ai-generated tag`];
    }
  }
  return [];
}

/** docs/ai-assets.md links every entry tagged ai-generated (repo paths relative to docs/). */
export function checkAiGuide(guideText, taggedRels) {
  const errors = [];
  for (const rel of taggedRels) {
    if (!String(guideText).includes(`(../${rel})`)) errors.push(`docs/ai-assets.md does not link ${rel}, which is tagged ai-generated`);
  }
  return errors;
}

/* ----------------------------------------------------------------- V36 */
/**
 * `limits`: a short line for a restriction the license fields cannot carry,
 * such as content that only works in one engine without a license lock, or a
 * ban on redistributing source files. It is shown on the card, in the
 * entry's "At a glance" and in its search description, so it must be one
 * plain sentence that fits there. The Notes and Evidence carry the detail.
 */
export const LIMITS_MAX = 120;

export function checkLimits(rel, meta) {
  if (meta.limits === undefined || meta.limits === null || meta.limits === "") return [];
  const v = meta.limits;
  if (typeof v !== "string") return [`${rel} limits must be a quoted line of text`];
  const errors = [];
  if (v.trim().length < 10) errors.push(`${rel} limits "${v}" is too short to tell a reader anything`);
  if (v.length > LIMITS_MAX) errors.push(`${rel} limits is ${v.length} characters, over ${LIMITS_MAX}; keep the detail in Notes`);
  if (/[*`\[\]<>]/.test(v)) errors.push(`${rel} limits must be plain text (no markdown or HTML)`);
  if (/[.;:,]\s*$/.test(v)) errors.push(`${rel} limits ends with punctuation; the site adds its own`);
  return errors;
}

/* ----------------------------------------------------------------- V35 */
/**
 * A templated credit line marks what the reader fills in with braces only:
 * `"{title}" by Kevin MacLeod`. The site highlights `{…}` fields and the copy
 * buttons and CREDITS export flag them (lib/owes.mjs); any other style
 * (`[Font name]`, `<family>`, `MM/YYYY`, `(sound page URL)`) would be copied
 * into a game unmarked. A bare word like `Song Name` cannot be told from a
 * real title, so reviewers still read the line.
 */
const CREDIT_PLACEHOLDER_STYLES = [
  [/\[[^\]]+\]/, "square brackets"],
  [/<[A-Za-z][\w -]*>/, "angle brackets"],
  [/\b(?:MM|YYYY|YY|DD)\b/, "a date pattern"],
  [/\([^)]*\b(?:URL|url|link)\)/, "a parenthesized description"],
];

export function checkCreditPlaceholders(rel, meta) {
  const line = meta.attribution_string;
  if (typeof line !== "string" || !line) return [];
  const errors = [];
  const outside = line.replace(/\{[^{}\n]+\}/g, "");
  if (/[{}]/.test(outside)) errors.push(`${rel} attribution_string has an unmatched or nested brace; write each field as {name}`);
  for (const [re, style] of CREDIT_PLACEHOLDER_STYLES) {
    const m = outside.match(re);
    if (m) errors.push(`${rel} attribution_string marks "${m[0]}" with ${style}; write a field the reader fills in as {name} (CONTRIBUTING.md)`);
  }
  return errors;
}

/* ----------------------------------------------------------------- V33 */
/**
 * Every frontmatter key an entry may use. An unknown key was ignored without
 * a word, so a typo in an optional field that carries a license fact
 * (`engine-lock: unreal`, `attribution_strng:`) dropped that fact and still
 * passed. A new field is added here in the same change that documents it.
 */
export const KNOWN_KEYS = [
  "id", "name", "url", "license_url", "publisher", "category", "subcategories", "license", "license_spdx",
  "commercial", "attribution_required", "attribution_string", "formats", "delivery", "tags", "added",
  "verified", "status", "engine_lock", "ue_versions", "camera_perspective", "grid_dimensions",
  "maintenance", "hardware_tags", "preview", "limits",
];

function editDistance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length];
}

/** The known key a misspelled one most likely meant, or null. */
export function closestKnownKey(key, known = KNOWN_KEYS) {
  const norm = String(key).toLowerCase().replace(/[\s-]+/g, "_");
  if (known.includes(norm)) return norm;
  let best = null;
  let bestDist = Infinity;
  for (const k of known) {
    const d = editDistance(norm, k);
    if (d < bestDist) [best, bestDist] = [k, d];
  }
  return bestDist <= Math.max(2, Math.floor(norm.length / 4)) ? best : null;
}

export function checkKnownKeys(rel, meta, known = KNOWN_KEYS) {
  const errors = [];
  for (const key of Object.keys(meta)) {
    if (known.includes(key)) continue;
    const guess = closestKnownKey(key, known);
    errors.push(`${rel} unknown frontmatter key "${key}"${guess ? ` (did you mean "${guess}"?)` : ""}; the allowed keys are listed in CONTRIBUTING.md`);
  }
  return errors;
}

/* ----------------------------------------------------------------- V26 */
/**
 * `added` is the day the entry joined the catalog. The feed and the "new
 * this month" line key on it, so it must be a real date and never in the
 * future; unlike `verified` it never moves once written.
 */
export function checkAddedDate(rel, meta, today) {
  if (empty(meta.added)) return []; // required-field check reports the absence
  const v = String(meta.added);
  if (!isRealDate(v)) return [`${rel} added "${v}" is not a real YYYY-MM-DD date`];
  if (v > today) return [`${rel} added ${v} is in the future`];
  return [];
}

/* ----------------------------------------------------------------- V25 */
/**
 * The body's `# Heading` is what a reader sees on GitHub; `name` is what the
 * site, the feed and the CSV show. 24 entries had drifted apart, so the same
 * source was called two things depending on where you met it.
 */
export function checkTitleMatchesName(rel, meta, body) {
  if (empty(meta.name)) return [];
  const m = String(body).match(/^# (.*)$/m);
  if (!m) return [`${rel} body has no "# ${String(meta.name)}" heading`];
  const h1 = m[1].trim();
  const name = String(meta.name).trim();
  return h1 === name ? [] : [`${rel} heading "# ${h1}" differs from name "${name}"; make them the same`];
}

/* ----------------------------------------------------------------- V12 */
/** Documented values for the optional 2D/UI taxonomy. See catalog/TEMPLATE.md. */
export const CAMERA_PERSPECTIVES = new Set(Object.keys(PERSPECTIVES));
const GRID_RE = /^\d{1,3}x\d{1,3}$/;

/**
 * The optional taxonomy fields were documented in TEMPLATE.md and enforced
 * nowhere, so a typo or an invented value would have shipped silently and a
 * filter built on them would quietly drop entries.
 */
export function checkTaxonomyValues(rel, meta) {
  const errors = [];
  if (!empty(meta.camera_perspective)) {
    const v = String(meta.camera_perspective);
    if (!CAMERA_PERSPECTIVES.has(v)) {
      errors.push(
        `${rel} camera_perspective "${v}" is not one of ${[...CAMERA_PERSPECTIVES].join(" | ")}`
      );
    }
  }
  if (!empty(meta.grid_dimensions)) {
    const v = String(meta.grid_dimensions);
    if (!GRID_RE.test(v)) {
      errors.push(
        `${rel} grid_dimensions "${v}" is not WxH in pixels, for example 16x16`
      );
    }
  }
  if (!empty(meta.hardware_tags) && !Array.isArray(meta.hardware_tags)) {
    errors.push(`${rel} hardware_tags must be a list`);
  }
  return errors;
}

/* ----------------------------------------------------------------- V13 */
/**
 * `formats`, `subcategories` and `tags` are free-form, so the same value drifts into
 * several spellings (`png` beside `PNG`, `field-recording` beside
 * `field-recordings`) and search and grouping split on them. Two values that
 * differ only by case, punctuation or a trailing "s" are one value spelled
 * twice. Plural folding was checked against the whole catalog before it was
 * switched on: its only hits were five real singular/plural pairs.
 */
export function checkValueSpellings(records, fields = ["formats", "subcategories", "tags"]) {
  const errors = [];
  for (const field of fields) {
    const byKey = new Map();
    for (const { rel, meta } of records) {
      const values = Array.isArray(meta[field]) ? meta[field] : [];
      for (const raw of values) {
        const v = String(raw);
        const key = v.toLowerCase().replace(/[^a-z0-9]/g, "").replace(/s$/, "");
        if (!key) continue;
        if (!byKey.has(key)) byKey.set(key, new Map());
        const spellings = byKey.get(key);
        if (!spellings.has(v)) spellings.set(v, rel);
      }
    }
    // "-es" and "-ies" plurals: after the "s" fold, "base-meshes" keys as
    // "basemeshe" and "categories" as "categorie". Join such a key to its
    // singular ("basemesh", "category") only when that singular is in use,
    // so "shades" is never matched to a "shad".
    for (const key of [...byKey.keys()]) {
      let singular = null;
      if (key.endsWith("ie")) singular = `${key.slice(0, -2)}y`;
      else if (key.endsWith("e") && /(ch|sh|x|z|s)$/.test(key.slice(0, -1))) singular = key.slice(0, -1);
      if (!singular || !byKey.has(singular)) continue;
      for (const [v, rel] of byKey.get(key)) if (!byKey.get(singular).has(v)) byKey.get(singular).set(v, rel);
      byKey.delete(key);
    }
    for (const spellings of byKey.values()) {
      if (spellings.size < 2) continue;
      const listed = [...spellings.entries()].map(([v, rel]) => `"${v}" (${rel})`).join(", ");
      errors.push(`${field} spells one value several ways: ${listed}`);
    }
  }
  return errors;
}

/* ----------------------------------------------------------------- V19 */
/**
 * Synonyms V13 cannot see (`tiles` beside `tileset`, `ir` beside
 * `impulse-responses`) were merged by hand; site/value-aliases.json records
 * each retired spelling so it cannot come back. A tag that looks like an
 * internal review marker (`r04`) is rejected too: one leaked onto 15 entries.
 */
export function checkValueAliases(rel, meta, aliases) {
  const errors = [];
  const retired = aliases.retired || {};
  for (const field of ["formats", "subcategories", "tags"]) {
    const values = Array.isArray(meta[field]) ? meta[field].map(String) : [];
    for (const v of values) {
      const use = aliases[field]?.[v];
      if (use) errors.push(`${rel} ${field} "${v}" is a retired spelling; use "${use}" (site/value-aliases.json)`);
      const why = retired[field]?.[v];
      if (why) errors.push(`${rel} ${field} must not carry "${v}": ${why}`);
    }
  }
  for (const t of Array.isArray(meta.tags) ? meta.tags.map(String) : []) {
    if (/^r\d+$/.test(t)) errors.push(`${rel} tag "${t}" looks like an internal review marker, not a description`);
  }
  return errors;
}

/* ----------------------------------------------------------------- V21 */
/**
 * A tag that repeats the entry's own `publisher` drifted like the license
 * tags did (`kenney` was missing on 14 Kenney entries), and search already
 * matches the publisher field, so the tag adds nothing but a way to be wrong.
 * The license-restating tags are retired in site/value-aliases.json (V19).
 */

export function checkTagsRestatePublisher(rel, meta) {
  const errors = [];
  if (empty(meta.publisher)) return errors;
  const own = slugOf(meta.publisher);
  for (const t of Array.isArray(meta.tags) ? meta.tags.map(String) : []) {
    if (t === own) {
      errors.push(`${rel} tag "${t}" restates publisher "${meta.publisher}"; search and grouping use the publisher field`);
    }
  }
  return errors;
}

/* ----------------------------------------------------------------- V22 */
/**
 * Optional `maintenance`: `archived` (the source repository is archived) or
 * `inactive` (no commits for over three years). check-links.mjs reports a
 * GitHub source whose state disagrees with it.
 */
export const MAINTENANCE_VALUES = new Set(Object.keys(MAINTENANCE_NOTES));

/** Three years without a push reads as inactive. */
export const INACTIVE_DAYS = Math.round(3 * 365.25);

/**
 * The `maintenance` value a GitHub repository's API record implies, or null.
 * `repo` is { archived, pushed_at } from GET /repos/{owner}/{repo}.
 */
export function maintenanceFromRepo(repo, now = Date.now()) {
  if (repo.archived) return "archived";
  const pushed = Date.parse(repo.pushed_at);
  if (!Number.isNaN(pushed) && now - pushed > INACTIVE_DAYS * 86400000) return "inactive";
  return null;
}

export function checkMaintenance(rel, meta) {
  if (empty(meta.maintenance)) return [];
  const v = String(meta.maintenance);
  return MAINTENANCE_VALUES.has(v)
    ? []
    : [`${rel} maintenance "${v}" is not one of ${[...MAINTENANCE_VALUES].join(" | ")}`];
}

/* ----------------------------------------------------------------- V23 */
/**
 * Optional engine fields. `engine_lock: unreal` records a license that only
 * permits use in products built with that engine (Epic's "UE-Only Content").
 * `ue_versions` is the Unreal Engine range the source itself states:
 * `5.4`, `5.4-5.8` or `5.4+`.
 */
export const ENGINE_LOCK_VALUES = new Set(Object.keys(ENGINE_LOCK_NOTES));
const UNREAL_FORMATS = new Set(["unreal-project", "unreal-plugin"]);
const UE_VERSIONS_RE = /^(\d+)\.(\d+)(?:(\+)|-(\d+)\.(\d+))?$/;

export function checkEngineFields(rel, meta) {
  const errors = [];
  if (!empty(meta.engine_lock) && !ENGINE_LOCK_VALUES.has(String(meta.engine_lock))) {
    errors.push(`${rel} engine_lock "${meta.engine_lock}" is not one of ${[...ENGINE_LOCK_VALUES].join(" | ")}`);
  }
  if (!empty(meta.ue_versions)) {
    const v = String(meta.ue_versions);
    const m = UE_VERSIONS_RE.exec(v);
    if (!m) {
      errors.push(`${rel} ue_versions "${v}" is not X.Y, X.Y-X.Y or X.Y+`);
    } else if (m[4] !== undefined && Number(m[1]) * 1000 + Number(m[2]) > Number(m[4]) * 1000 + Number(m[5])) {
      errors.push(`${rel} ue_versions "${v}" runs backwards`);
    }
  }
  // The Unreal Engine EULA forbids combining the engine with GPL or LGPL code
  // (LGPL only when dynamically linked), so a copyleft plugin cannot ship in a
  // UE game. Standalone GPL tools (Blender, GIMP) are unaffected: their output
  // is not GPL.
  const formats = [...(Array.isArray(meta.formats) ? meta.formats : []), ...(Array.isArray(meta.delivery) ? meta.delivery : [])].map(String);
  if (formats.some((f) => UNREAL_FORMATS.has(f)) && /GPL/.test(String(meta.license ?? ""))) {
    errors.push(`${rel} is Unreal content under ${meta.license}; the Unreal Engine EULA forbids combining the engine with GPL/LGPL code`);
  }
  return errors;
}

/* ----------------------------------------------------------------- V20 */
/**
 * `formats` is a closed list (site/format-vocabulary.json). V13 and V19 only
 * catch spellings of a value already in use; a new synonym (`JPEG` beside
 * `JPG`, `glTF KHR_draco` beside `glTF`) got in before either could see it,
 * and the Format filter matches on exact values.
 */
export function checkFormatVocabulary(rel, meta, formatVocab) {
  const errors = [];
  const allowed = new Set(formatVocab.formats);
  const delivery = formatVocab.delivery || {};
  const moved = formatVocab.movedToDelivery || {};
  for (const v of Array.isArray(meta.formats) ? meta.formats.map(String) : []) {
    if (moved[v]) {
      errors.push(`${rel} formats "${v}" is how the entry is delivered, not a file format: write delivery: [${moved[v]}] (#97)`);
    } else if (!allowed.has(v)) {
      errors.push(
        `${rel} formats "${v}" is not in site/format-vocabulary.json (use a listed spelling, or add the new format there first)`
      );
    }
  }
  // `delivery` (#97): how the thing reaches you, a closed list beside formats.
  if (!empty(meta.delivery) && !Array.isArray(meta.delivery)) errors.push(`${rel} delivery must be a list like [desktop-app]`);
  for (const v of Array.isArray(meta.delivery) ? meta.delivery.map(String) : []) {
    if (!Object.hasOwn(delivery, v)) {
      errors.push(`${rel} delivery "${v}" is not one of ${Object.keys(delivery).join(", ")} (site/format-vocabulary.json)`);
    }
  }
  return errors;
}

/* ----------------------------------------------------------------- V14 */
/**
 * `active` tells a reader the license, the commercial stance and the credit
 * requirement are all settled. An `unknown` in any of them means an open
 * question, which is what `needs-review` is for. Evidence presence for active
 * entries is checked in validate.mjs.
 */
export function checkActiveIsSettled(rel, meta) {
  const errors = [];
  if (String(meta.status) !== "active") return errors;
  for (const field of ["license", "commercial", "attribution_required"]) {
    if (String(meta[field]) === "unknown") {
      errors.push(`${rel} is active but ${field} is unknown; use needs-review until it is settled`);
    }
  }
  return errors;
}

/* ----------------------------------------------------------------- V15 */
/**
 * Starter stacks (stacks/<id>.md). The shape rules live in lib/stacks.mjs so
 * the build and this check cannot drift; here each pick must also be a
 * catalog entry that is still listed, and the stack id must be unique.
 */
export function checkStacks(stackFiles, entriesByPath, terms, today) {
  const errors = [];
  const ids = new Map();
  for (const { rel, text } of stackFiles) {
    let stack;
    try {
      stack = parseStack(text, { file: rel, terms });
    } catch (err) {
      if (err instanceof StackError) {
        errors.push(err.message);
        continue;
      }
      throw err;
    }
    const { id, walked } = stack.meta;
    if (id !== path.posix.basename(rel, ".md")) errors.push(`${rel}: id "${id}" does not match the filename`);
    if (ids.has(id)) errors.push(`duplicate stack id "${id}": ${ids.get(id)} and ${rel}`);
    else ids.set(id, rel);
    if (today && walked > today) errors.push(`${rel}: walked ${walked} is in the future`);
    for (const section of stack.sections) {
      for (const pick of section.picks) {
        const entry = entriesByPath.get(pickPath(rel, pick.href));
        if (!entry) errors.push(`${rel}:${pick.line}: pick "${pick.href}" is not a catalog entry`);
        else if (String(entry.status) === "deprecated") {
          errors.push(`${rel}:${pick.line}: pick "${entry.id}" is deprecated; repick or move the need to Gaps`);
        }
      }
    }
  }
  return errors;
}

/* ----------------------------------------------------------------- V11 */
/**
 * A category README row must not contradict its entry's frontmatter. The
 * table is hand-maintained beside frontmatter that changes, so it drifts
 * silently: before this check, tiled's row said GPL-3.0 while its frontmatter
 * said GPL-2.0, and nothing noticed.
 *
 * Annotated cells are deliberate and must survive: `varies (SA)`, `CC0*` and
 * `varies (CC0/MIT/GPL)` all carry footnote warnings the plain value cannot.
 * So a cell passes when it starts with the frontmatter value; only an
 * outright different license is an error.
 */
export function checkCategoryReadmeRows(categoryName, readmeText, entries) {
  const errors = [];
  const lines = readmeText.split(/\r?\n/);

  // This function checks the catalog listing table. Comparison tables that
  // link entries are checked by checkComparisonLicenses below when they have
  // a License column. The listing is found by its header rather than by row shape,
  // because a comparison table can legitimately lead with the entry link too.
  //
  // A README can hold several listing tables (tools has one per section), so
  // collect the rows of every table that starts with an "| ID |" header. Reading
  // only the first one silently skipped every later section, which is how a
  // license change in the Godot table went unnoticed.
  // Each row keeps its table's header, so the Commercial and Status cells are
  // found by column name: tools has no Commercial column (#342).
  const table = [];
  let tables = 0;
  const cellsOf = (line) => line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
  for (let i = 0; i < lines.length; i += 1) {
    if (!/^\|\s*ID\s*\|/i.test(lines[i].trim())) continue;
    tables += 1;
    const header = cellsOf(lines[i]).map((c) => c.toLowerCase());
    for (let k = i + 1; k < lines.length && lines[k].trim().startsWith("|"); k += 1) {
      table.push({ line: lines[k], header });
    }
  }
  if (!tables) {
    if (entries.length) {
      errors.push(
        `catalog/${categoryName}/README.md has no catalog table (expected a header row starting "| ID |")`
      );
    }
    return errors;
  }

  for (const entry of entries) {
    const stem = entry.rel.split("/").pop().replace(/\.md$/, "");
    const found = table.find((r) => r.line.includes(`(${stem}.md)`));
    if (!found) continue; // validate.mjs already reports an entry missing from the README
    const row = found.line;
    const cells = row
      .split("|")
      .map((c) => c.trim())
      .filter(Boolean);
    const license = String(entry.meta.license);
    // Strip a trailing footnote marker or parenthetical qualifier before
    // comparing, so "CC0*", "CC-BY?" and "varies (SA)" keep working.
    const bare = (cell) =>
      cell
        .replace(/\s*\([^)]*\)\s*$/, "")
        .replace(/[*?†‡]+$/, "")
        .trim();
    const ok = cells.some((c) => bare(c) === license);
    if (!ok) {
      errors.push(
        `catalog/${categoryName}/README.md row for "${stem}" does not carry its license "${license}": ${cells.join(" | ")}`
      );
    }
    // The Commercial and Status columns drift the same way (#342).
    const byName = (name) => {
      const at = found.header.indexOf(name);
      return at === -1 ? undefined : bare(cellsOf(row)[at] ?? "");
    };
    const commercialCell = byName("commercial");
    if (commercialCell !== undefined && entry.meta.commercial !== undefined) {
      const commercial = String(entry.meta.commercial);
      const allowed = { true: ["yes"], false: ["no"], varies: ["varies", "filter"], unknown: ["unknown"] }[commercial] || [commercial];
      if (!allowed.includes(commercialCell)) {
        errors.push(`catalog/${categoryName}/README.md row for "${stem}" says Commercial "${commercialCell}" but the entry has commercial: ${commercial} (write ${allowed.join(" or ")})`);
      }
    }
    const statusCell = byName("status");
    if (statusCell !== undefined && entry.meta.status !== undefined && statusCell !== String(entry.meta.status)) {
      errors.push(`catalog/${categoryName}/README.md row for "${stem}" says Status "${statusCell}" but the entry has status: ${entry.meta.status}`);
    }
  }
  return errors;
}

/**
 * V11, comparison tables: a non-listing table with a "License" (or
 * "License") column states a license for the entries linked to its left,
 * such as "Choosing a PBR texture source" in 3d. The cell, bold removed, must
 * start with each linked entry's `license`, followed by its end, a space,
 * comma, "(" or "*". Notes after it ("MIT, keep the notice", "CC0 exports")
 * are fine. `entriesByRel` maps "catalog/<cat>/<id>.md" to frontmatter, so a
 * link into another category resolves too.
 */
export function checkComparisonLicenses(categoryName, readmeText, entriesByRel) {
  const errors = [];
  const lines = readmeText.split(/\r?\n/);
  const rowCells = (line) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
  for (let i = 0; i < lines.length; i += 1) {
    const head = lines[i].trim();
    if (!head.startsWith("|") || /^\|\s*ID\s*\|/i.test(head)) continue;
    if (i > 0 && lines[i - 1].trim().startsWith("|")) continue; // not a header row
    const col = rowCells(head).findIndex((h) => /^licen[cs]e$/i.test(h));
    if (col < 0) continue;
    for (let k = i + 2; k < lines.length && lines[k].trim().startsWith("|"); k += 1) {
      const cells = rowCells(lines[k]);
      const cell = (cells[col] || "").replace(/\*\*/g, "").trim();
      const left = cells.slice(0, col).join(" ");
      for (const m of left.matchAll(/\]\(([^)\s]+\.md)\)/g)) {
        const rel = path.posix.normalize(`catalog/${categoryName}/${m[1]}`);
        const meta = entriesByRel.get(rel);
        if (!meta) continue; // a broken link is reported by the link check
        const license = String(meta.license);
        const next = cell.charAt(license.length);
        if (!cell.startsWith(license) || (next && !/[\s,(*]/.test(next))) {
          errors.push(`catalog/${categoryName}/README.md:${k + 1} comparison row says "${cell}" but ${rel} has license "${license}"`);
        }
      }
    }
  }
  return errors;
}

/* ----------------------------------------------------------------- V16 */
/**
 * `url` becomes the "Go to source" link on every page, so it must be a web
 * address. A `javascript:` or `data:` value would render as a live link, and
 * escaping HTML does nothing about a scheme.
 */
export function checkEntryUrl(rel, meta) {
  const errors = [];
  if (empty(meta.url)) return errors; // missing fields are reported elsewhere
  let url;
  try {
    url = new URL(String(meta.url));
  } catch {
    errors.push(`${rel} url "${meta.url}" is not an absolute URL`);
    return errors;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    errors.push(`${rel} url must be https:// (or http:// where the source has no https), not ${url.protocol}`);
  } else if (!url.hostname) {
    errors.push(`${rel} url "${meta.url}" has no host`);
  } else if (isPrivateHost(url.hostname)) {
    // The weekly link check fetches every url from CI.
    errors.push(`${rel} url must be a public site, not ${url.hostname}`);
  }
  return errors;
}

/* ----------------------------------------------------------------- V17 */
/**
 * The catalog folders, `site/config.json` categories and the new-source
 * issue form must list the same categories. A folder missing from the
 * config still gets entry pages but vanishes from the homepage, the pager
 * and llms.txt, and nothing said so.
 */
export function checkCategorySets({ dirs, configured, formOptions }) {
  const errors = [];
  const diff = (a, b) => [...a].filter((x) => !b.has(x)).sort();
  const d = new Set(dirs);
  const c = new Set(configured);
  for (const cat of diff(d, c)) errors.push(`catalog/${cat}/ is not in site/config.json categories, so the homepage would not list it`);
  for (const cat of diff(c, d)) errors.push(`site/config.json category "${cat}" has no catalog/${cat}/ folder`);
  if (formOptions) {
    const f = new Set(formOptions);
    for (const cat of diff(d, f)) errors.push(`.github/ISSUE_TEMPLATE/new-source.yml category options leave out "${cat}"`);
    for (const cat of diff(f, d)) errors.push(`.github/ISSUE_TEMPLATE/new-source.yml offers category "${cat}", which is not a catalog folder`);
  }
  return errors;
}

/* ----------------------------------------------------------------- V18 */
/**
 * The fragment ids GitHub gives a Markdown file's headings, plus any explicit
 * `id`/`name` attributes. The README's "Start here" table links category
 * README headings, and renaming a heading silently broke such a link.
 */
export function markdownAnchors(text) {
  const anchors = new Set();
  const seen = new Map();
  let fenced = false;
  for (const line of String(text).split(/\r?\n/)) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    if (fenced) continue;
    // The README centers its headings with <h2 align="center">; GitHub gives those anchors too.
    const h = line.match(/^#{1,6}\s+(.*?)\s*#*\s*$/) || line.match(/^<h[1-6]\b[^>]*>(.*?)<\/h[1-6]>\s*$/i);
    if (!h) continue;
    // The guide renderer's slug, so an anchor the validator accepts also exists on the site.
    const base = headingSlug(h[1]);
    const n = seen.get(base) || 0;
    seen.set(base, n + 1);
    anchors.add(n ? `${base}-${n}` : base);
  }
  for (const m of String(text).matchAll(/\s(?:id|name)="([^"]+)"/g)) anchors.add(m[1]);
  return anchors;
}

/* ------------------------------------------------------------------ V6 */
/**
 * The category count tables in README.md and catalog/README.md, and the
 * README source-count badge and link text, all restate numbers the catalog
 * already knows. They are correct today and drift on the next addition.
 */
const COUNTS_HINT = " (counts include listed entries only, so adding, removing or deprecating one changes them: run npm run counts)";
export function checkCountTables(measured, docs) {
  const errors = [];
  const total = Object.values(measured).reduce((a, b) => a + b, 0);

  for (const { name, text, pathFragment } of docs) {
    for (const [cat, count] of Object.entries(measured)) {
      const re = new RegExp(
        // The fragment is literal text, not a pattern (#85).
        `\\|[^|\\n]*\\|\\s*(\\d+)\\s*\\|[^\\n]*${pathFragment.replace("CAT", cat).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`
      );
      const m = text.match(re);
      if (!m) {
        errors.push(`${name} has no category count row for "${cat}"`);
        continue;
      }
      if (Number(m[1]) !== count) {
        errors.push(
          `${name} lists ${m[1]} entries for "${cat}" but the catalog has ${count}${COUNTS_HINT}`
        );
      }
    }
  }

  const readme = docs.find((d) => d.name === "README.md");
  if (readme) {
    const badge = readme.text.match(/badge\/sources-(\d+)-/);
    if (!badge) errors.push("README.md has no sources-<count> badge");
    else if (Number(badge[1]) !== total) {
      errors.push(
        `README.md sources badge says ${badge[1]} but the catalog has ${total}${COUNTS_HINT}`
      );
    }
    const browse = readme.text.match(/Browse (\d+) sources/);
    if (!browse) errors.push('README.md has no "Browse <count> sources" link');
    else if (Number(browse[1]) !== total) {
      errors.push(
        `README.md "Browse ${browse[1]} sources" but the catalog has ${total}${COUNTS_HINT}`
      );
    }
    // Optional wording; checked wherever it appears.
    for (const m of readme.text.matchAll(/searches all (\d+) entries/g)) {
      if (Number(m[1]) !== total) {
        errors.push(`README.md "searches all ${m[1]} entries" but the catalog has ${total}${COUNTS_HINT}`);
      }
    }
  }
  return errors;
}

/**
 * `preview` is optional: "none" opts an entry out of a thumbnail, an https
 * URL names the image to use instead of the page's og:image.
 */
export function checkPreviewField(rel, meta) {
  if (meta.preview === undefined || meta.preview === null || meta.preview === "") return [];
  const v = String(meta.preview);
  if (v === "none") return [];
  if (/^https:\/\/\S+$/.test(v)) {
    // safeImageUrl is null for an unparseable or private URL; it must also
    // leave the value unchanged, so what is stored is what gets fetched.
    let href = null;
    try {
      href = new URL(v).href;
    } catch {}
    if (href !== null && safeImageUrl(v) === href) return [];
    return [`${rel} preview must be an https:// image URL on a public host`];
  }
  return [`${rel} preview must be "none" or an https:// image URL`];
}

/**
 * The committed thumbnails, their manifest and the license gate must agree:
 * a file needs a record, a record needs a file and a catalog entry, and the
 * entry must still be allowed to show a preview. A license that changed to
 * custom after the image was fetched fails here until the script removes it;
 * `rec` is otherwise not compared with the entry.
 */
export function checkThumbManifest(manifest, entriesById, files) {
  const errors = [];
  const thumbs = (manifest && manifest.thumbs) || {};
  const fileIds = new Set();
  for (const name of files) {
    const id = name.endsWith(".webp") ? name.slice(0, -".webp".length) : "";
    if (!ID_RE.test(id)) {
      errors.push(`site/public/thumbs/${name} is not a <id>.webp thumbnail`);
      continue;
    }
    fileIds.add(id);
    if (!thumbs[id]) errors.push(`site/public/thumbs/${name} has no record in site/thumbs.json`);
  }
  for (const [id, rec] of Object.entries(thumbs)) {
    if (!fileIds.has(id)) errors.push(`site/thumbs.json has "${id}" but site/public/thumbs/${id}.webp is missing`);
    const entry = entriesById.get(id);
    if (!entry) {
      errors.push(`site/thumbs.json has "${id}" but no catalog entry has that id`);
      continue;
    }
    // The gate is what matters. A license that moved between two allowed
    // values (CC-BY to CC-BY-4.0) is not an error: the credit line reads the
    // entry's live license, and the next script run refreshes the record.
    const gate = previewEligibility(entry);
    if (!gate.ok) errors.push(`thumbnail for "${id}" must be removed: ${gate.reason} (run node site/thumbs.mjs)`);
    else {
      // The same test the thumbs script uses to refetch (#342): a moved url,
      // or a preview pin added, removed or changed.
      const url = rec.source && entry.url ? String(entry.url) : undefined;
      const why = recordMismatch(rec, { url, preview: entry.preview || "" });
      if (why) errors.push(`thumbnail for "${id}" ${why} (run node site/thumbs.mjs --only ${id})`);
    }
  }
  return errors;
}

/**
 * V30: text files are LF-only. `.gitattributes` normalizes what git stores,
 * but a file saved with CRLF on a machine without the attribute would reach
 * CI through a fork, so the policy is checked rather than assumed.
 */
export function checkLineEndings(rel, text) {
  const at = text.indexOf("\r");
  if (at === -1) return [];
  const line = text.slice(0, at).split("\n").length;
  return [`${rel}:${line} has a CR line ending (save the file with LF; .editorconfig and .gitattributes set this)`];
}

/** Extensions of packed or binary assets: the catalog links to them, it never hosts them. */
export const BINARY_EXT = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".wav", ".mp3", ".ogg", ".flac", ".glb", ".gltf", ".fbx",
  ".blend", ".zip", ".7z", ".rar", ".psd", ".ase", ".aseprite", ".ttf", ".otf", ".woff", ".woff2",
  ".mp4", ".webm", ".hdr", ".exr", ".tif", ".tiff", ".bin", ".pak",
]);
/** First-party stills and self-hosted fonts: the only binaries the repo may hold. */
export const ALLOWED_BINARY_PREFIXES = ["docs/images/readme/", "site/public/thumbs/", "site/public/fonts/"];

/**
 * Repository files, as `[{ rel, symlink }]` with repo-relative POSIX paths:
 * no third-party binary assets anywhere (at any depth), and no symlinks. A
 * merged symlink would make the build copy, and Pages publish, whatever it
 * points at on the machine that runs the build.
 */
export function checkRepoFiles(files) {
  const errors = [];
  for (const { rel, symlink } of files) {
    if (symlink) {
      errors.push(`symlink in the repository: ${rel} (commit the file itself, or remove it)`);
      continue;
    }
    const dot = rel.lastIndexOf(".");
    const ext = dot > rel.lastIndexOf("/") ? rel.slice(dot).toLowerCase() : "";
    if (!BINARY_EXT.has(ext)) continue;
    if (ALLOWED_BINARY_PREFIXES.some((p) => rel.startsWith(p))) continue;
    errors.push(`binary asset file: ${rel}`);
  }
  return errors;
}

/**
 * Every picture in docs/images/readme/ is shown by some Markdown file (#389).
 * The folder may hold binaries, so one nothing displays would otherwise pass
 * unnoticed. `texts` are the repository's Markdown files.
 */
export function checkReadmeImages(files, texts) {
  const errors = [];
  for (const { rel, symlink } of files) {
    if (symlink || !rel.startsWith("docs/images/readme/")) continue;
    const name = rel.slice("docs/".length);
    if (!texts.some((t) => new RegExp(`${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w.-])`).test(t))) {
      errors.push(`${rel} is shown by no Markdown file (use it, or delete it)`);
    }
  }
  return errors;
}

const EMOJI_RE = /\p{Extended_Pictographic}/u;
// C0 controls other than tab, LF and CR: invalid in XML, and NUL is the
// markdown renderer's slot marker.
const CONTROL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

/** True when text holds an emoji; the ©, ® and ™ signs are not counted. */
export function hasEmoji(text) {
  return EMOJI_RE.test(String(text).replace(/[©®™]/g, ""));
}

/**
 * The text-level rules for one entry file: no emoji, LF line endings (V30),
 * no control characters, and a frontmatter block. `parsed` is
 * parseFrontmatter's result for `text`.
 */
export function checkEntryText(rel, text, parsed) {
  const errors = [];
  if (hasEmoji(text)) errors.push(`${rel} contains emoji`);
  errors.push(...checkLineEndings(rel, text));
  const ctl = text.split("\n").findIndex((line) => CONTROL_RE.test(line));
  if (ctl !== -1) errors.push(`${rel}:${ctl + 1} contains a control character (delete it; only tab and newlines are allowed)`);
  if (!parsed) errors.push(`${rel} missing frontmatter`);
  return errors;
}

/** The entry count must match site/config.json's expectedEntryCount. */
export function checkEntryCount(count, expected) {
  if (!Number.isInteger(expected) || expected < 1) return ["site/config.json expectedEntryCount must be a positive integer"];
  return count === expected
    ? []
    : [`entry count ${count} !== ${expected} (update expectedEntryCount in site/config.json when adding or removing entries)`];
}

/**
 * The targets of raw HTML tags in a Markdown file, code left out: href, src
 * and each image in a srcset. The README's hero and pictures are HTML.
 */
export function htmlLinks(text) {
  const prose = String(text).replace(/^\s*(```|~~~)[\s\S]*?^\s*\1.*$/gm, "").replace(/`[^`\n]*`/g, "");
  const out = [];
  for (const [tag] of prose.matchAll(/<[a-z][^>]*>/gi)) {
    for (const [, name, value] of tag.matchAll(/\s(href|src|srcset)="([^"]*)"/gi)) {
      const urls = name.toLowerCase() === "srcset" ? value.split(/,\s+/).map((s) => s.trim().split(/\s+/)[0]) : [value];
      for (const url of urls) out.push({ href: url.replace(/&amp;/g, "&") });
    }
  }
  return out;
}

/**
 * Relative links in one Markdown file, in Markdown or raw HTML: each must reach a file (in the same
 * case as on disk; CI is case-sensitive), and a #fragment into a Markdown
 * file must name one of its headings. The filesystem is injected:
 * `target(abs)` gives `{ exists, real, isFile }`, `anchorsOf(abs)` the
 * heading ids, `relOf(abs)` the repo path to report.
 */
export function checkMarkdownLinks(file, text, { root, realRoot, target, anchorsOf, relOf, external, anyScheme }) {
  const errors = [];
  const rel = relOf(file);
  const dir = path.dirname(file);
  // The renderer's own reading of links (#254): balanced parens, titles and
  // <href> are read the same way in both places.
  for (const { href } of [...markdownLinks(text), ...htmlLinks(text)]) {
    if (!href) continue;
    if (external.test(href)) continue;
    const scheme = href.match(anyScheme);
    if (scheme) {
      errors.push(`${rel} link "${href}" uses the unsupported scheme "${scheme[1].toLowerCase()}:" (only https, http and mailto links are allowed)`);
      continue;
    }
    const hash = href.indexOf("#");
    let filePart = hash === -1 ? href : href.slice(0, hash);
    try {
      filePart = decodeURI(filePart); // as the build's resolver reads it: %20 is a space
    } catch {
      // A malformed escape stays as written and fails the lookup below.
    }
    const fragment = hash === -1 ? "" : href.slice(hash + 1);
    const resolved = filePart ? path.resolve(dir, filePart) : file;
    const onDisk = target(resolved);
    if (!onDisk.exists) {
      errors.push(`${rel} broken link: ${href}`);
      continue;
    }
    const mismatch = caseMismatch(path.relative(root, resolved), path.relative(realRoot, onDisk.real));
    if (mismatch) {
      errors.push(`${rel} broken link: ${href} (case differs on disk: ${mismatch}; CI is case-sensitive)`);
      continue;
    }
    if (fragment && resolved.endsWith(".md") && onDisk.isFile) {
      let id = fragment;
      try {
        id = decodeURIComponent(fragment);
      } catch {
        // A malformed escape stays as written and fails the lookup below.
      }
      if (!anchorsOf(resolved).has(id.toLowerCase())) {
        errors.push(`${rel} broken anchor: ${href} (no such heading in ${relOf(resolved)})`);
      }
    }
  }
  return errors;
}

/** The options of the `id: category` dropdown in the new-source issue form. */
export function categoryFormOptions(yml) {
  const lines = String(yml).split(/\r?\n/);
  const at = lines.findIndex((l) => /^\s*id:\s*category\s*$/.test(l));
  if (at === -1) return [];
  const start = lines.findIndex((l, i) => i > at && /^\s*options:\s*$/.test(l));
  if (start === -1) return [];
  const out = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    const m = lines[i].match(/^\s*-\s+(\S+)\s*$/);
    if (!m) break;
    out.push(m[1].replace(/^(["'])(.*)\1$/, "$2"));
  }
  return out;
}

/**
 * V31: an active entry recorded as `commercial: false` must quote the
 * restriction. CONTRIBUTING accepts non-commercial free tiers only when they
 * are clearly marked, and the mark has to come from the source, not memory.
 */
export function checkNonCommercialEvidence(rel, meta, body) {
  if (String(meta.status) !== "active" || meta.commercial !== false) return [];
  const ev = evidenceSection(body) || "";
  if (/commercial/i.test(ev)) return [];
  return [`${rel} is active with commercial: false but no Evidence line mentions the commercial restriction; quote the source or use needs-review`];
}

/**
 * V32: docs/licenses.md explains every license value the vocabulary allows,
 * so a value added to site/license-vocabulary.json cannot ship without a
 * row or paragraph telling readers what it means.
 */
export function checkLicenseGuide(vocab, guideText) {
  const text = String(guideText);
  const keys = Object.keys((vocab && vocab.licenses) || {});
  const missing = keys.filter((k) => {
    const esc = k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return !new RegExp(`(?<![\\w-])${esc}(?![\\w-])`).test(text);
  });
  return missing.map((k) => `docs/licenses.md does not mention the license value "${k}" (add a row or a sentence for it)`);
}

/* ------------------------------------------------------- entry registry */
/**
 * Every per-entry check, in the order validate runs them (#255). Each takes
 * `(rel, meta, body, ctx)`, where ctx = { vocab, spdxAllowed, aliases,
 * formatVocab, today, stem, dirName, categories, readmeText }. validate
 * loops over this list, and lib/checks tests fail when an exported
 * `check*(rel, meta, ...)` function is in neither this list nor
 * NOT_ENTRY_CHECKS, so a written check cannot go unwired.
 */
export const ENTRY_CHECKS = [
  { name: "checkEntryBasics", run: (rel, meta, body, c) => checkEntryBasics(rel, meta, body, { stem: c.stem, dirName: c.dirName, categories: c.categories, readmeText: c.readmeText, today: c.today }) },
  { name: "checkKnownKeys", run: (rel, meta) => checkKnownKeys(rel, meta) },
  { name: "checkCreditPlaceholders", run: (rel, meta) => checkCreditPlaceholders(rel, meta) },
  { name: "checkLimits", run: (rel, meta) => checkLimits(rel, meta) },
  { name: "checkAiTag", run: (rel, meta, body) => checkAiTag(rel, meta, body) },
  { name: "checkAttributionWaiver", run: (rel, meta, body, c) => checkAttributionWaiver(rel, meta, body, c.vocab) },
  // V24 types commercial and attribution_required (a quoted "true" is text).
  { name: "checkFieldTypes", run: (rel, meta) => checkFieldTypes(rel, meta) },
  { name: "checkEntryUrl", run: (rel, meta) => checkEntryUrl(rel, meta) },
  { name: "checkLicenseVocabulary", run: (rel, meta, body, c) => checkLicenseVocabulary(rel, meta, c.vocab) },
  { name: "checkSpdxConsistency", run: (rel, meta, body, c) => checkSpdxConsistency(rel, meta, c.vocab, c.spdxAllowed) },
  { name: "checkAttributionConsistency", run: (rel, meta, body, c) => checkAttributionConsistency(rel, meta, body, c.vocab) },
  { name: "checkEvidenceDates", run: (rel, meta, body, c) => checkEvidenceDates(rel, meta, body, c.today) },
  { name: "checkDeprecationReason", run: (rel, meta, body, c) => checkDeprecationReason(rel, meta, body, c.vocab) },
  { name: "checkReviewQuestion", run: (rel, meta, body) => checkReviewQuestion(rel, meta, body) },
  { name: "checkPerItem", run: (rel, meta, body) => checkPerItem(rel, meta, body) },
  { name: "checkLicenseUrl", run: (rel, meta, body) => checkLicenseUrl(rel, meta, body) },
  { name: "checkSubcategoryList", run: (rel, meta, body, c) => checkSubcategoryList(rel, meta, c.categoryConfig) },
  { name: "checkTaxonomyValues", run: (rel, meta) => checkTaxonomyValues(rel, meta) },
  { name: "checkValueAliases", run: (rel, meta, body, c) => checkValueAliases(rel, meta, c.aliases) },
  { name: "checkFormatVocabulary", run: (rel, meta, body, c) => checkFormatVocabulary(rel, meta, c.formatVocab) },
  { name: "checkTagsRestatePublisher", run: (rel, meta) => checkTagsRestatePublisher(rel, meta) },
  { name: "checkMaintenance", run: (rel, meta) => checkMaintenance(rel, meta) },
  { name: "checkEngineFields", run: (rel, meta) => checkEngineFields(rel, meta) },
  { name: "checkActiveIsSettled", run: (rel, meta) => checkActiveIsSettled(rel, meta) },
  { name: "checkNonCommercialEvidence", run: (rel, meta, body) => checkNonCommercialEvidence(rel, meta, body) },
  { name: "checkPreviewField", run: (rel, meta) => checkPreviewField(rel, meta) },
  { name: "checkTitleMatchesName", run: (rel, meta, body) => checkTitleMatchesName(rel, meta, body) },
  { name: "checkAddedDate", run: (rel, meta, body, c) => checkAddedDate(rel, meta, c.today) },
];

/** Exported check*(rel, meta, ...) functions that are not per-entry checks, with where they run. */
export const NOT_ENTRY_CHECKS = {
};
