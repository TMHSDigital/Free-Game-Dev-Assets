#!/usr/bin/env node
/**
 * Fixture suite for the checks added in batch B. Run: node site/checks.test.mjs
 *
 * Every check gets a known-bad fixture it must reject and a known-good one it
 * must accept. A check that passes while measuring nothing is the failure mode
 * this file exists to prevent, so "rejects" asserts on the message too.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  checkActiveIsSettled,
  checkAddedDate,
  checkAttributionConsistency,
  checkCategoryReadmeRows,
  checkCategorySets,
  checkCountTables,
  checkDeprecationReason,
  checkEngineFields,
  checkEntryUrl,
  checkEvidenceDates,
  checkFieldTypes,
  checkFormatVocabulary,
  evidenceDates,
  markdownAnchors,
  checkLicenseVocabulary,
  checkLicenseGuide,
  checkLineEndings,
  checkReadmeImages,
  checkRepoFiles,
  checkEntryCount,
  checkEntryText,
  checkMarkdownLinks,
  categoryFormOptions,
  hasEmoji,
  checkMaintenance,
  checkNonCommercialEvidence,
  maintenanceFromRepo,
  checkPublisherConsistency,
  checkSpdxConsistency,
  checkStacks,
  checkTagsRestatePublisher,
  checkTaxonomyValues,
  checkTitleMatchesName,
  checkValueAliases,
  checkValueSpellings,
  checkAiGuide,
  checkAttributionWaiver,
  checkAiTag,
  checkCreditPlaceholders,
  checkLimits,
  checkKnownKeys,
  checkEntryBasics,
  checkFeatured,
  checkPreviewVocabulary,
  checkComparisonLicenses,
  closestKnownKey,
} from "./checks.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const vocab = JSON.parse(
  fs.readFileSync(path.join(__dirname, "license-vocabulary.json"), "utf8")
);
const spdxAllowed = new Set(
  JSON.parse(fs.readFileSync(path.join(__dirname, "spdx-allowed.json"), "utf8"))
);

let passed = 0;
const failures = [];

// A test that throws (rather than failing an assertion) ends the run. Report
// what had already failed and where the run stopped, so one crash does not
// hide the failures before it.
let lastLabel = "(none yet)";
process.on("uncaughtException", (err) => {
  console.error(`checks.test crashed after ${passed} passing assertions; the last one was "${lastLabel}".`);
  for (const f of failures) console.error(`  - ${f}`);
  console.error(err && err.stack ? err.stack : err);
  process.exit(1);
});
/** The V-rule names the assertions cover, so the summary counts them instead of restating a number. */
const checksSeen = new Set();
const note = (label) => {
  lastLabel = label;
  const v = String(label).match(/^V\d+/);
  if (v) checksSeen.add(v[0]);
};

function rejects(label, errors, needle) {
  note(label);
  if (!errors.length) {
    failures.push(`${label}: expected an error, got none`);
    return;
  }
  if (needle && !errors.some((e) => e.includes(needle))) {
    failures.push(
      `${label}: error did not mention "${needle}"; got: ${errors.join(" | ")}`
    );
    return;
  }
  passed += 1;
}

// Sections (#203): each self-contained block runs as one. A section that
// throws is reported as a failure and the run goes on, so one crash does not
// hide the rest. TEST_ONLY=<words> runs only the sections whose name contains
// them (the few assertions outside any section still run).
const ONLY = String(process.env.TEST_ONLY || "").toLowerCase();
let sectionsRun = 0;
async function section(name, fn) {
  if (ONLY && !name.toLowerCase().includes(ONLY)) return;
  sectionsRun += 1;
  try {
    await fn();
  } catch (err) {
    const where = err && err.stack ? err.stack.split("\n").slice(0, 3).join(" | ") : String(err);
    failures.push(`section "${name}" threw: ${where}`);
  }
}

function eq(label, actual, expected) {
  note(label);
  if (actual === expected) passed += 1;
  else failures.push(`${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

function accepts(label, errors) {
  note(label);
  if (errors.length) {
    failures.push(`${label}: expected no error, got: ${errors.join(" | ")}`);
    return;
  }
  passed += 1;
}

const TODAY = "2026-09-22";
const EV = (d) => `\n## Evidence\n\n- Live page (${d}): "CC0"\n`;

/* V1 -------------------------------------------------------------------- */
rejects(
  "V1 rejects an undocumented license value",
  checkLicenseVocabulary("bad.md", { license: "CC-BY 4.0" }, vocab),
  "not in site/license-vocabulary.json"
);
for (const bare of ["GPL-2.0", "GPL-3.0", "LGPL-3.0"]) {
  rejects(
    `V1 rejects the bare ${bare} value (#95: record -only or -or-later)`,
    checkLicenseVocabulary("bad.md", { license: bare }, vocab),
    "not in site/license-vocabulary.json"
  );
}
rejects(
  "V1 rejects the OFL near-miss",
  checkLicenseVocabulary("bad.md", { license: "OFL" }, vocab),
  "OFL"
);
accepts(
  "V1 accepts a documented license value",
  checkLicenseVocabulary("ok.md", { license: "SIL OFL" }, vocab)
);

/* V2 / V3 --------------------------------------------------------------- */
rejects(
  "V3 rejects a fillable but absent license_spdx",
  checkSpdxConsistency("bad.md", { license: "MIT" }, vocab, spdxAllowed),
  "license_spdx is absent"
);
rejects(
  "V2 rejects a license_spdx that contradicts the license",
  checkSpdxConsistency(
    "bad.md",
    { license: "CC0", license_spdx: "MIT" },
    vocab,
    spdxAllowed
  ),
  'license_spdx is "MIT"'
);
rejects(
  "V2 rejects an SPDX id invented for a license that has none",
  checkSpdxConsistency(
    "bad.md",
    { license: "custom", license_spdx: "MIT" },
    vocab,
    spdxAllowed
  ),
  "must not carry license_spdx"
);
rejects(
  "V2 rejects guessing a clause count for a bare BSD value",
  checkSpdxConsistency(
    "bad.md",
    { license: "BSD", license_spdx: "BSD-3-Clause" },
    vocab,
    spdxAllowed
  ),
  "without a clause count"
);
accepts(
  "V2/V3 accept a correct pairing",
  checkSpdxConsistency(
    "ok.md",
    { license: "CC0", license_spdx: "CC0-1.0" },
    vocab,
    spdxAllowed
  )
);
accepts(
  "V3 accepts an absent SPDX on an ambiguous license",
  checkSpdxConsistency("ok.md", { license: "BSD" }, vocab, spdxAllowed)
);

/* V4 -------------------------------------------------------------------- */
rejects(
  "V4 rejects an attribution license silently marked not-required",
  checkAttributionConsistency(
    "bad.md",
    { license: "CC-BY-4.0", attribution_required: false },
    "# X\n\nNo waiver stated.\n",
    vocab
  ),
  "no \"- Attribution waived:\" line"
);
accepts(
  "V4 accepts the same entry once the waiver is stated",
  checkAttributionConsistency(
    "ok.md",
    { license: "CC-BY-4.0", attribution_required: false },
    "# X\n\n## Notes\n\n- Attribution waived: publisher offers an opt-out\n",
    vocab
  )
);
accepts(
  "V4 does not fire on OFL, whose obligation is a notice not a credit",
  checkAttributionConsistency(
    "ok.md",
    { license: "SIL OFL", attribution_required: false },
    "# X\n",
    vocab
  )
);

/* V8 / V10 -------------------------------------------------------------- */
for (const date of ["2025-13-01", "2026-02-30", "2025-02-29", "1900-02-29", "2026-04-31"]) {
  rejects(
    `V8 rejects impossible Evidence date ${date}`,
    checkEvidenceDates("bad.md", { verified: "2026-01-01" }, `# X${EV(date)}`, TODAY),
    `Evidence date ${date} is not a real YYYY-MM-DD date`
  );
}
rejects(
  "V8 rejects an impossible date even alongside valid Evidence",
  checkEvidenceDates("bad.md", { verified: "2026-09-20" }, `# X${EV("2026-02-30")}\n- Rechecked 2026-09-20.\n`, TODAY),
  "Evidence date 2026-02-30 is not a real YYYY-MM-DD date"
);
accepts(
  "V8 accepts real leap-day Evidence",
  checkEvidenceDates("ok.md", { verified: "2000-02-29" }, `# X${EV("2000-02-29")}`, TODAY)
);
rejects(
  "V8 rejects a verified date newer than its newest Evidence date",
  checkEvidenceDates(
    "bad.md",
    { verified: "2026-09-22" },
    `# X${EV("2026-07-19")}`,
    TODAY
  ),
  "newer than its newest Evidence date"
);
rejects(
  "V8 rejects an Evidence date in the future",
  checkEvidenceDates(
    "bad.md",
    { verified: "2026-09-22" },
    `# X${EV("2027-01-01")}`,
    TODAY
  ),
  "is in the future"
);
rejects(
  "V10 rejects an Evidence section with no date",
  checkEvidenceDates(
    "bad.md",
    { verified: "2026-09-22" },
    '# X\n\n## Evidence\n\n- Live page: "CC0"\n',
    TODAY
  ),
  "carries no YYYY-MM-DD date"
);
accepts(
  "V8 accepts verified equal to the Evidence date",
  checkEvidenceDates(
    "ok.md",
    { verified: "2026-07-19" },
    `# X${EV("2026-07-19")}`,
    TODAY
  )
);
accepts(
  "V8 accepts verified older than the Evidence date",
  checkEvidenceDates(
    "ok.md",
    { verified: "2026-07-19" },
    `# X${EV("2026-08-24")}`,
    TODAY
  )
);

/* V9 -------------------------------------------------------------------- */
rejects(
  "V9 rejects a deprecated entry with no stated reason",
  checkDeprecationReason(
    "bad.md",
    { status: "deprecated" },
    "# X\n\nThe site is gone.\n",
    vocab
  ),
  "needs a \"- Deprecated:\" line"
);
accepts(
  "V9 accepts a deprecated entry that states one",
  checkDeprecationReason(
    "ok.md",
    { status: "deprecated" },
    "# X\n\n## Notes\n\n- Deprecated: the site is gone\n",
    vocab
  )
);
accepts(
  "V9 does not fire on an active entry",
  checkDeprecationReason("ok.md", { status: "active" }, "# X\n", vocab)
);

/* V7 -------------------------------------------------------------------- */
rejects(
  "V7 rejects a generic host used as a publisher",
  checkPublisherConsistency([
    { rel: "bad.md", meta: { publisher: "GitHub", url: "https://github.com/a/b" } },
  ]),
  "is a generic host"
);
rejects(
  "V7 rejects two publishers claiming one domain",
  checkPublisherConsistency([
    { rel: "a.md", meta: { publisher: "Alpha", url: "https://example.com/a" } },
    { rel: "b.md", meta: { publisher: "Beta", url: "https://example.com/b" } },
  ]),
  "conflicting publisher values"
);
accepts(
  "V7 accepts one publisher across a domain, with a sibling entry unset",
  checkPublisherConsistency([
    { rel: "a.md", meta: { publisher: "Blender Studio", url: "https://www.blender.org/a" } },
    { rel: "b.md", meta: { publisher: "Blender Studio", url: "https://www.blender.org/b" } },
    { rel: "c.md", meta: { url: "https://www.blender.org/c" } },
  ])
);
rejects(
  "V7 rejects OpenGameArt as a publisher, since it is the host",
  checkPublisherConsistency([
    { rel: "bad.md", meta: { publisher: "OpenGameArt", url: "https://opengameart.org/content/x" } },
  ]),
  "is a generic host"
);
rejects(
  "V7 rejects Google Fonts as a publisher, since it distributes rather than holds the rights",
  checkPublisherConsistency([
    { rel: "bad.md", meta: { publisher: "Google Fonts", url: "https://fonts.google.com/specimen/X" } },
  ]),
  "is a generic host"
);
accepts(
  "V7 allows different artists on opengameart.org, which hosts many publishers",
  checkPublisherConsistency([
    { rel: "a.md", meta: { publisher: "ansimuz", url: "https://opengameart.org/content/a" } },
    { rel: "b.md", meta: { publisher: "Sylly", url: "https://opengameart.org/content/b" } },
  ])
);
accepts(
  "V7 does not fire across github.com, which hosts many publishers",
  checkPublisherConsistency([
    { rel: "a.md", meta: { publisher: "Alpha", url: "https://github.com/a/x" } },
    { rel: "b.md", meta: { publisher: "Beta", url: "https://github.com/b/y" } },
  ])
);

/* V6 -------------------------------------------------------------------- */
const goodReadme = [
  "[![Sources](https://img.shields.io/badge/sources-3-informational)](x)",
  "**[Browse 3 sources](x)**",
  "| **2D** | 2 | Sprites | [`catalog/2d/`](catalog/2d/) |",
  "| **Video** | 1 | Clips | [`catalog/video/`](catalog/video/) |",
].join("\n");
rejects(
  "V6 rejects a category count that drifted",
  checkCountTables({ "2d": 5, video: 1 }, [
    { name: "README.md", text: goodReadme, pathFragment: "catalog/CAT/" },
  ]),
  'lists 2 entries for "2d" but the catalog has 5'
);
rejects(
  "V6 rejects a stale sources badge",
  checkCountTables({ "2d": 2, video: 2 }, [
    { name: "README.md", text: goodReadme, pathFragment: "catalog/CAT/" },
  ]),
  "sources badge says 3 but the catalog has 4"
);
rejects(
  "V6 rejects a category missing from the table entirely",
  checkCountTables({ "2d": 2, video: 1, audio: 1 }, [
    { name: "README.md", text: goodReadme, pathFragment: "catalog/CAT/" },
  ]),
  'no category count row for "audio"'
);
accepts(
  "V6 accepts tables that match",
  checkCountTables({ "2d": 2, video: 1 }, [
    { name: "README.md", text: goodReadme, pathFragment: "catalog/CAT/" },
  ])
);
rejects(
  "V6 rejects a stale 'searches all N entries'",
  checkCountTables({ "2d": 2, video: 1 }, [
    { name: "README.md", text: `${goodReadme}\nThe site searches all 2 entries.`, pathFragment: "catalog/CAT/" },
  ]),
  '"searches all 2 entries" but the catalog has 3'
);

/* V11 ------------------------------------------------------------------- */
const readme = [
  "| ID | Name | License | Status |",
  "| [tiled](tiled.md) | Tiled | GPL-3.0 | active |",
  "| [kenney](kenney.md) | Kenney | CC0 | active |",
  "| [lpc](lpc.md) | LPC | varies (SA) | active |",
].join("\n");
rejects(
  "V11 reports a category README with entries but no catalog table",
  checkCategoryReadmeRows("tools", "# Tools\n\nNo table here.\n", [
    { rel: "catalog/tools/a.md", meta: { license: "MIT" } },
  ]),
  "has no catalog table"
);
accepts(
  "V11 ignores a comparison table that leads with the entry link",
  checkCategoryReadmeRows(
    "3d",
    [
      "| If you need | Take | License |",
      "| A default | [ambientcg](ambientcg.md) - seamless | **CC0** |",
      "",
      "| ID | Name | License | Commercial | Status |",
      "| [ambientcg](ambientcg.md) | ambientCG | CC0 | yes | active |",
    ].join("\n"),
    [{ rel: "catalog/3d/ambientcg.md", meta: { license: "CC0" } }]
  )
);
rejects(
  "V11 still catches drift in the listing when a link-first comparison table exists",
  checkCategoryReadmeRows(
    "3d",
    [
      "| If you need | Take | License |",
      "| A default | [ambientcg](ambientcg.md) - seamless | **CC0** |",
      "",
      "| ID | Name | License | Commercial | Status |",
      "| [ambientcg](ambientcg.md) | ambientCG | MIT | yes | active |",
    ].join("\n"),
    [{ rel: "catalog/3d/ambientcg.md", meta: { license: "CC0" } }]
  ),
  'does not carry its license "CC0"'
);
const v11Table = (commercial, status) =>
  ["| ID | Name | License | Commercial | Status |", `| [a](a.md) | A | CC0 | ${commercial} | ${status} |`].join("\n");
const v11Entry = (meta) => [{ rel: "catalog/3d/a.md", meta: { license: "CC0", commercial: true, status: "active", ...meta } }];
accepts("V11 accepts matching Commercial and Status cells (#342)", checkCategoryReadmeRows("3d", v11Table("yes*", "active"), v11Entry({})));
accepts("V11 accepts filter for a per-file commercial stance (#342)", checkCategoryReadmeRows("3d", v11Table("filter", "active"), v11Entry({ commercial: "varies" })));
accepts("V11 ignores a parenthetical on the Commercial cell (#342)", checkCategoryReadmeRows("3d", v11Table("no (platform terms)", "active"), v11Entry({ commercial: false })));
rejects("V11 rejects a Status cell that drifted (#342)", checkCategoryReadmeRows("3d", v11Table("yes", "active"), v11Entry({ status: "needs-review" })), 'says Status "active" but the entry has status: needs-review');
rejects("V11 rejects a Commercial cell that drifted (#342)", checkCategoryReadmeRows("3d", v11Table("yes", "active"), v11Entry({ commercial: "unknown" })), 'says Commercial "yes" but the entry has commercial: unknown');
accepts("V11 reads Status by column in a table without Commercial (#342)", checkCategoryReadmeRows("tools", "| ID | Name | License | Status |\n| [a](a.md) | A | CC0 | active |", v11Entry({})));

rejects(
  "V11 rejects a README row whose license contradicts the frontmatter",
  checkCategoryReadmeRows("tools", readme, [
    { rel: "catalog/tools/tiled.md", meta: { license: "GPL-2.0-or-later" } },
  ]),
  'does not carry its license "GPL-2.0-or-later"'
);
accepts(
  "V11 accepts a row that matches",
  checkCategoryReadmeRows("tools", readme, [
    { rel: "catalog/tools/kenney.md", meta: { license: "CC0" } },
  ])
);
accepts(
  "V11 keeps annotated cells legal, since the footnote carries a warning",
  checkCategoryReadmeRows("tools", readme, [
    { rel: "catalog/tools/lpc.md", meta: { license: "varies" } },
  ])
);
accepts(
  "V11 tolerates a trailing footnote marker",
  checkCategoryReadmeRows(
    "tools",
    [
      "| ID | Name | License | Status |",
      "| [a](a.md) | A | CC0* | active |",
      "| [b](b.md) | B | CC-BY? | active |",
    ].join("\n"),
    [
      { rel: "catalog/tools/a.md", meta: { license: "CC0" } },
      { rel: "catalog/tools/b.md", meta: { license: "CC-BY" } },
    ]
  )
);
accepts(
  "V11 ignores a comparison table that links an entry from a prose cell",
  checkCategoryReadmeRows(
    "tools",
    [
      "| If you want | Take | Over | Because |",
      "| A retro SFX fast | [jsfxr](jsfxr.md) | sfxr | Browser, no install |",
      "| ID | Name | License | Status |",
      "| [jsfxr](jsfxr.md) | jsfxr | Unlicense | active |",
    ].join("\n"),
    [{ rel: "catalog/tools/jsfxr.md", meta: { license: "Unlicense" } }]
  )
);
rejects(
  "V11 still catches the catalog row when a comparison table is present",
  checkCategoryReadmeRows(
    "tools",
    [
      "| If you want | Take | Over | Because |",
      "| A retro SFX fast | [jsfxr](jsfxr.md) | sfxr | Browser, no install |",
      "",
      "| ID | Name | License | Status |",
      "| [jsfxr](jsfxr.md) | jsfxr | public-domain | active |",
    ].join("\n"),
    [{ rel: "catalog/tools/jsfxr.md", meta: { license: "Unlicense" } }]
  ),
  'does not carry its license "Unlicense"'
);
rejects(
  "V11 checks every listing table, not only the first",
  checkCategoryReadmeRows(
    "tools",
    [
      "## Editors",
      "| ID | Name | License | Status |",
      "| [tiled](tiled.md) | Tiled | GPL-2.0-or-later | active |",
      "",
      "## Godot 4 add-ons",
      "| ID | Name | License | Status |",
      "| [godot-mod-loader](godot-mod-loader.md) | Godot Mod Loader | MIT | active |",
    ].join("\n"),
    [
      { rel: "catalog/tools/tiled.md", meta: { license: "GPL-2.0-or-later" } },
      { rel: "catalog/tools/godot-mod-loader.md", meta: { license: "CC0" } },
    ]
  ),
  'row for "godot-mod-loader" does not carry its license "CC0"'
);
accepts(
  "V11 stays quiet when the entry has no row (validate.mjs reports that)",
  checkCategoryReadmeRows("tools", readme, [
    { rel: "catalog/tools/absent.md", meta: { license: "MIT" } },
  ])
);

/* V12 ------------------------------------------------------------------- */
rejects(
  "V12 rejects an undocumented camera_perspective",
  checkTaxonomyValues("bad.md", { camera_perspective: "isometric" }),
  'camera_perspective "isometric" is not one of'
);
rejects(
  "V12 rejects a grid_dimensions that is not WxH",
  checkTaxonomyValues("bad.md", { grid_dimensions: "16px" }),
  "is not WxH in pixels"
);
rejects(
  "V12 rejects hardware_tags that is not a list",
  checkTaxonomyValues("bad.md", { hardware_tags: "steam_deck" }),
  "must be a list"
);
accepts(
  "V12 accepts the documented values",
  checkTaxonomyValues("ok.md", {
    camera_perspective: "isometric_3_4",
    grid_dimensions: "16x16",
    hardware_tags: ["steam_deck"],
  })
);
accepts("V12 stays quiet when the optional fields are absent", checkTaxonomyValues("ok.md", {}));

/* V13 ------------------------------------------------------------------- */
rejects(
  "V13 rejects a format spelled two ways across entries",
  checkValueSpellings([
    { rel: "a.md", meta: { formats: ["PNG", "glTF"] } },
    { rel: "b.md", meta: { formats: ["png"] } },
  ]),
  'formats spells one value several ways: "PNG" (a.md), "png" (b.md)'
);
rejects(
  "V13 rejects a subcategory that differs only by punctuation",
  checkValueSpellings([
    { rel: "a.md", meta: { subcategories: ["field-recordings"] } },
    { rel: "b.md", meta: { subcategories: ["field_recordings"] } },
  ]),
  "subcategories spells one value several ways"
);
rejects(
  "V13 rejects a singular beside its plural",
  checkValueSpellings([
    { rel: "a.md", meta: { subcategories: ["character"] } },
    { rel: "b.md", meta: { subcategories: ["characters"] } },
  ]),
  'subcategories spells one value several ways: "character" (a.md), "characters" (b.md)'
);
rejects(
  "V13 rejects a tag beside its plural",
  checkValueSpellings([
    { rel: "a.md", meta: { tags: ["button"] } },
    { rel: "b.md", meta: { tags: ["buttons"] } },
  ]),
  "tags spells one value several ways"
);
accepts(
  "V13 accepts one spelling used many times",
  checkValueSpellings([
    { rel: "a.md", meta: { formats: ["PNG"], subcategories: ["characters", "sfx"] } },
    { rel: "b.md", meta: { formats: ["PNG"], subcategories: ["characters", "glass"] } },
  ])
);

/* V14 ------------------------------------------------------------------- */
rejects(
  "V14 rejects an active entry with unknown attribution",
  checkActiveIsSettled("bad.md", { status: "active", license: "custom", commercial: true, attribution_required: "unknown" }),
  "is active but attribution_required is unknown"
);
rejects(
  "V14 rejects an active entry with an unknown license",
  checkActiveIsSettled("bad.md", { status: "active", license: "unknown", commercial: true, attribution_required: false }),
  "is active but license is unknown"
);
accepts(
  "V14 accepts unknowns on a needs-review entry",
  checkActiveIsSettled("ok.md", { status: "needs-review", license: "unknown", commercial: "unknown", attribution_required: "unknown" })
);
accepts(
  "V14 accepts a settled active entry",
  checkActiveIsSettled("ok.md", { status: "active", license: "MIT", commercial: true, attribution_required: false })
);

/* V15 ------------------------------------------------------------------- */
const stackEntries = new Map([
  ["catalog/2d/good.md", { id: "good", status: "active" }],
  ["catalog/2d/old.md", { id: "old", status: "deprecated" }],
]);
const stackText = (pick, meta = {}) =>
  `---\nid: ${meta.id || "s1"}\ntitle: T\ntask: A task.\nwalked: ${meta.walked || "2026-09-01"}\n---\n\nLead.\n\n${meta.section || "## Art"}\n\n${pick}\n`;
const goodPick = "- **Tiles:** [Good](../catalog/2d/good.md). Sixteen tiles.";
const oneStack = (text, rel = "stacks/s1.md") => checkStacks([{ rel, text }], stackEntries, ["MIT"], TODAY);
accepts("V15 accepts a good stack", oneStack(stackText(goodPick)));
rejects("V15 rejects a pick that is not an entry", oneStack(stackText("- **Tiles:** [Nope](../catalog/2d/nope.md). Why.")), 'stacks/s1.md:12: pick "../catalog/2d/nope.md" is not a catalog entry');
rejects("V15 rejects a deprecated pick", oneStack(stackText("- **Tiles:** [Old](../catalog/2d/old.md). Why.")), 'stacks/s1.md:12: pick "old" is deprecated');
rejects("V15 rejects a malformed pick line", oneStack(stackText("- Tiles: Good. Why.")), "stacks/s1.md:12: a pick line is");
rejects("V15 rejects an id that is not the filename", oneStack(stackText(goodPick), "stacks/other.md"), 'id "s1" does not match the filename');
rejects("V15 rejects a duplicate id", checkStacks([{ rel: "stacks/s1.md", text: stackText(goodPick) }, { rel: "stacks/s1.md", text: stackText(goodPick) }], stackEntries, [], TODAY), 'duplicate stack id "s1"');
rejects("V15 rejects a license in a why sentence", oneStack(stackText("- **Tiles:** [Good](../catalog/2d/good.md). A MIT pack.")), 'names a license ("MIT")');
rejects("V15 rejects a walked date in the future", oneStack(stackText(goodPick, { walked: "2099-01-01" })), "walked 2099-01-01 is in the future");
rejects("V15 rejects an unknown section", oneStack(stackText(goodPick, { section: "## Levels" })), 'section "Levels" is not one of');

/* V8: evidence dates are prose dates, and real ------------------------- */
const V8_META = { verified: "2026-09-01" };
accepts(
  "V8 ignores a date inside a link target",
  checkEvidenceDates("ok.md", V8_META, "\n## Evidence\n\n- [Notes](https://x.test/releases/2026-09-20-notes) (2026-09-01): \"CC0\"\n", TODAY)
);
accepts(
  "V8 ignores a date inside a bare URL",
  checkEvidenceDates("ok.md", V8_META, "\n## Evidence\n\n- Live page (2026-09-01): https://x.test/2099-01-01/post\n", TODAY)
);
rejects(
  "V8 still sees a bumped verified behind a URL date",
  checkEvidenceDates("bad.md", { verified: "2026-09-20" }, "\n## Evidence\n\n- Live page (2026-09-01): https://x.test/2026-09-20/\n", TODAY),
  "newer than its newest Evidence date 2026-09-01"
);
rejects(
  "V8 rejects an impossible Evidence date",
  checkEvidenceDates("bad.md", { verified: "2026-02-01" }, EV("2026-02-30"), TODAY),
  "2026-02-30 is not a real YYYY-MM-DD date"
);
eq(
  "evidenceDates reads prose dates only",
  evidenceDates("- [a](https://x/2020-01-01) (2026-01-02) and <https://y/2021-01-01> 2026-01-03").join(","),
  "2026-01-02,2026-01-03"
);

/* V16: url scheme ------------------------------------------------------ */
rejects("V16 rejects javascript:", checkEntryUrl("bad.md", { url: "javascript:alert(1)" }), "must be https://");
rejects("V16 rejects data:", checkEntryUrl("bad.md", { url: "data:text/html,<script>x</script>" }), "must be https://");
rejects("V16 rejects a relative url", checkEntryUrl("bad.md", { url: "/downloads" }), "is not an absolute URL");
accepts("V16 accepts https", checkEntryUrl("ok.md", { url: "https://kenney.nl/assets" }));
rejects("V16 rejects localhost", checkEntryUrl("bad.md", { url: "http://localhost:8080/x" }), "must be a public site");
rejects("V16 rejects an IPv4 literal", checkEntryUrl("bad.md", { url: "http://169.254.169.254/latest" }), "must be a public site");
rejects("V16 rejects an IPv6 literal", checkEntryUrl("bad.md", { url: "http://[::1]/" }), "must be a public site");
rejects("V16 rejects .local", checkEntryUrl("bad.md", { url: "https://nas.local/files" }), "must be a public site");
accepts("V16 accepts a digit-led host", checkEntryUrl("ok.md", { url: "https://3dtexel.com/" }));
accepts("V16 accepts http where a source has no https", checkEntryUrl("ok.md", { url: "http://www.makehumancommunity.org/" }));

/* V17: category sets --------------------------------------------------- */
accepts(
  "V17 accepts matching sets",
  checkCategorySets({ dirs: ["2d", "3d"], configured: ["3d", "2d"], formOptions: ["2d", "3d"] })
);
rejects(
  "V17 rejects a folder missing from config",
  checkCategorySets({ dirs: ["2d", "video"], configured: ["2d"], formOptions: null }),
  "catalog/video/ is not in site/config.json"
);
rejects(
  "V17 rejects a config category with no folder",
  checkCategorySets({ dirs: ["2d"], configured: ["2d", "vfx"], formOptions: null }),
  'category "vfx" has no catalog/vfx/ folder'
);
rejects(
  "V17 rejects an issue form missing a category",
  checkCategorySets({ dirs: ["2d", "video"], configured: ["2d", "video"], formOptions: ["2d"] }),
  'leave out "video"'
);

/* V18: markdown anchors ------------------------------------------------ */
const anchors = markdownAnchors(
  "# Top\n\n## Choosing a pixel tileset\n\n## Notes\n\n## Notes\n\n```\n## Not a heading\n```\n\n### Fonts & `OFL` [link](x.md)\n\n<a id=\"custom\"></a>\n"
);
eq("V18 slugs a heading", anchors.has("choosing-a-pixel-tileset"), true);
eq("V18 numbers a repeated heading", anchors.has("notes") && anchors.has("notes-1"), true);
eq("V18 skips fenced code", anchors.has("not-a-heading"), false);
eq("V18 drops punctuation and link syntax", anchors.has("fonts--ofl-link"), true);
eq("V18 reads explicit ids", anchors.has("custom"), true);
eq("V18 slugs a centered HTML heading", markdownAnchors('<h2 align="center"><a id="old"></a>Use the data</h2>').has("use-the-data"), true);

/* V13: -es and -ies plurals -------------------------------------------- */
const rec = (rel, subcategories) => ({ rel, meta: { subcategories } });
rejects(
  "V13 joins an -es plural to its singular",
  checkValueSpellings([rec("a.md", ["base-mesh"]), rec("b.md", ["base-meshes"])], ["subcategories"]),
  '"base-mesh" (a.md), "base-meshes" (b.md)'
);
rejects(
  "V13 joins an -ies plural to its singular",
  checkValueSpellings([rec("a.md", ["category"]), rec("b.md", ["categories"])], ["subcategories"]),
  "spells one value several ways"
);
accepts(
  "V13 does not strip -es from a word that is not a sibilant plural",
  checkValueSpellings([rec("a.md", ["shade"]), rec("b.md", ["shades"]), rec("c.md", ["shad"])], ["subcategories"]).filter((e) => e.includes('"shad"'))
);
accepts(
  "V13 leaves an -ies word alone when no singular is in use",
  checkValueSpellings([rec("a.md", ["movies"]), rec("b.md", ["movie"])], ["subcategories"]).filter((e) => e.includes("movy"))
);

/* V19: retired spellings ----------------------------------------------- */
const aliases = JSON.parse(fs.readFileSync(path.join(__dirname, "value-aliases.json"), "utf8"));
rejects("V19 rejects a retired subcategory", checkValueAliases("bad.md", { subcategories: ["tiles"] }, aliases), 'use "tileset"');
rejects("V19 rejects a retired format", checkValueAliases("bad.md", { formats: ["JPEG"] }, aliases), 'use "JPG"');
rejects("V19 rejects a license as a subcategory", checkValueAliases("bad.md", { subcategories: ["public-domain"] }, aliases), "a license, not a kind of content");
rejects("V19 rejects an internal review tag", checkValueAliases("bad.md", { tags: ["r04"] }, aliases), "internal review marker");
accepts("V19 lets a tag use a word retired only as a subcategory", checkValueAliases("ok.md", { tags: ["ir", "base-mesh"] }, aliases));
rejects("V19 rejects a tag that restates the license", checkValueAliases("bad.md", { tags: ["cc0"] }, aliases), 'tags must not carry "cc0"');
accepts("V19 keeps a tag that only mentions a license word", checkValueAliases("ok.md", { tags: ["license-plates", "mit-scratch"] }, aliases));

/* License families: every license in exactly one License-filter group ---- */
await section("License families: every license in exactly one License-filter group", async () => {
  const fams = Object.entries(vocab.families).filter(([k]) => !k.startsWith("_"));
  const homeless = Object.keys(vocab.licenses).filter((l) => fams.filter(([, f]) => f.licenses.includes(l)).length !== 1);
  accepts("every license value sits in exactly one family", homeless);
  const unknown = fams.flatMap(([, f]) => f.licenses).filter((l) => !(l in vocab.licenses));
  accepts("families name only license values the vocabulary has", unknown);
});

/* V22: maintenance ------------------------------------------------------ */
rejects("V22 rejects an unknown maintenance value", checkMaintenance("bad.md", { maintenance: "dead" }), 'maintenance "dead" is not one of archived | inactive');
accepts("V22 accepts archived", checkMaintenance("ok.md", { maintenance: "archived" }));
accepts("V22 leaves the field optional", checkMaintenance("ok.md", {}));
await section("block at line 773", async () => {
  const now = Date.parse("2026-09-26T00:00:00Z");
  const same = (label, actual, expected) => (actual === expected ? accepts(label, []) : accepts(label, [`got ${actual}, want ${expected}`]));
  same("an archived repo is archived", maintenanceFromRepo({ archived: true, pushed_at: "2026-09-01T00:00:00Z" }, now), "archived");
  same("no push in over three years is inactive", maintenanceFromRepo({ archived: false, pushed_at: "2023-01-01T00:00:00Z" }, now), "inactive");
  same("a recent push is neither", maintenanceFromRepo({ archived: false, pushed_at: "2025-01-01T00:00:00Z" }, now), null);
});

/* V23: engine fields ---------------------------------------------------- */
rejects("V23 rejects an unknown engine_lock", checkEngineFields("bad.md", { engine_lock: "unity" }), 'engine_lock "unity" is not one of unreal');
rejects("V23 rejects a malformed ue_versions", checkEngineFields("bad.md", { ue_versions: "UE5" }), 'ue_versions "UE5" is not X.Y, X.Y-X.Y or X.Y+');
rejects("V23 rejects a backwards range", checkEngineFields("bad.md", { ue_versions: "5.8-5.4" }), 'ue_versions "5.8-5.4" runs backwards');
accepts("V23 accepts a range", checkEngineFields("ok.md", { engine_lock: "unreal", ue_versions: "5.4-5.8" }));
accepts("V23 accepts an open range", checkEngineFields("ok.md", { ue_versions: "5.6+" }));
accepts("V23 accepts a single version", checkEngineFields("ok.md", { ue_versions: "5.8" }));
accepts("V23 compares minor versions numerically", checkEngineFields("ok.md", { ue_versions: "5.9-5.10" }));
accepts("V23 leaves both fields optional", checkEngineFields("ok.md", {}));
rejects("V23 rejects a GPL Unreal plugin", checkEngineFields("bad.md", { license: "GPL-3.0-only", formats: ["unreal-plugin"] }), "forbids combining the engine with GPL/LGPL code");
accepts("V23 allows a GPL standalone tool", checkEngineFields("ok.md", { license: "GPL-3.0-only", formats: ["desktop-app"] }));

/* V21: tag restating the publisher ------------------------------------- */
rejects("V21 rejects the publisher as a tag", checkTagsRestatePublisher("bad.md", { publisher: "Blender Studio", tags: ["blender-studio", "open-movie"] }), 'tag "blender-studio" restates publisher');
accepts("V21 allows another publisher's name as a tag", checkTagsRestatePublisher("ok.md", { publisher: "Envato", tags: ["kenney-style"] }));
accepts("V21 ignores an entry with no publisher", checkTagsRestatePublisher("ok.md", { tags: ["kenney"] }));

/* V20: closed format list ---------------------------------------------- */
const formatVocab = JSON.parse(fs.readFileSync(path.join(__dirname, "format-vocabulary.json"), "utf8"));
rejects("V20 rejects a format missing from the vocabulary", checkFormatVocabulary("bad.md", { formats: ["glTF KHR_draco"] }, formatVocab), 'formats "glTF KHR_draco" is not in site/format-vocabulary.json');
rejects("V20 is case-sensitive", checkFormatVocabulary("bad.md", { formats: ["png"] }, formatVocab), 'formats "png"');
accepts("V20 accepts listed formats", checkFormatVocabulary("ok.md", { formats: ["PNG", "glTF", "GLB"] }, formatVocab));
accepts(
  "V20 vocabulary lists every format a filter group names",
  Object.values(formatVocab.groups).flatMap((g) => g.formats).filter((f) => !formatVocab.formats.includes(f))
);
accepts(
  "V20 vocabulary carries no retired spelling",
  formatVocab.formats.filter((f) => Object.prototype.hasOwnProperty.call(aliases.formats, f))
);

/* V24: field types (#79) ------------------------------------------------ */
rejects("V24 rejects tags that parsed as text", checkFieldTypes("bad.md", { tags: "[a, b]   # note" }), "tags must be a list");
rejects("V24 rejects a subcategories string", checkFieldTypes("bad.md", { subcategories: "models" }), "subcategories must be a list");
rejects("V24 rejects a quoted boolean", checkFieldTypes("bad.md", { commercial: "true" }), "write commercial: true without quotes");
rejects("V24 rejects a quoted attribution_required", checkFieldTypes("bad.md", { attribution_required: "false" }), "write attribution_required: false without quotes");
rejects("V24 rejects an unknown commercial word", checkFieldTypes("bad.md", { commercial: "maybe" }), 'commercial "maybe" is not true|false|varies|unknown');
accepts("V24 accepts lists and booleans", checkFieldTypes("ok.md", { tags: ["a"], subcategories: ["b"], formats: ["PNG"], commercial: true, attribution_required: false }));
accepts("V24 accepts the literal words", checkFieldTypes("ok.md", { commercial: "varies", attribution_required: "unknown" }));
accepts("V24 leaves missing fields to the required check", checkFieldTypes("ok.md", {}));

/* V26: added date (#90) ------------------------------------------------- */
rejects("V26 rejects a non-date", checkAddedDate("bad.md", { added: "July" }, TODAY), 'added "July" is not a real YYYY-MM-DD date');
rejects("V26 rejects a future date", checkAddedDate("bad.md", { added: "2027-01-01" }, TODAY), "added 2027-01-01 is in the future");
accepts("V26 accepts a past date", checkAddedDate("ok.md", { added: "2026-07-19" }, TODAY));
accepts("V26 leaves a missing field to the required check", checkAddedDate("ok.md", {}, TODAY));

/* V25: heading matches name (#95) --------------------------------------- */
rejects("V25 rejects a heading that differs from name", checkTitleMatchesName("bad.md", { name: "KayKit (Kay Lousberg)" }, "\n# KayKit\n\nText"), 'heading "# KayKit" differs from name "KayKit (Kay Lousberg)"');
rejects("V25 rejects a body with no heading", checkTitleMatchesName("bad.md", { name: "X" }, "Just text"), "has no \"# X\" heading");
accepts("V25 accepts a matching heading", checkTitleMatchesName("ok.md", { name: "KayKit (Kay Lousberg)" }, "\n# KayKit (Kay Lousberg)\n\n## Notes"));
accepts("V25 ignores a missing name", checkTitleMatchesName("ok.md", {}, "# Anything"));

/* Thumbnails: the manifest, the files and the gate must agree ------------- */
import { checkPreviewField, checkThumbManifest } from "./checks.mjs";
await section("block at line 836", async () => {
  const okEntry = { id: "a", license: "CC0", status: "active", url: "https://a.itch.io/x" };
  const manifest = { thumbs: { a: { fetched: "2026-10-01", license: "CC0", hash: "h", width: 640, height: 400, source: "https://a.itch.io/x", image: "https://i/a.png" } } };
  accepts("thumbs manifest: file and record agree", checkThumbManifest(manifest, new Map([["a", okEntry]]), ["a.webp"]));
  accepts("thumbs manifest: nothing at all", checkThumbManifest(null, new Map([["a", okEntry]]), []));
  rejects("thumbs manifest: file without record", checkThumbManifest({ thumbs: {} }, new Map([["a", okEntry]]), ["a.webp"]), "site/public/thumbs/a.webp has no record in site/thumbs.json");
  rejects("thumbs manifest: record without file", checkThumbManifest(manifest, new Map([["a", okEntry]]), []), 'site/thumbs.json has "a" but site/public/thumbs/a.webp is missing');
  rejects("thumbs manifest: record for unknown entry", checkThumbManifest(manifest, new Map(), ["a.webp"]), 'site/thumbs.json has "a" but no catalog entry has that id');
  rejects("thumbs manifest: rejects a thumbnail whose entry is no longer eligible", checkThumbManifest(manifest, new Map([["a", { ...okEntry, license: "custom" }]]), ["a.webp"]), 'thumbnail for "a" must be removed: license custom is not in the preview allowlist (run node site/thumbs.mjs)');
  accepts("thumbs manifest: license drift between two allowed licenses is not an error", checkThumbManifest(manifest, new Map([["a", { ...okEntry, license: "MIT" }]]), ["a.webp"]));
  rejects("thumbs manifest: a moved url", checkThumbManifest(manifest, new Map([["a", { ...okEntry, url: "https://a.itch.io/y" }]]), ["a.webp"]), "was fetched from https://a.itch.io/x but the entry url is now https://a.itch.io/y");
  rejects("thumbs manifest: a pin added (#342)", checkThumbManifest(manifest, new Map([["a", { ...okEntry, preview: "https://i/b.png" }]]), ["a.webp"]), "is not the pinned preview https://i/b.png");
  const pinned = { thumbs: { a: { ...manifest.thumbs.a, pinned: true } } };
  accepts("thumbs manifest: a pin that matches (#342)", checkThumbManifest(pinned, new Map([["a", { ...okEntry, preview: "https://i/a.png" }]]), ["a.webp"]));
  rejects("thumbs manifest: a pin changed (#342)", checkThumbManifest(pinned, new Map([["a", { ...okEntry, preview: "https://i/c.png" }]]), ["a.webp"]), "is https://i/a.png but the entry pins https://i/c.png");
  rejects("thumbs manifest: a pin removed (#342)", checkThumbManifest(pinned, new Map([["a", okEntry]]), ["a.webp"]), "is a pinned preview the entry no longer sets");
  rejects("thumbs manifest: stray file", checkThumbManifest(manifest, new Map([["a", okEntry]]), ["a.webp", "notes.txt"]), "site/public/thumbs/notes.txt is not a <id>.webp thumbnail");
});
accepts("preview field: absent", checkPreviewField("ok.md", {}));
accepts("preview field: none", checkPreviewField("ok.md", { preview: "none" }));
accepts("preview field: https url", checkPreviewField("ok.md", { preview: "https://a/b.png" }));
rejects("preview field: http refused", checkPreviewField("bad.md", { preview: "http://a/b.png" }), 'bad.md preview must be "none" or an https:// image URL');
rejects("preview field: loopback refused", checkPreviewField("bad.md", { preview: "https://127.0.0.1/a.png" }), "bad.md preview must be an https:// image URL on a public host");
rejects("preview field: an unparseable https url is refused, not thrown", checkPreviewField("bad.md", { preview: "https://exa%zzmple.com/a.png" }), "bad.md preview must be an https:// image URL on a public host");
rejects("preview field: bad port refused", checkPreviewField("bad.md", { preview: "https://a.test:99999/x.png" }), "bad.md preview must be an https:// image URL on a public host");
rejects("preview field: an unclosed IPv6 bracket is refused, not thrown", checkPreviewField("bad.md", { preview: "https://[bad" }), "bad.md preview must be an https:// image URL on a public host");
rejects("preview field: credentials in the URL refused", checkPreviewField("bad.md", { preview: "https://u:p@a.example/b.png" }), "bad.md preview must be an https:// image URL on a public host");
rejects("preview field: word refused", checkPreviewField("bad.md", { preview: "yes" }), 'bad.md preview must be "none" or an https:// image URL');

/* V30: line endings ------------------------------------------------------ */
accepts("V30 accepts LF-only text", checkLineEndings("ok.md", "---\nid: a\n---\n\nBody\n"));
rejects("V30 rejects CRLF and names the first line", checkLineEndings("bad.md", "---\nid: a\r\n---\n"), "bad.md:2 has a CR line ending");
rejects("V30 rejects a lone CR", checkLineEndings("bad.md", "one\rtwo\n"), "bad.md:1 has a CR line ending");

/* repository files: binaries and symlinks (#229, symlinks) ---------------- */
accepts("repo files: text and allowed binaries pass", checkRepoFiles([{ rel: "catalog/2d/a.md" }, { rel: "site/public/fonts/x.woff2" }, { rel: "docs/images/readme/hero.png" }]));
rejects("repo files: a binary at any depth is refused", checkRepoFiles([{ rel: "catalog/2d/dist/pack.zip" }]), "binary asset file: catalog/2d/dist/pack.zip");
rejects("repo files: a binary in a dot folder is refused", checkRepoFiles([{ rel: ".github/foo.ZIP" }]), "binary asset file: .github/foo.ZIP");
rejects("repo files: a symlink is refused", checkRepoFiles([{ rel: "site/public/leak.txt", symlink: true }]), "symlink in the repository: site/public/leak.txt");
accepts("readme images: a shown picture passes", checkReadmeImages([{ rel: "docs/images/readme/hero.png" }], ['<img src="docs/images/readme/hero.png">']));
accepts("readme images: other folders are not its business", checkReadmeImages([{ rel: "site/public/thumbs/a.webp" }], [""]));
rejects("readme images: a picture nothing shows is refused", checkReadmeImages([{ rel: "docs/images/readme/old.png" }], ["docs/images/readme/old.png.webp docs/images/readme/hero.png"]), "docs/images/readme/old.png is shown by no Markdown file");
accepts("repo files: a dot in a folder name is not an extension", checkRepoFiles([{ rel: "docs/v1.png/README" }]));

/* V31: non-commercial entries quote the restriction ----------------------- */
accepts("V31 ignores commercial: true", checkNonCommercialEvidence("ok.md", { status: "active", commercial: true }, "## Evidence\n\n- Live page (2026-01-01): \"free\"\n"));
accepts("V31 ignores needs-review", checkNonCommercialEvidence("ok.md", { status: "needs-review", commercial: false }, "## Evidence\n\n- Live page (2026-01-01): \"free\"\n"));
accepts("V31 accepts a quoted restriction", checkNonCommercialEvidence("ok.md", { status: "active", commercial: false }, "## Evidence\n\n- Live About (2026-01-01): \"as long as you don't use these commercially\"\n"));
rejects("V31 rejects an unquoted restriction", checkNonCommercialEvidence("bad.md", { status: "active", commercial: false }, "## Evidence\n\n- Live page (2026-01-01): \"free download\"\n"), "bad.md is active with commercial: false but no Evidence line mentions the commercial restriction");

/* V1: per-entry basics (validate.mjs) --------------------------------------- */
await section("V1: per-entry basics (validate.mjs)", async () => {
  const good = {
    id: "foo", name: "Foo", url: "https://a.example/", category: "2d", subcategories: ["sprites"], license: "CC0",
    commercial: true, attribution_required: false, formats: ["PNG"], tags: ["pixel"], added: "2026-01-01",
    verified: "2026-02-01", status: "active",
  };
  const ev = "## Evidence\n\n- License page (2026-02-01): \"CC0\"\n";
  const ctx = { stem: "foo", dirName: "2d", categories: new Set(["2d", "3d"]), readmeText: "| [Foo](foo.md) |", today: "2026-03-01" };
  const basics = (meta, over = {}, body = ev) => checkEntryBasics("catalog/2d/foo.md", { ...good, ...meta }, body, { ...ctx, ...over });
  accepts("V1 accepts a complete entry", basics({}));
  rejects("V1 rejects a missing required key", basics({ tags: [] }), "missing/empty: tags");
  rejects("V1 rejects whitespace as empty", basics({ name: "  " }), "missing/empty: name");
  rejects("V1 rejects an id that is not the filename", basics({ id: "bar" }), 'id "bar" does not match filename');
  rejects("V1 rejects an id that is not kebab-case", basics({ id: "Foo_Bar" }, { stem: "Foo_Bar", readmeText: "(Foo_Bar.md)" }), "must be short kebab-case");
  rejects("V1 rejects a category that is not the directory", basics({ category: "3d" }), 'category "3d" does not match directory');
  rejects("V1 rejects an unknown category", basics({ category: "music" }, { dirName: "music" }), 'category "music" is not a catalog/ directory');
  rejects("V1 rejects a capitalized status", basics({ status: "Active" }), 'status "Active" is not one of active|needs-review|per-item|deprecated');
  rejects("V1 rejects an unknown status", basics({ status: "retired" }), 'status "retired" is not');
  rejects("V1 rejects a credit requirement with no credit line", basics({ attribution_required: true }), "attribution_required true needs attribution_string");
  rejects("V1 rejects a blank credit line", basics({ attribution_required: true, attribution_string: "   " }), "needs attribution_string");
  accepts("V1 accepts a credit requirement with a credit line", basics({ attribution_required: true, attribution_string: "Foo by Bar" }));
  rejects("V1 rejects an impossible verified date", basics({ verified: "2026-02-30" }), 'verified "2026-02-30" is not a real YYYY-MM-DD date');
  rejects("V1 rejects a verified date in the future", basics({ verified: "2026-03-02" }), "verified 2026-03-02 is in the future");
  accepts("V1 accepts verified on the latest allowed day", basics({ verified: "2026-03-01" }));
  rejects("V1 rejects an active entry without Evidence", basics({}, {}, "No evidence here.\n"), "active entry missing ## Evidence");
  rejects("V1 rejects active Evidence with no date", basics({}, {}, "## Evidence\n\n- License page: \"CC0\"\n"), "active Evidence section has no YYYY-MM-DD date");
  accepts("V1 accepts a needs-review entry without Evidence", basics({ status: "needs-review" }, {}, "Pending.\n"));
  rejects("V1 rejects an entry missing from its README", basics({}, { readmeText: "| [Other](other.md) |" }), "not listed in category README.md");
  rejects("V1 rejects a missing category README", basics({}, { readmeText: null }), "category README.md missing");
  accepts("V1 featured ids that resolve", checkFeatured(["foo", { id: "bar", need: "x" }], new Set(["foo", "bar"])));
  rejects("V1 featured id that does not resolve", checkFeatured([{ id: "nope" }], new Set(["foo"])), 'featured id "nope" does not resolve');
  rejects("V1 featured item without an id", checkFeatured([{ need: "x" }], new Set(["foo"])), 'featured id "undefined" does not resolve');
});

/* V11: comparison tables with a License column ------------------------------ */
await section("V11: comparison tables with a License column", async () => {
  const metas = new Map([
    ["catalog/3d/ambientcg.md", { license: "CC0" }],
    ["catalog/environment/poly-haven.md", { license: "CC0" }],
    ["catalog/characters/rocketbox.md", { license: "MIT" }],
    ["catalog/3d/sharetextures.md", { license: "custom" }],
    ["catalog/3d/ccby.md", { license: "CC-BY" }],
  ]);
  const table = (rows) => ["| If you need | Take | License |", "| --- | --- | --- |", ...rows].join("\n");
  accepts("V11 accepts matching comparison rows, bold and notes included", checkComparisonLicenses("3d", table([
    "| A | [ambientcg](ambientcg.md): materials | **CC0** |",
    "| B | [poly-haven](../environment/poly-haven.md) | **CC0** exports |",
    "| C | [rb](../characters/rocketbox.md) | MIT, keep the notice |",
    "| D | [st](sharetextures.md) | custom |",
  ]), metas));
  rejects("V11 rejects a comparison row with a different license", checkComparisonLicenses("3d", table(["| A | [st](sharetextures.md) | **CC0** |"]), metas), 'comparison row says "CC0" but catalog/3d/sharetextures.md has license "custom"');
  rejects("V11 a longer license does not pass for a shorter one", checkComparisonLicenses("3d", table(["| A | [x](ccby.md) | CC-BY-4.0 |"]), metas), 'has license "CC-BY"');
  accepts("V11 ignores links right of the License column", checkComparisonLicenses("3d", ["| Take | License | Notes |", "| --- | --- | --- |", "| [a](ambientcg.md) | CC0 | see [st](sharetextures.md) |"].join("\n"), metas));
  accepts("V11 ignores tables without a License column", checkComparisonLicenses("3d", ["| Take | Notes |", "| --- | --- |", "| [st](sharetextures.md) | CC0 |"].join("\n"), metas));
  accepts("V11 leaves the ID listing to checkCategoryReadmeRows", checkComparisonLicenses("3d", ["| ID | License |", "| --- | --- |", "| [st](sharetextures.md) | CC0 |"].join("\n"), metas));
});

/* V34: preview allowlist agrees with the vocabulary ------------------------ */
accepts("V34 the real allowlist matches the real vocabulary", checkPreviewVocabulary(vocab));
rejects("V34 rejects an allowlisted license missing from the vocabulary", checkPreviewVocabulary({ licenses: {} }, ["CC-BY-SA-4.0"], () => true), '"CC-BY-SA-4.0", which is not in site/license-vocabulary.json');
rejects("V34 rejects a required license the caption would not credit", checkPreviewVocabulary({ licenses: { "OGA-BY-3.0": { attribution: "required" } } }, ["OGA-BY-3.0"], () => false), "would lack the creator credit");
rejects("V34 rejects a credit on a license that does not ask for one", checkPreviewVocabulary({ licenses: { MIT: { attribution: "notice" } } }, ["MIT"], () => true), "carry a credit the license does not ask for");

/* V38: a waived credit on a BY license is quoted --------------------------- */
await section("V38: a waived credit on a BY license is quoted", async () => {
  const v = { licenses: { "CC-BY-4.0": { attribution: "required" }, MIT: { attribution: "notice" } } };
  const meta = { license: "CC-BY-4.0", attribution_required: false };
  accepts("V38 accepts a dated waiver quote", checkAttributionWaiver("ok.md", meta, "## Evidence\n\n- Page (2026-11-03): \"You do NOT have to credit me.\"\n", v));
  accepts("V38 ignores required credit", checkAttributionWaiver("ok.md", { ...meta, attribution_required: true }, "", v));
  accepts("V38 ignores a license that does not require credit", checkAttributionWaiver("ok.md", { license: "MIT", attribution_required: false }, "", v));
  rejects("V38 rejects a waiver stated only in Notes", checkAttributionWaiver("bad.md", meta, "## Notes\n\n- Attribution waived\n\n## Evidence\n\n- Page (2026-08-24): \"CC BY 4.0\"\n", v), "quote the rights holder's waiver");
  rejects("V38 rejects an undated waiver line", checkAttributionWaiver("bad.md", meta, "## Evidence\n\n- Page: \"credit is optional\"\n", v), "quote the rights holder's waiver");
  rejects("V38 rejects a dated quote that requires credit", checkAttributionWaiver("bad.md", meta, "## Evidence\n\n- Live page (2026-11-01): \"Credit is required and may not be removed from the game\"\n", v), "quote the rights holder's waiver");
});

/* V37: AI-generated content stays tagged and listed ------------------------ */
accepts("V37 accepts a tagged entry", checkAiTag("ok.md", { tags: ["ai-generated"] }, "Some sounds are AI-generated."));
accepts("V37 ignores a denial", checkAiTag("ok.md", { tags: [] }, "itch metadata: No generative AI was used. The audio is not AI-generated."));
accepts("V37 ignores a negated subject", checkAiTag("ok.md", { tags: [] }, "No library sounds are AI-generated."));
accepts("V37 ignores a mention that is not a claim", checkAiTag("ok.md", { tags: [] }, "Built for AI-generated pixel art that is off-grid."));
rejects("V37 rejects an untagged claim", checkAiTag("bad.md", { tags: ["loops"] }, "- Some library sounds are AI-generated and labeled."), "has no ai-generated tag");
rejects("V37 rejects a claim followed by unrelated negation", checkAiTag("bad.md", { tags: [] }, "Some sounds are AI-generated and there is no list of which ones."), "has no ai-generated tag");
rejects("V37 rejects a partly-AI claim", checkAiTag("bad.md", {}, "The pack is partly AI-generated."), "has no ai-generated tag");
accepts("V37 accepts a guide that links every tagged entry", checkAiGuide("- [S](../catalog/audio/s.md)", ["catalog/audio/s.md"]));
rejects("V37 rejects a guide missing a tagged entry", checkAiGuide("nothing", ["catalog/audio/s.md"]), "does not link catalog/audio/s.md");

/* V36: limits is one short plain line ------------------------------------- */
accepts("V36 accepts a short plain line", checkLimits("ok.md", { limits: "Tree packs are Unreal-only; no standalone redistribution" }));
accepts("V36 ignores a missing field", checkLimits("ok.md", {}));
rejects("V36 rejects a non-string", checkLimits("bad.md", { limits: true }), "must be a quoted line of text");
rejects("V36 rejects a long line", checkLimits("bad.md", { limits: "x".repeat(121) }), "over 120");
rejects("V36 rejects markdown", checkLimits("bad.md", { limits: "See [the notes](x) for more" }), "plain text");
rejects("V36 rejects a closing full stop", checkLimits("bad.md", { limits: "Unreal-only in practice." }), "ends with punctuation");
rejects("V36 rejects a near-empty line", checkLimits("bad.md", { limits: "no" }), "too short");

/* V35: credit-line placeholders use {name} ---------------------------------- */
accepts("V35 accepts {field} placeholders", checkCreditPlaceholders("ok.md", { attribution_string: '"{title}" by Kevin MacLeod ({MM/YYYY})' }));
accepts("V35 accepts an address in angle brackets", checkCreditPlaceholders("ok.md", { attribution_string: "EzSpriteSheet <z64.me>" }));
accepts("V35 ignores a missing line", checkCreditPlaceholders("ok.md", {}));
rejects("V35 rejects square brackets", checkCreditPlaceholders("bad.md", { attribution_string: "[Font name] by X" }), 'marks "[Font name]" with square brackets');
rejects("V35 rejects angle-bracket fields", checkCreditPlaceholders("bad.md", { attribution_string: "@fontsource/<family>" }), "angle brackets");
rejects("V35 rejects a bare date pattern", checkCreditPlaceholders("bad.md", { attribution_string: "Data MM/YYYY" }), "a date pattern");
rejects("V35 rejects a parenthesized description", checkCreditPlaceholders("bad.md", { attribution_string: "By X (sound page URL)" }), "a parenthesized description");
rejects("V35 rejects an unmatched brace", checkCreditPlaceholders("bad.md", { attribution_string: "By {artist" }), "unmatched or nested brace");

/* V33: no unknown frontmatter keys ------------------------------------------ */
accepts("V33 accepts the documented keys", checkKnownKeys("ok.md", { id: "a", engine_lock: "unreal", attribution_string: "x", preview: "none" }));
rejects("V33 rejects a hyphenated key and names the real one", checkKnownKeys("bad.md", { "engine-lock": "unreal" }), 'unknown frontmatter key "engine-lock" (did you mean "engine_lock"?)');
rejects("V33 rejects a misspelled key and names the real one", checkKnownKeys("bad.md", { attribution_strng: "x" }), 'did you mean "attribution_string"?');
rejects("V33 rejects an unrelated key without a guess", checkKnownKeys("bad.md", { color: "red" }), 'unknown frontmatter key "color"; the allowed keys');
eq("V33 closestKnownKey normalizes case and hyphens", closestKnownKey("License-SPDX"), "license_spdx");
eq("V33 closestKnownKey gives up on distant words", closestKnownKey("zzzzzz"), null);

/* V32: the license guide covers the vocabulary ---------------------------- */
accepts("V32 accepts a guide naming every value", checkLicenseGuide({ licenses: { MIT: {}, "CC-BY": {} } }, "| **MIT** | yes |\n| **CC-BY** | yes |"));
rejects("V32 rejects a missing value", checkLicenseGuide({ licenses: { MIT: {}, ISC: {} } }, "| **MIT** | yes |"), 'does not mention the license value "ISC"');
rejects("V32 a longer value does not count for its prefix", checkLicenseGuide({ licenses: { "CC-BY": {} } }, "| **CC-BY-4.0** | yes |"), 'does not mention the license value "CC-BY"');

/* validate's file-level checks, moved here to be tested (#224) ----------- */
await section("validate's file-level checks, moved here to be tested (#224)", async () => {
  const { parseFrontmatter } = await import("./lib/frontmatter.mjs");
  const { EXTERNAL_SCHEME_RE, ANY_SCHEME_RE } = await import("./lib/shared.mjs");
  const { markdownAnchors: anchors } = await import("./checks.mjs");
  eq("emoji: the (c), (r) and tm signs are not emoji", hasEmoji("© ® ™"), false);
  eq("emoji: an emoji is", hasEmoji("ship it \u{1F680}"), true);
  const good = "---\nid: a\n---\n\nBody\twith a tab\n";
  accepts("entry text: clean text with a tab", checkEntryText("ok.md", good, parseFrontmatter(good)));
  const bell = "---\nid: a\n---\n\nRing\u0007\n";
  rejects("entry text: a control character names its line", checkEntryText("bad.md", bell, parseFrontmatter(bell)), "bad.md:5 contains a control character");
  rejects("entry text: emoji", checkEntryText("bad.md", "---\nid: a\n---\n\u{1F680}\n", {}), "bad.md contains emoji");
  rejects("entry text: no frontmatter", checkEntryText("bad.md", "# Just a heading\n", null), "bad.md missing frontmatter");
  accepts("entry count: matches", checkEntryCount(3, 3));
  rejects("entry count: differs", checkEntryCount(4, 3), "entry count 4 !== 3");
  rejects("entry count: not configured", checkEntryCount(4, undefined), "expectedEntryCount must be a positive integer");
  rejects("repo files: a pack in a category folder", checkRepoFiles([{ rel: "catalog/2d/pack.zip" }]), "binary asset file: catalog/2d/pack.zip");
  accepts("repo files: a committed thumbnail", checkRepoFiles([{ rel: "site/public/thumbs/a.webp" }]));

  // An injected filesystem: repo root /r, a README with one heading.
  const root = path.resolve("/r");
  const files = new Map([
    [path.join(root, "README.md"), "# Café\n\n## Getting started\n"],
    [path.join(root, "docs", "x.md"), "# X\n"],
  ]);
  const target = (abs) => {
    // Case-insensitive lookup, as on Windows and macOS; `real` keeps the true case.
    const hit = [...files.keys(), path.join(root, "docs")].find((k) => k.toLowerCase() === abs.toLowerCase());
    return { exists: Boolean(hit), real: hit || null, isFile: Boolean(hit && files.has(hit)) };
  };
  const ctx = { root, realRoot: root, target, anchorsOf: (abs) => anchors(files.get(abs) || ""), relOf: (abs) => path.relative(root, abs).split(path.sep).join("/"), external: EXTERNAL_SCHEME_RE, anyScheme: ANY_SCHEME_RE };
  const links = (md) => checkMarkdownLinks(path.join(root, "page.md"), md, ctx);
  accepts("links: an existing file", links("[a](docs/x.md)"));
  rejects("links: a missing file", links("[a](missing.md)"), "page.md broken link: missing.md");
  accepts("links: a heading anchor", links("[a](README.md#getting-started)"));
  rejects("links: no such heading", links("[a](README.md#no-such)"), "broken anchor: README.md#no-such");
  accepts("links: an encoded anchor decodes", links("[a](README.md#Caf%C3%A9)"));
  rejects("links: a malformed escape fails the lookup, not the run", links("[a](README.md#%E0%A4)"), "broken anchor");
  accepts("links: angle brackets", links("[a](<docs/x.md>)"));
  accepts("links: a title is not part of the href", links('[a](docs/x.md "The title")'));
  rejects("links: wrong case", links("[a](DOCS/x.md)"), "case differs on disk");
  accepts("links: external links are not checked", links("[a](https://example.com/nope)"));
  accepts("links: HTML href, src and srcset", links('<a href="docs/x.md"><picture><source srcset="docs/x.md 1x, docs/x.md 2x"><img src="docs/x.md"></picture></a>'));
  rejects("links: a missing HTML image", links('<img alt="x" src="missing.webp">'), "broken link: missing.webp");
  rejects("links: a missing srcset image", links('<source media="(max-width: 600px)" srcset="docs/x.md 1x, missing.webp 2x">'), "broken link: missing.webp");
  rejects("links: a missing HTML anchor", links('<a href="README.md#no-such">x</a>'), "broken anchor: README.md#no-such");
  accepts("links: HTML inside code is not a link", links('`<img src="missing.webp">`\n\n```html\n<a href="missing.md">x</a>\n```\n'));
  rejects("links: other schemes are refused", links("[a](javascript:alert(1))"), 'unsupported scheme "javascript:"');

  eq("form options: no category dropdown", categoryFormOptions("body:\n  - type: input\n    id: name\n").join(), "");
  eq("form options: quoted options", categoryFormOptions('  - type: dropdown\n    id: category\n    attributes:\n      options:\n        - "2d"\n        - \'3d\'\n').join(), "2d,3d");
  eq("form options: stop at the next key", categoryFormOptions("    id: category\n    attributes:\n      options:\n        - 2d\n        - audio\n    validations:\n      required: true\n").join(), "2d,audio");
});

/* ----------------------------------------------------------------------- */
if (failures.length) {
  console.error(`checks.test failed (${failures.length}):`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`checks.test ok: ${passed} assertions across ${checksSeen.size} checks${ONLY ? ` (sections matching "${ONLY}")` : ""}`);
