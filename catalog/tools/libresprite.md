---
id: libresprite
name: LibreSprite
url: https://github.com/LibreSprite/LibreSprite
publisher: LibreSprite
category: tools
subcategories: [pixel]
license: GPL-2.0-only
license_spdx: GPL-2.0-only
commercial: true
attribution_required: false
formats: [ASE, PNG, GIF]
tags: [editor]
added: 2026-08-24
verified: 2026-12-26
status: active
---

# LibreSprite

Animated sprite editor forked from the last GPLv2 commit of Aseprite. This is the Aseprite-compatible FOSS path when you want `.ase` workflows without Aseprite's proprietary license. The program is GPL-2.0. The GitHub description and LICENSE.txt do not include an explicit "your sprites are yours" sentence; GPL on an editor does not copyleft PNGs you paint, but imported third-party sheets keep their own licenses.

## Notes

- GitHub: "Fork of the last GPLv2 commit of Aseprite". Feature set is frozen relative to modern Aseprite (no Aseprite 1.3+ extras)
- Project site `libresprite.github.io` returned an empty document on 2026-08-24. License evidence is `LICENSE.txt` in the repo
- Keep GPL-2.0 obligations if you redistribute a modified LibreSprite binary. Shipping sprite sheets you drew is not distributing LibreSprite
- Pixelorama is MIT and Godot-native if you do not need `.ase` compatibility
- Recorded under the catalog convention (CONTRIBUTING, #95): a project that names a GPL version without saying "only" or "or later" is recorded as `-only`. The repository ships the stock GPLv2 text, whose own "How to Apply" appendix mentions "any later version"; that is boilerplate, not an election by the project.

## Evidence

- Live GitHub description (2026-08-24): "Fork of the last GPLv2 commit of Aseprite"
- Live `LICENSE.txt` (2026-08-24): "GNU GENERAL PUBLIC LICENSE Version 2, June 1991"
- Re-read [repository and its license](https://github.com/LibreSprite/LibreSprite) (2026-12-26): "distributed under the GNU General Public License Version 2"; "GNU GENERAL PUBLIC LICENSE Version 2, June 1991"

## Related

- [pixelorama](pixelorama.md)
- [krita](krita.md)
- [gimp](gimp.md)
- [jsfxr](jsfxr.md)
