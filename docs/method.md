# How each license is read

Most lists of free game assets say "free" and link out. This catalog does something narrower and slower: for every source, someone opened the page where the license is stated, quoted the words that matter, and wrote down the date they read them.

## What an entry records

- **What the license says.** The `license` field holds a value from a closed vocabulary, mapped to its SPDX identifier where one exists. `commercial` and `attribution_required` say whether a commercial game may use it and whether it must credit the author: `commercial` as `true`, `false`, `unknown` or `varies`, and `attribution_required` as `true`, `false` or `unknown`.
- **Where it says it.** The Evidence section quotes the license text and links the page it came from. When that page is not the source's own page (a terms page, a LICENSE file, a FAQ), `license_url` names it, and the entry page shows it as "License text".
- **When it was read.** Every Evidence quote carries a date, and `verified` is the date of the newest one. The validator refuses a `verified` date that no Evidence line backs, so a date cannot be bumped without a fresh quote.

## What "unsure" looks like

An entry never guesses. If the source does not say plainly, the field says `unknown` and the entry's status is `needs-review`, with a "Review" line naming the open question. An aggregator whose license is set per file is `per-item`, with a line saying how to read each file's license on that site. Those statuses are shown on every card, and a filter can hide them.

## How it stays current

- A weekly link check reports sources whose pages moved, died or changed hosts, and license pages that no longer load.
- A monthly re-verify batch lists the entries whose license was read longest ago, so the oldest readings are re-read first. The [freshness page](https://tmhsdigital.github.io/Free-Game-Dev-Assets/freshness/) shows how old each reading is.
- Every review pass, and every correction it made, is written up in the [changelog](review-ledger.md).

## What the validator checks

`node site/validate.mjs` runs on every push and fails the build rather than publish a broken
catalog. Among other things, it checks that:

- a `verified` date is never newer than the newest date in the entry's own Evidence, so nobody can
  bump a date without a fresh quote to back it
- every `license` value comes from the documented vocabulary, and its SPDX identifier agrees with it
- an attribution license marked "no attribution" states the publisher's waiver
- category indexes, counts and the README badge match the catalog
- no third-party asset files are committed; the only publisher images are resized previews in
  `site/public/thumbs/` and `docs/images/readme/`, and each thumbnail must pass the preview license gate

The checks are tested against known-bad fixtures in [`site/checks.test.mjs`](../site/checks.test.mjs).

## What it is not

The catalog is a reading of each license, not legal advice, and it links to sources rather than hosting any files. Licenses change: re-check the live page before you ship, and if a reading is wrong, the [correction form](https://github.com/TMHSDigital/Free-Game-Dev-Assets/issues/new/choose) is the fastest way to fix it for everyone.
