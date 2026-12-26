---
id: pixelfx
name: pixelfx
url: https://github.com/patch-gg/pixelfx
license_url: https://github.com/patch-gg/pixelfx/blob/main/LICENSE
publisher: Patch
category: shaders-vfx
subcategories: [2d-vfx, particles]
license: MIT
license_spdx: MIT
commercial: true
attribution_required: false
formats: [JavaScript, PNG, JSON]
delivery: [library]
tags: [pixel, spritesheet, animated, combat]
added: 2026-12-26
verified: 2026-12-26
status: needs-review
---

# pixelfx

Library of 244 pixel-art effects and animations, each one a small piece of JavaScript: fire, explosions, magic, weather, UI, pickups and more, including attacks acted out by a character. Browser games can run the code directly, with no dependencies. For other engines, a Node command renders any effect, or the whole library, to a transparent PNG sprite sheet with Aseprite-style JSON. Effects can be recolored with a palette, and a [live gallery](https://patch-gg.github.io/pixelfx/) shows them all.

## Notes

- MIT: keep the license text and both copyright lines (Patch and Hugo Duprez) with your game's notices. No on-screen credit is needed
- NOTICE.md lists MIT code adapted from Sprite Fusion's effects and from Hollow Crown; keep it with the source
- The Patch Pixel font in `gallery/fonts` is not covered by the MIT license; leave it out
- Sprite sheets are not in the repository. You make them with `node tools/render.mjs <effect> --sheet`, or `node tools/sheets.mjs` for all of them
- [pixelfx.io](https://pixelfx.io/effects/) is an independent site that offers ready-made sheets of these effects and sells its own packs. Its operator suggested the library in issue #314; this entry links the original
- Review: the README describes a method for making effects with Claude but does not say how much of the library was made that way, which decides whether the entry needs the AI tag

## Evidence

- [LICENSE](https://github.com/patch-gg/pixelfx/blob/main/LICENSE) (2026-12-26): "MIT License", "Copyright (c) 2026 Patch" and "Copyright (c) 2026 Hugo Duprez"
- [README](https://github.com/patch-gg/pixelfx) (2026-12-26): "pixel art effects and animations, every one a small piece of code."
- [NOTICE.md](https://github.com/patch-gg/pixelfx/blob/main/NOTICE.md) (2026-12-26): "The font in `gallery/fonts` is Patch's own and is not covered by this repository's MIT license."

## Related

- [nixie-fx](nixie-fx.md)
- [csaf-godot-4-shader-and-vfx-sampler](csaf-godot-4-shader-and-vfx-sampler.md)
