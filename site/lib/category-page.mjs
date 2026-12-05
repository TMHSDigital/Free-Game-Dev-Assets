/** One category's page: every entry in it, both views, no JavaScript needed to see everything. Pure. */
import { groupedEntriesHtml } from "./cards.mjs";
import { baseHeadHtml, breadcrumbLd, categorySidebarHtml, clipText, entryPageUrl, esc, SEO_DESCRIPTION_MAX, SEO_TITLE_MAX, PAGE_MODULES, siteHeaderHtml, siteFooterHtml } from "./shared.mjs";
import { scriptJson } from "./entry-page.mjs";

export function categoryPageUrl(site, cat) {
  return `${String(site.siteUrl).replace(/\/+$/, "")}/category/${cat}/`;
}

/** schema.org CollectionPage for a category, its entries as an ItemList. */
export function categoryJsonLd({ cat, label, description, entries, site }) {
  const url = categoryPageUrl(site, cat);
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: `${label} assets`,
    description,
    url,
    isPartOf: { "@type": "WebSite", name: site.title, url: site.siteUrl },
    breadcrumb: breadcrumbLd([
      { name: site.title, url: site.siteUrl },
      { name: label, url },
    ]),
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: entries.length,
      itemListElement: entries.map((e, i) => ({ "@type": "ListItem", position: i + 1, name: e.name, url: entryPageUrl(site, e.id) })),
    },
  };
}

/**
 * `categories` ([{ id, label, n }]) fills the sidebar. The filter box and
 * the two licence switches only work with category.js, so they start hidden.
 */
export function categoryPageHtml({ cat, meta, entries, site, stamp, total, hasCard, now, alternatives = [], categories = [] }) {
  const label = meta.label || cat;
  const blurb = meta.blurb || "";
  const url = categoryPageUrl(site, cat);
  const title = `${label} assets | ${site.title}`;
  const n = entries.length;
  const sources = `${n} ${n === 1 ? "source" : "sources"}`;
  const description = clipText(`${sources} of free ${label} assets: ${blurb}. Every licence read at the source.`, SEO_DESCRIPTION_MAX);
  const repo = site.repo;
  // The category is the h1, so its group heading is an h2 and the card titles h3.
  const catalogHref = `../../?cat=${encodeURIComponent(cat)}#catalog`;
  const tools = `<div class="page-filters" id="page-filters" hidden>
            <h2 class="side-head" id="page-filters-title">Filter this list</h2>
            <label class="page-filter-field">
              <span class="sr-only">Filter ${esc(label)} by name, tag or format</span>
              <input type="search" id="page-filter" placeholder="Name, tag or format" autocomplete="off" maxlength="200" />
            </label>
            <div class="filter-switches" role="group" aria-labelledby="page-filters-title">
              <label class="check"><input type="checkbox" id="page-commercial" /> Commercial OK <span class="facet-n" data-facet="commercial"></span></label>
              <label class="check"><input type="checkbox" id="page-no-attr" /> No attribution <span class="facet-n" data-facet="noattr"></span></label>
            </div>
          </div>
          <p class="side-more"><a href="${esc(catalogHref)}">More filters in the catalog</a></p>`;
  const grid = groupedEntriesHtml(entries, { [cat]: meta }, { root: "../../", repo, now, limit: false, headingLevel: 2, titleLevel: 3 });
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${esc(clipText(title, SEO_TITLE_MAX))}</title>
    <meta name="description" content="${esc(description)}" />
    ${baseHeadHtml({ site, title, description, url, hasCard, root: "../../", modules: PAGE_MODULES.category })}
    <link rel="alternate" type="application/atom+xml" title="${esc(`${site.title}: new sources in ${label}`)}" href="${esc(`${url}feed.xml`)}" />
    <script type="application/ld+json">${scriptJson(categoryJsonLd({ cat, label, description, entries, site }))}</script>
  </head>
  <body>
    <a class="skip-link" href="#entry-grid">Skip to the list</a>
    ${siteHeaderHtml({ root: "../../", repo: repo, total })}
    <div class="workbench">
      ${categorySidebarHtml({ root: "../../", categories, current: cat, total, tools })}
    <main class="section category-page" id="content">
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="../../#catalog">Catalog</a> <span aria-hidden="true">/</span>
        <span aria-current="page">${esc(label)}</span>
      </nav>
      <h1>${esc(label)}</h1>
      <p class="section-blurb">${esc(sources)} · ${esc(blurb)}</p>
      <p class="category-search"><a href="feed.xml">Feed of new ${esc(label)} sources</a>${alternatives.length ? ` · Free alternatives to ${alternatives.map((a) => `<a href="../../alternatives/${esc(a.slug)}/">${esc(a.title.replace(/^Free alternatives to /, ""))}</a>`).join(", ")}` : ""}</p>
      <div class="results-bar">
        <p class="result-count" id="result-count" aria-live="polite" tabindex="-1">${esc(sources)}</p>
        <div class="view-toggle results-view" id="results-view" role="group" aria-label="Show results as" hidden>
          <button type="button" data-view="cards" aria-pressed="false">Cards</button>
          <button type="button" data-view="list" aria-pressed="false">List</button>
        </div>
      </div>
      <p class="empty" id="page-empty" hidden>
        Nothing in ${esc(label)} matches that.
        <button type="button" class="link-button" id="page-reset">Clear the filter</button>
        or <a id="page-search-all" href="../../#catalog">search the whole catalog</a>.
      </p>
      <div class="entry-list" id="entry-grid">
${grid}
      </div>
    </main>
    </div>
    ${siteFooterHtml({ root: "../../", stamp, total })}
    <script type="module" src="../../category.js"></script>
    <script type="module" src="../../shortlist.js"></script>
  </body>
</html>
`;
}
