/** One entry's page. Pure: everything it needs is passed in. */
import {
  baseHeadHtml,
  commercialLabel,
  entryPageUrl,
  esc,
  ENGINE_LOCK_NOTES,
  MAINTENANCE_NOTES,
  PERSPECTIVE_LABELS,
  seoDescription,
  seoTitle,
  STATUS_NOTES,
  verifiedAge,
  PAGE_MODULES,
  breadcrumbLd,
  siteHeaderHtml,
  siteFooterHtml,
} from "./shared.mjs";
import { thumbHtml } from "./cards.mjs";
import { previewCredit } from "./thumbs.mjs";
import { creditLineHtml, fillInNote } from "./owes.mjs";
import { ENGINES, nativeEngines } from "./search.mjs";
import { badgeSnippets } from "./badge.mjs";
import { entryCardRef } from "./og-card.mjs";

export function jsonLd(entry, site, { categoryLabel } = {}) {
  const work = { "@type": "CreativeWork", name: entry.name, url: entry.url };
  if (entry.summary) work.description = entry.summary;
  if (entry.publisher) work.publisher = { "@type": "Organization", name: entry.publisher };
  if (entry.license_spdx) work.license = `https://spdx.org/licenses/${entry.license_spdx}.html`;
  const base = String(site.siteUrl).replace(/\/+$/, "");
  if (entry.thumb && entry.thumb.path) {
    work.image = { "@type": "ImageObject", url: `${base}/${entry.thumb.path}`, width: entry.thumb.width, height: entry.thumb.height };
  }
  const page = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: `${entry.name} (${entry.license})`,
    url: entryPageUrl(site, entry.id),
    isPartOf: { "@type": "WebSite", name: site.title, url: site.siteUrl },
    mainEntity: work,
  };
  if (entry.summary) page.description = entry.summary;
  if (entry.verified) page.dateModified = entry.verified;
  page.breadcrumb = breadcrumbLd([
    { name: site.title, url: site.siteUrl },
    { name: categoryLabel || entry.category, url: `${base}/category/${entry.category}/` },
    { name: entry.name, url: entryPageUrl(site, entry.id) },
  ]);
  return page;
}

/** JSON for a <script> element: `<` escaped so no string can close the tag. */
export function scriptJson(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

/** The engine an entry only works in, by its formats (search.mjs nativeEngines), or null. */
export function engineScope(entry) {
  const native = nativeEngines(entry);
  return native.length === 1 ? ENGINES[native[0]].label : null;
}

/** Licence families with a store-build caveat (docs/shipping.md): CC-BY's anti-DRM clause, copyleft. */
const SHIPPING_FAMILIES = new Set(["cc-by", "copyleft"]);

function credit(entry) {
  if (entry.attribution_required === true && entry.attribution_string) {
    const fill = fillInNote(entry.attribution_string);
    return {
      value: "Required",
      block: `<div class="attribution">
          <p class="attribution-label">Credit line</p>
          <p class="attribution-string" id="attribution-string">${creditLineHtml(entry.attribution_string, esc)}</p>${fill ? `
          <p class="attribution-note credit-fill">${esc(fill)} The line is a template.</p>` : ""}
          <button type="button" class="btn-ghost" id="copy-attribution" data-copy="${esc(entry.attribution_string)}"${fill ? ` data-fill="${esc(fill)}"` : ""} hidden>Copy credit line</button>
          <span class="copy-status" id="copy-status" role="status" aria-live="polite"></span>
        </div>`,
    };
  }
  if (entry.attribution_required === true) {
    return {
      value: "Required",
      block: `<p class="attribution-note">Attribution is required and no canned credit line is recorded. Read the Notes for what the source asks for.</p>`,
    };
  }
  if (entry.attribution_required === false) return { value: "Not required", block: "" };
  return { value: "Unclear: read the Notes", block: "" };
}

export function entryPageHtml({ entry, leadHtml, restHtml, deprecatedReasonHtml, prev, next, site, categoryLabel, stamp, total, hasCard, now, stacks = [] }) {
  const repo = site.repo;
  const url = entryPageUrl(site, entry.id);
  const title = `${entry.name} (${entry.license}) | ${site.title}`;
  const desc = entry.summary || site.tagline;
  const age = verifiedAge(entry.verified, now);
  const ageText = age.days === null ? "verified date unknown" : `${entry.verified} (${age.days}d ago)`;
  const c = credit(entry);
  const scope = engineScope(entry);
  const licence =
    entry.license_spdx && entry.license_spdx !== entry.license ? `${entry.license} (${entry.license_spdx})` : entry.license;
  const rows = [
    // Usable in one engine only: the first thing a reader must know.
    entry.engine_lock ? ["Engine lock", esc(ENGINE_LOCK_NOTES[entry.engine_lock] || entry.engine_lock)] : null,
    !entry.engine_lock && scope ? ["Engine", `Made for ${esc(scope)}: it only opens there.`] : null,
    entry.limits ? ["Limits", esc(entry.limits)] : null,
    ["Licence", `${esc(licence)} <a class="facts-guide" href="../../guide/licenses/">what it means</a>${SHIPPING_FAMILIES.has(entry.licenseFamily) ? ' <a class="facts-guide" href="../../guide/shipping/">shipping to stores</a>' : ""}`],
    ["Commercial use", esc(commercialLabel(entry.commercial))],
    ["Credit", esc(c.value)],
    ["Licence text", `<a href="${esc(entry.license_url || entry.url)}" rel="noopener">${esc(String(entry.license_url || entry.url).replace(/^https?:\/\//, "").replace(/\/$/, ""))}</a>`],
    ["Status", `${esc(entry.status)}: ${esc(STATUS_NOTES[entry.status] || "")}`],
    ...(entry.review ? [["Open question", esc(entry.review)]] : []),
    ...(entry.perItem ? [["Per item", esc(entry.perItem)]] : []),
    ["Verified", `<span class="verified is-${age.bucket}">${esc(ageText)}</span>`],
    entry.maintenance ? ["Maintenance", `${esc(entry.maintenance)}: ${esc(MAINTENANCE_NOTES[entry.maintenance] || "")}`] : null,
    entry.ue_versions ? ["Unreal Engine", `${esc(entry.ue_versions)}, as stated by the source`] : null,
    entry.publisher ? ["Publisher", esc(entry.publisher)] : null,
    ["Formats", esc((entry.formats || []).join(", ") || "none listed")],
    ...(entry.delivery?.length ? [["Delivery", esc(entry.delivery.join(", "))]] : []),
    entry.camera_perspective
      ? ["Perspective", esc(PERSPECTIVE_LABELS[entry.camera_perspective] || entry.camera_perspective)]
      : null,
    entry.grid_dimensions ? ["Grid", esc(entry.grid_dimensions)] : null,
  ]
    .filter(Boolean)
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`)
    .join("\n          ");
  const deprecated = entry.status === "deprecated";
  const nonCommercial = entry.status !== "deprecated" && entry.commercial === false;
  const banner = deprecated
    ? `<p class="deprecated-banner" role="note"><strong>Deprecated.</strong> ${deprecatedReasonHtml || "This entry is kept for history only."}</p>`
    : nonCommercial
      ? `<p class="deprecated-banner noncommercial-banner" role="note"><strong>Not for commercial use.</strong> The free tier of this source is limited to non-commercial projects; the Evidence below quotes the restriction and the Notes say what a commercial licence costs.</p>`
      : "";
  const issue = `${repo}/issues/new?template=correction.yml&title=${encodeURIComponent(`[correction] ${entry.id}`)}&entry=${encodeURIComponent(entry.id)}`;
  const pager =
    prev || next
      ? `<nav class="page-pager" aria-label="More in ${esc(categoryLabel)}">
        ${prev ? `<a class="btn-ghost" href="../${esc(prev.id)}/" rel="prev"><span aria-hidden="true">&larr;</span> ${esc(prev.name)}</a>` : "<span></span>"}
        ${next ? `<a class="btn-ghost" href="../${esc(next.id)}/" rel="next">${esc(next.name)} <span aria-hidden="true">&rarr;</span></a>` : "<span></span>"}
      </nav>`
      : "";
  // The publisher's preview, when the licence gate allowed one, with its credit.
  const strip = entry.thumb
    ? `<figure class="entry-strip" style="--thumb-max:${2 * (Number(entry.thumb.width) || 640)}px">${thumbHtml(entry, "../../", undefined, { eager: true })}<figcaption class="entry-credit">${esc(previewCredit(entry))}. <a href="../../guide/for-publishers/#preview-images">About previews</a></figcaption></figure>`
    : "";
  const usedIn = stacks.length
    ? `<p class="used-in">Used in: ${stacks.map((s) => `<a href="../../stack/${esc(s.id)}/">${esc(s.title)}</a>`).join(", ")}</p>`
    : "";
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${esc(seoTitle(entry.name, entry.license))}</title>
    <meta name="description" content="${esc(seoDescription(entry, undefined, { scope }))}" />
    ${deprecated ? '<meta name="robots" content="noindex" />' : ""}
    ${baseHeadHtml({ site, title, description: desc, url, type: "article", hasCard, root: "../../", modules: PAGE_MODULES.entry, ownCard: entryCardRef(entry) })}
    <link rel="alternate" type="application/json" title="${esc(entry.name)} as JSON" href="index.json" />
    <script type="application/ld+json">${scriptJson(jsonLd(entry, site, { categoryLabel }))}</script>
  </head>
  <body>
    <a class="skip-link" href="#content">Skip to entry</a>
    ${siteHeaderHtml({ root: "../../", repo: repo, total })}
    <main class="section entry-page" id="content">
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="../../#catalog" data-back-to-results>Catalog</a> <span aria-hidden="true">/</span>
        <a href="../../category/${encodeURIComponent(entry.category)}/">${esc(categoryLabel)}</a> <span aria-hidden="true">/</span>
        <span aria-current="page">${esc(entry.name)}</span>
      </nav>
      ${banner}
      <h1>${esc(entry.name)}</h1>
      <p class="entry-verdict"><span>${esc(licence)}</span> <span>${esc(commercialLabel(entry.commercial))}</span> <span>Credit: ${esc(c.value)}</span> <span class="verified is-${age.bucket}">${esc(age.days === null ? "verified date unknown" : `verified ${age.days}d ago`)}</span> <a class="btn" href="${esc(entry.url)}" rel="noopener noreferrer">Go to source</a></p>
      <div class="entry-layout">
      ${strip}
      <div class="entry-lead">${leadHtml}</div>
      <aside class="entry-aside" aria-label="Licence and actions">
      <section class="facts-panel" aria-labelledby="facts-title">
        <h2 id="facts-title">At a glance</h2>
        <dl class="facts">
          ${rows}
        </dl>
        ${c.block}
      </section>
      <p class="page-actions">
        <a class="btn" href="${esc(entry.url)}" rel="noopener noreferrer">Go to source</a>
        <button type="button" class="btn-ghost shortlist-toggle" data-shortlist="${esc(entry.id)}" aria-pressed="false" hidden>Add to shortlist</button>
        <button type="button" class="btn-ghost" id="copy-page-link" hidden>Copy link</button>
        <span class="copy-status" id="page-link-status" role="status"></span>
      </p>
      <details class="entry-badge">
        <summary>Link to this entry</summary>
        <p><img src="../../badge/${esc(entry.id)}.svg" alt="Licence read by Free Game Dev Assets" /></p>
        <p>Markdown:</p>
        <pre class="attribution-string"><code>${esc(badgeSnippets(entry, site.siteUrl).markdown)}</code></pre>
        <p>HTML:</p>
        <pre class="attribution-string"><code>${esc(badgeSnippets(entry, site.siteUrl).html)}</code></pre>
      </details>
      <p class="entry-feed"><a href="changes.xml" type="application/atom+xml">Follow licence changes</a> (an Atom feed of changes to this licence, its commercial use, credit or status)</p>
      <p class="page-links">
        <a href="${esc(`${repo}/blob/main/${entry.path}`)}" rel="noopener noreferrer">View the file on GitHub</a>
        <a href="${esc(issue)}" rel="noopener noreferrer">Report a problem with this entry</a>
        <a href="index.json" type="application/json">This entry as JSON</a>
      </p>
      </aside>
      <div class="entry-content">${usedIn}${restHtml}</div>
      </div>
      ${pager}
    </main>
    ${siteFooterHtml({ root: "../../", stamp, total })}
    <script type="module" src="../../entry.js"></script>
    <script type="module" src="../../shortlist.js"></script>
  </body>
</html>
`;
}
