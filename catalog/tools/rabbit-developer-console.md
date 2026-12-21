---
id: rabbit-developer-console
name: Rabbit Developer Console
url: https://github.com/Lost-Rabbit-Digital/lrd_developer_console
license_url: https://github.com/Lost-Rabbit-Digital/lrd_developer_console/blob/v1.4.1/LICENSE
publisher: Lost Rabbit Digital
category: tools
subcategories: [godot]
license: MIT
license_spdx: MIT
commercial: true
attribution_required: false
formats: []
delivery: [godot-addon]
tags: [terminal, scripting]
added: 2026-12-12
verified: 2026-12-12
status: needs-review
---

# Rabbit Developer Console

Godot 4.3+ in-game developer console in GDScript, opened with the tilde key during play. It has 30+ built-in commands (scene, time scale, audio, performance, node inspection), custom commands registered from any script through a `Console` autoload, Tab autocomplete, persisted history, command chaining with `;`, aliases, an autoexec script run at start-up, and a watch overlay that pins live values on screen. On Godot 4.5+ it also shows engine errors and warnings in the console. It is locked in release builds unless the project opts in.

## Notes

- Self-submission: listed by the publisher, Lost Rabbit Digital
- Review: a maintainer re-read of the licence, as required for a self-submission
- Based on jitspoe's Godot Console; that project's `LICENSE.md` reads "MIT No Attribution" (read 2026-12-12)
- In a release export the console is locked by default; the `console/enable_on_release_build` project setting or `Console.enable_on_release_build` turns it on
- The engine-error capture needs Godot 4.5+ and is skipped on 4.3 and 4.4 (README)
- Version 1.4.1 removed a built-in `discord` command; the changelog says "the console now ships no links or promotion"
- MIT requires the copyright notice to travel with the code; a `LICENSE` file ships inside `addons/rabbit_developer_console/`
- Latest release v1.4.1 (2026-12-12 UTC), with a `Rabbit-Developer-Console-v1.4.1.zip` asset; last commit 2026-12-12 at the time of checking

## Evidence

- [`LICENSE`](https://github.com/Lost-Rabbit-Digital/lrd_developer_console/blob/v1.4.1/LICENSE) at tag `v1.4.1` (2026-12-12): "MIT License", "Copyright (c) 2026 Lost Rabbit Digital LLC"
- Same file (2026-12-12): "to deal in the Software without restriction"
- `addons/rabbit_developer_console/plugin.cfg` at tag `v1.4.1` (2026-12-12): `min_godot_version="4.3"`

## Related

- [pixelrope](pixelrope.md)
- [manage-user-data](manage-user-data.md)
