---
id: scene-inventory-csv
name: Scene Inventory CSV
url: https://github.com/kokusaitomita-blip/scene-inventory-csv
category: tools
subcategories: [blender-addon, pipeline]
license_url: https://github.com/kokusaitomita-blip/scene-inventory-csv/blob/main/README.md
license: GPL-3.0-or-later
license_spdx: GPL-3.0-or-later
commercial: true
attribution_required: false
formats: [CSV]
delivery: [blender-extension]
tags: [blender]
added: 2026-12-21
verified: 2026-12-25
status: needs-review
---

# Scene Inventory CSV

Scene Inventory CSV (version 0.1.0) is a free Blender 4.2 LTS add-on. Via File > Export > Scene Inventory (CSV + Markdown), it writes, for each object in the current scene: name, type, collections, visibility, source-mesh vertices/polygons/triangles, material slots, modifiers, and parent, to CSV plus Markdown.

## Notes

- Self-submission: listed by the publisher
- License: the add-on's code is GPL-3.0-or-later, as the README and the Blender Extensions page state; the LICENSE file holds the GPL version 3 text. The CSV and Markdown files it writes describe your own scene.
- Limits: Modifiers are NOT applied and Geometry Nodes are NOT evaluated; it inventories source datablocks, does not measure the exported/evaluated model, and does not check platform limits.
- Disclosure: Created with AI assistance under human direction; automated tests run headless on Blender 4.2.3 LTS plus a human GUI check.
- Review: a maintainer sign-off on the licence, as required for a self-submission.

## Evidence

- GitHub [README](https://github.com/kokusaitomita-blip/scene-inventory-csv/blob/main/README.md) (2026-12-25): "The code and text were written with AI assistance under human direction and verified by an automated test suite run headless in Blender 4.2.3 LTS. GPL-3.0-or-later."
- GitHub [LICENSE](https://github.com/kokusaitomita-blip/scene-inventory-csv/blob/main/LICENSE) (2026-12-25): "GNU GENERAL PUBLIC LICENSE Version 3, 29 June 2007"
- [Blender Extensions page](https://extensions.blender.org/add-ons/scene-inventory-csv/) (2026-12-25): License field "GNU General Public License v3.0 or later"

## Related

- [Blender](blender.md)
