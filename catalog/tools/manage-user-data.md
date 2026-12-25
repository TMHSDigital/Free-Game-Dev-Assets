---
id: manage-user-data
name: Manage User Data
url: https://github.com/Lost-Rabbit-Digital/lrd_user_data
license_url: https://github.com/Lost-Rabbit-Digital/lrd_user_data/blob/v2.14.0/LICENSE
publisher: Lost Rabbit Digital
category: tools
subcategories: [godot]
license: MIT
license_spdx: MIT
commercial: true
attribution_required: false
formats: []
delivery: [godot-addon]
tags: [editor]
added: 2026-12-12
verified: 2026-12-12
status: needs-review
---

# Manage User Data

Godot 4.3+ editor plugin for browsing and deleting a project's `user://` folder without leaving the editor. A toolbar button opens a checkbox tree with file sizes, search, type filters (JSON, caches, save backups and temp files, test-runner data, logs), sorting and an optional auto-refresh, beside a read-only preview of JSON, text, binary and images. It deletes only rows that are checked and visible, after a confirmation, and never touches anything outside `user://`. It can zip the selection for a bug report and restore such a zip, and can optionally clean chosen paths every time you press Play.

## Notes

- Self-submission: listed by the publisher, Lost Rabbit Digital
- Review: a maintainer re-read of the licence, as required for a self-submission
- Editor-only: it acts on the `user://` folder of the project open in the editor and adds nothing to an exported game
- Deletion is permanent; the README says it "cannot be undone"
- Clean on Play is off by default
- The plugin's help window has buttons that open the publisher's website, Discord, GitHub repository, itch.io page and a Steam store page for the publisher's game
- Also listed on the Godot Asset Library (asset 4811, per the README badge)
- The repository was renamed from `manage_user_data_plugin`; the old URL redirects (v2.14.0 release notes)
- Latest release v2.14.0 (2026-12-12 UTC), with a `Manage-User-Data-v2.14.0.zip` asset; last commit 2026-12-12 at the time of checking

## Evidence

- [`LICENSE`](https://github.com/Lost-Rabbit-Digital/lrd_user_data/blob/v2.14.0/LICENSE) at tag `v2.14.0` (2026-12-12): "MIT License", "Copyright (c) 2026 Lost Rabbit Digital LLC"
- README at tag `v2.14.0` (2026-12-12): "Requires Godot 4.3+", "MIT License"
- `addons/manage_user_data/plugin.cfg` at tag `v2.14.0` (2026-12-12): `min_godot_version="4.3"`

## Related

- [pixelrope](pixelrope.md)
- [rabbit-developer-console](rabbit-developer-console.md)
