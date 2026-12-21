---
id: pixelrope
name: PixelRope
url: https://github.com/Lost-Rabbit-Digital/lrd_pixel_rope_physics
license_url: https://github.com/Lost-Rabbit-Digital/lrd_pixel_rope_physics/blob/v3.2.1/LICENSE.md
publisher: Lost Rabbit Digital
category: tools
subcategories: [godot]
license: MPL-2.0
license_spdx: MPL-2.0
commercial: true
attribution_required: false
formats: []
delivery: [godot-addon]
tags: [2d, rigidbody]
added: 2026-12-12
verified: 2026-12-12
status: needs-review
---

# PixelRope

Godot 4.4+ add-on for 2D rope simulation, written in GDScript. It adds `PixelRope` and `RopeAnchor` nodes with Verlet physics, collisions on any collision mask, grabbing, breaking and anchors that can move at runtime. An end tied to a `RigidBody2D` is pulled by the rope, and an end tied to a `CharacterBody2D` swings on it; rope length can change at runtime for winches and climbing. Ropes draw as pixel lines, smooth lines, textured lines or per-segment sprites such as chain links, and settled ropes can sleep so many of them cost little. The editor shows a live preview while placing ropes and has a toolbar button to drag new ones out in the 2D view. Ten example scenes ship inside the add-on folder.

## Notes

- Self-submission: listed by the publisher, Lost Rabbit Digital
- Review: a maintainer re-read of the licence, as required for a self-submission
- MPL-2.0 is file-level copyleft: if you distribute changed versions of the add-on's own files, those files stay under MPL-2.0 and their source must be available; the rest of your game is not affected
- The README says "Pure GDScript" and that it was developed and tested on Godot 4.7; `plugin.cfg` sets `min_godot_version="4.4"`
- The repository also holds a Rust prototype with prebuilt binaries under `native/`, outside the add-on folder; the add-on's scripts do not load it, and `.gitattributes` leaves it out of archive downloads
- Upgrading from 2.x: the folder moved from `addons/pixel_rope/` to `addons/lrd_pixel_rope_physics/` (README)
- Latest release v3.2.1 (2026-12-12 UTC), with a `PixelRope-v3.2.1.zip` asset; last commit 2026-12-12 at the time of checking
- The publisher's itch.io page sells the add-on as a ready-to-open demo project; the README says "the code here stays free". This entry covers the GitHub repository only
- The README has an AI disclosure: parts of the code and documentation were written with AI tools and reviewed by a human before release

## Evidence

- [`LICENSE.md`](https://github.com/Lost-Rabbit-Digital/lrd_pixel_rope_physics/blob/v3.2.1/LICENSE.md) at tag `v3.2.1` (2026-12-12): "Mozilla Public License Version 2.0"
- README at tag `v3.2.1` (2026-12-12): "Requires Godot 4.4+", "Pure GDScript: works on every platform Godot exports to, including web and mobile"
- `addons/lrd_pixel_rope_physics/plugin.cfg` at tag `v3.2.1` (2026-12-12): `author="Lost Rabbit Digital LLC"`, `min_godot_version="4.4"`

## Related

- [rabbit-developer-console](rabbit-developer-console.md)
- [manage-user-data](manage-user-data.md)
