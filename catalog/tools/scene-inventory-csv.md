---
id: scene-inventory-csv
name: Scene Inventory CSV
url: https://github.com/kokusaitomita-blip/scene-inventory-csv
category: tools
subcategories: [blender-addon, pipeline]
license: GPL-3.0-or-later
license_spdx: GPL-3.0-or-later
commercial: true
attribution_required: false
formats: [Blend, CSV]
tags: [blender, csv-export, scene-management]
added: 2026-12-22
verified: 2026-12-19
status: needs-review
license_url: https://github.com/kokusaitomita-blip/scene-inventory-csv/blob/main/LICENSE
---

# Scene Inventory CSV

Scene Inventory CSV (version 0.1.0) is a free Blender 4.2 LTS add-on. Via File > Export > Scene Inventory (CSV + Markdown), it writes, for each object in the current scene: name, type, collections, visibility, source-mesh vertices/polygons/triangles, material slots, modifiers, and parent, to CSV plus Markdown.

## Notes

- License: GPL-3.0-or-later per the repository LICENSE file. Commercial use is allowed under GPL terms, with no separate credit requirement beyond GPL.
- Limits: Modifiers are NOT applied and Geometry Nodes are NOT evaluated; it inventories source datablocks, does not measure the exported/evaluated model, and does not check platform limits.
- Disclosure: Created with AI assistance under human direction; automated tests run headless on Blender 4.2.3 LTS plus a human GUI check.
- Review: This entry awaits maintainer review and live-site licence re-read at submission time.

## Evidence

- 2026-12-19 | LICENSE: The LICENSE file states GPL-3.0-or-later (verified 2026-12-19; https://github.com/kokusaitomita-blip/scene-inventory-csv/blob/main/LICENSE).
- 2026-12-19 | Blender Extensions: Approved on Blender Extensions on 2026-12-19.

## Related

- [Blender](blender.md)
