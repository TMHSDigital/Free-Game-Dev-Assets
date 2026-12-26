# Catalog

One markdown file per source under a category folder. To add one, run `npm run new-entry -- <category> <id>`: it copies [`TEMPLATE.md`](TEMPLATE.md), fills in the id and date and checks the id is unique (see [CONTRIBUTING](../CONTRIBUTING.md#adding-an-entry)).

| Category | Entries | Path | Focus |
| --- | ---: | --- | --- |
| 3D | 81 | [`3d/`](3d/) | Models, scans, PBR textures |
| Tools | 145 | [`tools/`](tools/) | Editors, pipeline, TTS, Godot add-ons |
| 2D | 78 | [`2d/`](2d/) | Sprites, UI, icons, palettes |
| Audio | 44 | [`audio/`](audio/) | SFX, music, foley, IRs |
| Characters | 31 | [`characters/`](characters/) | Generators & modular humanoids |
| Fonts | 25 | [`fonts/`](fonts/) | OFL / commercial-ok type |
| Environment | 20 | [`environment/`](environment/) | HDRI, terrain, geodata |
| Shaders & VFX | 19 | [`shaders-vfx/`](shaders-vfx/) | Shaders, particle textures, FX |
| Animation | 18 | [`animation/`](animation/) | MoCap, character clips |
| Video | 20 | [`video/`](video/) | Stock footage, archival clips |

## Pick by the job

Most sources in a category share a license, so the license rarely tells you which one to use.
These guides compare sources that look interchangeable and aren't. Several are measured from the
files themselves, not the store pages.

| You're choosing | Guide |
| :--- | :--- |
| A pixel tileset, by grid size and projection | [2D: Choosing a pixel tileset](2d/README.md#choosing-a-pixel-tileset) |
| An icon set, and which two carry obligations | [2D: Choosing an icon set](2d/README.md#choosing-an-icon-set) |
| Kenney, KayKit or Quaternius | [3D: measured comparison of scale, triangles and rigs](3d/README.md#choosing-between-kenney-kaykit-and-quaternius) |
| A PBR texture library you can redistribute | [3D: Choosing a PBR texture source](3d/README.md#choosing-a-pbr-texture-source) |
| A rigged character, and whether its animations will transfer | [Characters: Choosing a rigged character source](characters/README.md#choosing-a-rigged-character-source) |
| A pixel font, including CJK | [Fonts: Choosing a pixel font](fonts/README.md#choosing-a-pixel-font) |
| Game music, and whether videos of your game will get claimed | [Audio: Choosing game music](audio/README.md#choosing-game-music) |
| Sound effects, and what "no credit" still leaves you owing | [Audio: Choosing sound effects](audio/README.md#choosing-sound-effects) |
| A Godot 4 add-on that still builds against your engine | [Tools: Godot 4 add-ons](tools/README.md#godot-4-add-ons) |
| Between two tools that do the same job | [Tools: near-duplicates](tools/README.md#choosing-between-near-duplicates) |

## Guides and rules

Guides: [`docs/licenses.md`](../docs/licenses.md) · [`docs/provenance.md`](../docs/provenance.md) · [`docs/high-risk.md`](../docs/high-risk.md) · [`docs/fivem.md`](../docs/fivem.md) · [`docs/ai-assets.md`](../docs/ai-assets.md) · [`docs/trust-score.md`](../docs/trust-score.md) · [`docs/fonts.md`](../docs/fonts.md) · [`docs/geodata.md`](../docs/geodata.md) · [`docs/game-vs-video-licensing.md`](../docs/game-vs-video-licensing.md) · [`docs/godot-budget-stack.md`](../docs/godot-budget-stack.md) · [`docs/unreal.md`](../docs/unreal.md) · [`docs/shipping.md`](../docs/shipping.md) · [`docs/data.md`](../docs/data.md) · [`docs/for-publishers.md`](../docs/for-publishers.md)

**Which category.** File a source under the kind of content it mainly gives you.
Software that exists to make one kind of content lives with that content, next to the
assets it competes with: character creators (MakeHuman, VRoid Studio, CharMorph) are in
`characters/`, capture and retargeting tools (Rokoko Vision, MoveBox, Animated Drawings)
in `animation/`. General-purpose editors and pipeline tools live in `tools/`. A library
that mixes several kinds is filed by its main one: dedicated HDRI publishers are in
`environment/`, while BlendKit, mostly models and materials with some HDRIs, is in `3d/`.

Optional frontmatter (2D/UI): `grid_dimensions`, `camera_perspective`, `hardware_tags`. Any entry: `attribution_string` (required when `attribution_required` is true), `maintenance` (`archived` or `inactive`, for a source repository that is archived or has had no push in three years; the site shows it as a badge and the weekly link check reports a GitHub source whose state disagrees). See [`TEMPLATE.md`](TEMPLATE.md).

Status legend: `active` = license read at the source and quoted with a date · `needs-review` = useful but verify before shipping · `per-item` = an aggregator whose license is set per item; read each item's own terms · `deprecated` = keep for history only.
