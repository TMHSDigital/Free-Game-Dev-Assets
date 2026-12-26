# Contributing

This repo catalogs **links and metadata** for free (preferably commercially usable) game assets and related tools. It does not host binary asset dumps.

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## What belongs here

- Asset libraries, packs, and aggregators with a clear free tier
- Tools useful for creating or processing game assets
- Free engine add-ons / plugins that materially help asset or production pipelines (e.g. Godot Asset Library tools)
- Engines only when they ship substantial free asset libraries

## Accepted with caveats

- A source whose license is unclear: add it as `status: needs-review` with the open question in
  Notes, or open an issue instead.
- A source that is free only for non-commercial or personal use: only if it is clearly marked
  `commercial: false` and the Evidence section quotes the restriction (the validator checks this).
  The site shows a "Not for commercial use" banner on such entries, and the Commercial OK filter
  hides them.

## What does not

- Paid-only marketplaces with no free content worth listing
- A free demo of a paid pack that is only a taste of it, such as a five-sound download on the paid product's page. A free sampler that can stand on its own as a small set is welcome, ideally on its own page; about a dozen items is the usual minimum, and the smallest sampler listed so far has 11 (see [Submitting your own source](#submitting-your-own-source))
- Broken or abandoned sources
- Redistributed ZIP/GLB/WAV files of third-party work
- GTA V / RDR2 extracts, FiveM MLO leaks, Tebex reuploads, and anonymous `fivem-props` dumps (see [`docs/fivem.md`](docs/fivem.md) and [`docs/high-risk.md`](docs/high-risk.md))

## Adding an entry

The website rebuilds from frontmatter on deploy. Node 22 or newer is all you need (CI and
`.nvmrc` use 24); there are no dependencies to install.

1. Run `node site/new-entry.mjs <category> <id>` (or `npm run new-entry -- <category> <id>`). It copies [`catalog/TEMPLATE.md`](catalog/TEMPLATE.md) to `catalog/<category>/<id>.md` with the id, category and today's date filled in, and refuses an id already used anywhere in the catalog. Use a short kebab-case `id`; a mixed kit already listed in another category is a duplicate, not a second entry. Maintainers can start from a "New source" issue instead: `npm run new-entry -- --from-issue <number> [--id <id>]` reads the form with `gh` and writes a `needs-review` draft with the reporter's answers and quote. Subcategories, formats and tags are left empty, so validate fails until someone has read the source and finished the entry.
2. Verify the license on the live source page the day you submit, and fill every frontmatter field from it (rules below). Prefer primary URLs over mirror/aggregator pages.
3. Write the body: a one-paragraph summary, `## Notes`, `## Evidence` with a dated line quoting the source, such as `- Live page (2026-09-25): "Free for commercial use"`, and optionally `## Related` linking sibling entries. Every Evidence section needs at least one date, and `verified` may not be newer than the newest one. The template (and so the scaffold) starts at `status: needs-review`; set `active` once the license, the commercial stance and the credit requirement are all settled.
4. Add a row to the matching category `README.md`. This is required: the validator fails an entry that is not listed there, and the row's license cell must match your frontmatter.
5. Run `node site/sync-counts.mjs` (`npm run counts`) whenever you add, remove or deprecate an entry: the counts include listed entries only, so `status: deprecated` changes them too. It updates every place the repo restates the entry count: both category count tables, the README badge and "Browse N sources" link, and `expectedEntryCount` in [`site/config.json`](site/config.json). Nothing else in the top-level `README.md` needs a change for a new entry: its pictures state no count that has to match, and a monthly workflow refreshes the contributor pictures.
6. Run `npm test && npm run validate` before you push; that is quick. CI then runs `npm run check` (the steps are listed under [What CI runs](#what-ci-runs)), and all of it must pass. Run `npm run check` yourself if you changed the site or want to preview your entry's page. The build renders your entry's page and fails if the body uses markdown the site does not support (tables, code fences, blockquotes, images, raw HTML, `###` headings, numbered lists) or links to a file that does not exist.
7. Write in American spelling ("license", "color"), and leave quotes exactly as the source has them. Save files with LF line endings. `.editorconfig` and `.gitattributes` take care of it in most editors; the validator rejects a file that still contains a CR.
8. Optional: add the `id` to `site/config.json` → `featured` to pin it under Safe first picks on the homepage.

To add a starter stack (one pick per need for a kind of game), follow [`stacks/README.md`](stacks/README.md).

### Frontmatter rules

- `license`: the source's license, written as one of the values in [`site/license-vocabulary.json`](site/license-vocabulary.json) (e.g. `CC0`, `CC-BY-3.0`, `SIL OFL`, `GPL-3.0-or-later`, `custom`, `varies`). If the source uses a license the vocabulary lacks, add it there first, with its SPDX mapping and attribution class, and add the SPDX id to [`site/spdx-allowed.json`](site/spdx-allowed.json); the validator rejects any `license_spdx` missing from that list. For GPL and LGPL, always record `-only` or `-or-later`: use `-or-later` when the project (or its source headers) says "or any later version", and `-only` when it names a version without saying either (#95). The bare `GPL-2.0`, `GPL-3.0` and `LGPL-3.0` values are not accepted.
- `license_spdx`: the SPDX identifier the vocabulary maps your `license` to. The validator rejects a missing one when a mapping exists, and an invented one when it does not.
- `commercial`: `true` / `false` / `unknown` / `varies`. Use `varies` for aggregators where some files are commercial-ok and others are not. The site still shows these under Commercial OK, labeled **per-file review**, so they are not silently excluded and not silently treated as a blanket grant.
- `attribution_required`: `true` / `false` / `unknown`. If the license normally requires credit (CC-BY) but the publisher waives it, set `false` and add a `- Attribution waived:` line in Notes saying so. The validator requires that waiver to be quoted on a dated Evidence line (V38).
- `attribution_string`: the copy-paste credit line. Required when `attribution_required` is `true`; optional otherwise. Where the source's line is a template, mark each part the reader fills in with braces, as `"{title}" by Kevin MacLeod`; the site highlights `{…}` fields, and the copy buttons and CREDITS export tell the reader to fill them in. Other styles (`[Font name]`, `<family>`, a bare `MM/YYYY`, `(sound page URL)`) are rejected (V35), since they would be copied into a game unmarked.
- `publisher`: optional. Name the **rights-holding publisher**, never the host. Set it whenever that publisher has more than one catalog entry, so each entry page names the same publisher and the validator can check that the group agrees; setting it on a publisher that currently has only one entry is also fine and saves a backfill later. Do not set it to a generic host or distributor (GitHub, Hugging Face, itch.io, OpenGameArt, the Internet Archive, Google Fonts) or to a distributor that does not hold the rights. Distinguish sibling organizations that are genuinely different rights holders: `blender.md` (the application, Blender Foundation) carries no `publisher`, while the asset bundles under `studio.blender.org` carry `Blender Studio`. Kenney, Quaternius, KayKit, LuizMelo, 0x72, Blender Studio, Material Maker, Alif Type, GGBotNet and 3dmodelscc0 are the largest groups in use today; treat that as illustrative, not as the permitted set.
- `subcategories`: lower-case kebab-case (`base-meshes`, `field-recordings`). Reuse a value already in the catalog before inventing one, and do not add a variant of an existing value that differs only in plural or spelling. Where both forms were in use, the more common one was kept (`characters`, `environment`, `interior`, `tileset`, `vectors`, `pixel`, `impulse-responses`, `base-meshes`). Retired spellings are listed in [`site/value-aliases.json`](site/value-aliases.json), which the validator enforces (V19); add a line there when you merge two values. Each category has a short list of allowed subcategories in [`site/config.json`](site/config.json) (`categories.<id>.subcategories`, V41); a narrower kind goes in `tags`, and a new subcategory is added to that list first.
- `formats`: the files you actually get. **File formats**, as commonly written: usually upper case (`PNG`, `FBX`, `JSON`, `VOX`), tool-specific ones as the tool writes them (`gdshader`, `tmx`, `ktx2`), and source languages (`C++`, `Python`, `JavaScript`). The key is required but the list may be empty, for a desktop tool whose files are not fixed or an aggregator whose files come in too many formats to list. Platforms (`windows`, `macos`, `ios`) and descriptions (`heightfield`, `examples`) are `tags`, not formats. The allowed values are the closed list in [`site/format-vocabulary.json`](site/format-vocabulary.json), which the validator enforces (V20): reuse a listed spelling, and add a genuinely new format there in the same change that first uses it. Its `groups` drive the site's Format filter, so a new format that belongs to a group (another glTF or font container) goes into that group too. A format outside every group is still searchable and shown on the card, but the Format filter cannot select it.
- `delivery` (optional, #97): how the thing reaches you, from the closed list in [`site/format-vocabulary.json`](site/format-vocabulary.json) `delivery`: `desktop-app`, `web-app`, `mobile-app`, `cli`, `library`, `npm-package`, `middleware`, `godot-addon`, `gdextension`, `godot-project`, `unreal-plugin`, `unreal-project`, `unity-package`, `blender-extension`. The engine values drive the Engine filter; the site's Delivery filter groups them. An app type written under `formats` is rejected with a pointer here (V20).
- `tags`: lower-case kebab-case words describing the content (`low-poly`, `modular`, `platformer`). Do not restate another field: the license (`cc0`, `mit`, `ofl`, `open-source`, `royalty-free`), the credit requirement (`no-attribution`) or the entry's own `publisher` (`kenney`) are rejected (V19 via `site/value-aliases.json`, V21), because search and the filters read those fields directly and a copied tag drifts. A `varies` entry lists its license mix in the body, not in tags. License or risk judgments (`freemium`, `per-file-license`, `games-ok`) are retired as tags too (#96). Search reads the entry text, so a tag that only repeats a word from the summary or Notes adds nothing; `npm run validate` prints the tags used by one entry, and the aim is to keep those under a fifth of all tags.
- `ai-generated` tag: required when the source says any of its content is AI-generated (V37; the body sentence "some sounds are AI-generated" without the tag fails). Add the entry to the list in [`docs/ai-assets.md`](docs/ai-assets.md) in the same change; the validator checks that list too.
- Frontmatter is one `key: value` per line; lists are `[a, b]` or indented `- item` lines. A key given twice is an error. Entry files may not contain emoji.
- `grid_dimensions` / `camera_perspective` / `hardware_tags`: optional metadata for 2D and UI entries. `3d` and `characters` entries leave `camera_perspective` out: it describes a 2D camera, and those entries have none.
- `maintenance`: optional, `archived` | `inactive` (V22). Set `archived` when the source repository is archived, and `inactive` when it has had no push for over three years, with a dated `- Maintenance:` line in Notes saying what you read. Leave it out otherwise. The weekly link check reports a GitHub source whose state no longer matches.
- `engine_lock`: optional, `unreal` (V23). Set it only when the license restricts use to products built with that engine, as Epic's "UE-Only Content" listings do, and quote that line in Evidence. The site shows a **UE only** badge. Leave it out for content that is merely *made for* an engine.
- `limits`: optional, one plain line of at most 120 characters with no closing full stop (V36), for a restriction the license fields cannot carry: content that in practice only works in one engine without a license lock, or a ban on redistributing source files. The site shows it on the card, in "At a glance" and in the page's search description, so quote the source for it in Evidence. An entry whose delivery is all one engine's (`unreal-project`, `godot-addon`) already gets an "Engine" line without it.
- `ue_versions`: optional, the Unreal Engine versions the source itself states, as `5.4`, `5.4-5.8` or `5.4+` (V23). Say in Notes where the range came from (README, `.uplugin`, release names, listing). Never infer it.
- Unreal plugins use `subcategories: [unreal, ...]` and `delivery: [unreal-plugin]`; Unreal projects and content packs use `delivery: [unreal-project]`. The validator rejects a GPL or LGPL license on either, because the Unreal Engine EULA forbids combining the engine with that code (see [`docs/unreal.md`](docs/unreal.md)).
- `url`: an `https://` address (`http://` only where the source has no https). Other schemes are rejected.
- `license_url` (optional, #144): the page your Evidence quotes the license from, when it is not `url`: a terms page, a LICENSE file, a FAQ. Link it on that Evidence line; the validator checks it is there (V42). Left out, it defaults to `url`. The entry page shows it as "License text".
- `added`: ISO date (`YYYY-MM-DD`) the entry joined the catalog. `npm run new-entry` fills it in; it never changes afterwards (V26: a real date, not in the future). The "new sources" feed and the home page's "New in the last 30 days" line key on it, so a re-verification sweep does not look like a wave of new entries. Moving an entry to another category keeps its date: `npm run check-added` (run in CI) fails when `added` is later than the file's first commit, following renames.
- `verified`: ISO date (`YYYY-MM-DD`) of your last license check. It must be a real date, no later than tomorrow in UTC, and no newer than the newest date in `## Evidence` (V8): a new `verified` date needs a new dated Evidence line from the same check. Dates inside URLs do not count as Evidence dates.
- `status`: `active` | `needs-review` | `per-item` | `deprecated`. A `per-item` entry is an aggregator whose license is set per file or listing (#99): it needs `license: varies` and one `- Per item:` line in its Notes saying how to read each item's license on that site (V40). Use it only when that is the whole question; anything else open stays `needs-review`. A `needs-review` entry needs a `- Review:` line in its Notes saying what is still unresolved, in one sentence (V39); it shows on the entry page and in the monthly re-verify issue, and goes once the entry is settled. A `deprecated` entry needs a `- Deprecated:` line in its body giving the reason (V9), and `npm run counts` afterwards, since deprecated entries leave the counts (V6). `active` means the license, the commercial stance and the credit requirement are all settled: an `unknown` in `license`, `commercial` or `attribution_required` keeps an entry at `needs-review`. The validator enforces this (V14), and rejects `formats`, `subcategories` or `tags` values that differ only by case, punctuation or a trailing "s" from one already in use (V13).
- No other keys. An unknown key is rejected with the nearest allowed one (V33): `id`, `name`, `url`, `license_url`, `publisher`, `category`, `subcategories`, `license`, `license_spdx`, `commercial`, `attribution_required`, `attribution_string`, `formats`, `delivery`, `tags`, `added`, `verified`, `status`, `engine_lock`, `ue_versions`, `camera_perspective`, `grid_dimensions`, `maintenance`, `hardware_tags`, `preview` and `limits`. A typo such as `engine-lock` would otherwise drop the fact silently. Block-list items are indented under their key (`  - item`), and every key needs a space after its colon.

## What CI runs

Every pull request, every push to `main` (before the site deploys) and every release run one sequence, `npm run check` in [`package.json`](package.json). Pull requests and pushes run it on Node 24, again on Node 22, and on Windows; releases run it on Node 24:

1. `npm run lint` (`site/lint.mjs`): every script parses, and none imports a name it does not use. It is syntax-only, not ESLint: a misspelled variable still passes and fails only when that line runs, so code the tests never reach needs a test or a careful read.
2. `npm test`: the checks against known-bad fixtures (`site/checks.test.mjs`) and the site modules' tests (`site/lib/lib.test.mjs`). Each block runs as a named section: one that throws is reported as a failure and the rest still run, and `TEST_ONLY=<words> npm test` runs only the sections whose name contains those words.
3. `npm run validate` (`site/validate.mjs`): every entry, link, count table and file against the checks.
4. `npm run check-added` (`site/check-added.mjs`): no entry's `added` date is later than the file's first commit, following renames. It needs the full git history; CI fetches it, and a shallow clone of your own will fail this step.
5. `npm run build` (`site/build.mjs`): renders every page and runs the page checks.
6. `npm run test:page` (`site/page.test.mjs`): opens the built site in headless Chrome and tests search, filters, shared links and the shortlist with real clicks and typing; any script error fails it. It uses the Chrome, Chromium or Edge you have (`CHROME_PATH` picks one) and is skipped on a computer with none, but never in CI. `TEST_ONLY=<words>` works here too.

A pull request also gets a table on its run's summary page listing every license field it changes, old and new, beside the entry's newest Evidence line (`site/pr-diff.mjs`). It is for the reviewer and never fails the run.

## What to expect after you open a pull request

- Labels are added from the paths it touches (`catalog`, `new-source`, `correction`, `site`, `documentation`; `.github/workflows/pr-triage.yml`), and a first pull request gets a short welcome comment.
- On your first pull request, GitHub holds the CI run until a maintainer approves it. That is a GitHub safeguard for first-time contributors, not a judgment on the change.
- Review is best effort by one maintainer; the goal is a first reply within a week, for issues as well as pull requests. Review requests go out automatically (`.github/CODEOWNERS`).
- Questions that are not a bug or a source ("is this license fine for…") belong in [Discussions](https://github.com/TMHSDigital/Free-Game-Dev-Assets/discussions).

## License verification checklist

- [ ] License text or badge visible on the source
- [ ] Commercial use explicitly allowed (or marked false): **free download ≠ commercial**
- [ ] Interactive/game use confirmed, not just "commercial use" in the abstract (see [`docs/game-vs-video-licensing.md`](docs/game-vs-video-licensing.md))
- [ ] Attribution / share-alike / NC / ND flags recorded
- [ ] Marketplace EULA checked if Unity/Fab/Unreal/itch
- [ ] Supplier looks reputable (not an anonymous laundering risk; see [`docs/provenance.md`](docs/provenance.md))
- [ ] Not on the [`docs/high-risk.md`](docs/high-risk.md) blocklist (MB-Lab, default Shadertoy, ND music, Unity Companion, GTA/FiveM rips, etc.)
- [ ] Entry does not claim rights we don’t have
- [ ] Tool entries distinguish **software license** from **exported asset** ownership

Verification ages. On the first of each month a workflow opens a "Re-verify batch" issue
listing the live entries whose license was read longest ago: as many as keep every entry
inside the 180-day fresh window until the next batch, about a fifth of the catalog a
month. Each item is a self-contained re-read: open the source, confirm the
terms, bump `verified` and add a dated Evidence quote, or set `needs-review` and say what
changed. Those issues carry `good first issue`; pick one if you want a first contribution
with no code.

## Submitting your own source

Publishers are welcome to list their own work. Say so in the pull request, write the entry as a third party would (facts the source states, no comparisons with other entries, no ranking language), and start it at `needs-review` so a maintainer re-reads the license before it goes `active`. A free tier of a paid product is listed as the free tier only, with the paid tier named in Notes and not linked as the entry's `url`. The free tier has to be useful on its own: a few-file demo of a paid pack is not listed, while a sampler of about a dozen or more items on its own page is. A one-time notice or upsell inside a tool is recorded in Notes as a fact.

## Preview images

The site shows each entry's preview image where it can. The picture is the publisher's own `og:image` from the entry's `url`, fetched by `npm run thumbs`, resized to 640 pixels wide and committed under `site/public/thumbs/` with a record in `site/thumbs.json`. The gate in `site/lib/thumbs.mjs` is narrower than "the license is open":

- the entry must be `active`, and its license on the allowlist (CC0, CC-BY, MIT, OFL, GPL and the other open licenses that allow a resized copy); `custom`, `varies` and `unknown` never get one;
- `tools` and `fonts` entries only get a thumbnail from a maintainer-checked `preview:` URL, because the page image there is a logo, splash screen or social card that the program's or font's license does not cover;
- a CC-BY entry needs `attribution_string` or `publisher`, because the caption has to name the creator;
- GitHub repositories are skipped, since their social card is not a preview.

What the gate does not verify: an itch.io store cover is taken to be under the pack's license, which the pack's license text does not always say; a publisher who disagrees can ask for `preview: none` (below). The validator fails when a committed image no longer passes the gate, or when the entry's `url` or `preview:` no longer matches the page the image was taken from. Fix it in the same pull request: run `node site/thumbs.mjs --only <id>`. It fetches the new image if it can, and otherwise deletes the stale one (no network access or ffmpeg needed for that), so `npm run validate` passes either way. Commit the changes to `site/thumbs.json` and `site/public/thumbs/`.

A publisher who would rather not have their preview shown can open an issue; the maintainer sets `preview: none` on the entry and the image is removed. A maintainer who has checked that a specific image is covered by the entry's license can set `preview: https://...` to use that image instead of the page's `og:image`.

## Automated and AI-assisted pull requests

Changes drafted with an agent or a script are judged on the diff like any other. Keep them small, keep tests in `site/checks.test.mjs` or `site/lib/lib.test.mjs` (a test file that `npm test` does not run is dropped), and name the issue the change fixes in the body (`Fixes #N`). A pull request that lists sources or licenses the author did not read is closed: the catalog's one rule is that every license fact was read at the source by the person who recorded it.

## Repository layout

Node 22 or newer (CI and `.nvmrc` use 24); there is nothing to install.

```bash
npm run check    # what CI runs: lint, tests, validate, check-added, build (CONTRIBUTING.md#what-ci-runs)
npm test         # the checks against known-bad fixtures, and the site modules' tests
npm run validate # the catalog, against the checks (node site/validate.mjs)
npm run build    # builds the site into site/dist (node site/build.mjs)
npm run serve    # preview at http://127.0.0.1:3000 (node site/serve.mjs, no download)
```

```text
.
├── README.md
├── CONTRIBUTING.md             how to add and verify an entry
├── LICENSE                     CC0-1.0 for catalog metadata and docs
├── SECURITY.md                 how to report a vulnerability
├── CODE_OF_CONDUCT.md
├── ROADMAP.md                  what is planned next
├── CITATION.cff                how to cite a catalog release
├── catalog/
│   ├── README.md               master index
│   ├── TEMPLATE.md             copy this to add a source
│   └── 3d/ 2d/ audio/ characters/ environment/
│       fonts/ shaders-vfx/ animation/ video/ tools/
│                               one .md per source, plus a README index
├── docs/
│   ├── licenses.md fonts.md geodata.md game-vs-video-licensing.md
│   ├── provenance.md high-risk.md shipping.md ai-assets.md fivem.md trust-score.md
│   ├── godot-budget-stack.md unreal.md
│   ├── data.md                 the JSON, CSV and feed exports
│   ├── entry-format.md         what an entry's statuses and fields mean
│   ├── for-publishers.md       what is recorded about a publisher, and how to correct it
│   ├── privacy.md              what the site counts, and what it never collects
│   ├── internal/               design specs and plans behind the site (history, not guides)
│   ├── review-ledger.md        every review pass and what it changed
│   └── images/readme/          the README's banner and search clip, and the social card (og-card.png)
├── stacks/                     starter stacks: one pick per need for a kind of game
├── site/
│   ├── validate.mjs            catalog integrity checks
│   ├── checks.mjs              the checks, as pure functions
│   ├── checks.test.mjs         fixtures proving each check fails on bad input
│   ├── lint.mjs                every script parses; no unused imports
│   ├── check-added.mjs         `added` dates against git history
│   ├── pr-diff.mjs             a pull request's license-field changes, for the run summary
│   ├── new-entry.mjs           starts an entry from the template
│   ├── sync-counts.mjs         rewrites every restated entry count
│   ├── readme-art.mjs          draws the README's banner and search clip
│   ├── contributors.mjs        rewrites the README's contributor pictures
│   ├── serve.mjs               local preview server for site/dist
│   ├── license-vocabulary.json the license values the catalog accepts
│   ├── format-vocabulary.json  the format values the catalog accepts, and filter groups
│   ├── value-aliases.json      retired spellings of tags, formats and subcategories
│   ├── spdx-allowed.json       SPDX identifiers in use
│   ├── check-links.mjs         weekly source link check
│   ├── reverify-batch.mjs      picks the monthly re-verification batch
│   ├── thumbs.mjs thumbs.json  fetches preview thumbnails, and their manifest
│   ├── build.mjs config.json   static site generator and its settings
│   ├── data.schema.json        JSON Schema for data.json (attached to each release)
│   ├── plugin-feed.schema.json JSON Schema for plugin-feed.json, the editor-plugin feed
│   ├── lib/                    page renderers and shared helpers, with lib.test.mjs
│   └── public/                 page, styles and script
└── package.json                npm scripts only; no dependencies
```

<a id="licence-of-contributions"></a>

## License of contributions

By opening a pull request you dedicate your contribution to the public domain under [CC0 1.0](LICENSE), like the rest of the repository's metadata and documentation. Quotes from license pages stay the publisher's words; they are used as short factual quotations, and the assets they describe keep their own licenses.
