---
id: retro-sfx-lab
name: Retro SFX Lab
url: https://secondwindmc.github.io/retro-sfx-lab.html
category: tools
subcategories: [sfx-generator]
license: CC0
license_spdx: CC0-1.0
commercial: true
attribution_required: false
formats: [WAV, JSON]
delivery: [web-app]
tags: [sfx, procedural, retro, browser]
added: 2026-11-25
verified: 2026-12-03
status: needs-review
publisher: SecondWindMC
license_url: https://github.com/SecondWindMC/CircuitUI-SFX/blob/main/LICENSE
---

# Retro SFX Lab

Browser-only retro game sound-effect generator with presets for UI clicks, confirms, coins, pickups, jumps, hits, lasers, explosions, and success cues. Users can tune waveform, frequency sweep, duration, noise, bit depth, volume, attack time, and decay shape, then export a single WAV or batch-export five variations as a ZIP. The batch ZIP includes a usage/license README and a settings JSON file so the exact variation parameters can be reproduced or kept with a project. Everything runs locally; there is no signup, upload, account, or server processing.

## Notes

- The live tool is a self-contained HTML/JavaScript page mirrored under CC0 in the publisher's CircuitUI-SFX repository.
- Generated sounds are user output and may be used in commercial and non-commercial projects according to the tool page; attribution is appreciated but not required.
- Shareable URLs encode the exact parameter set, so a sound can be kept in a design document or recreated later.
- Source: the publisher submitted this entry and operates the linked tool.
- Review: a maintainer re-read the tool page and the repository LICENSE file on 2026-12-03 and the terms match. Still open: run the tool in a browser and confirm the WAV and ZIP exports work as described.

## Evidence

- Live tool page (2026-12-03): "Generated sounds are yours to use in commercial and non-commercial projects. Attribution is appreciated but not required."
- Same page (2026-12-03): "Everything runs locally — no signup, upload, or audio leaves your device."
- Same page (2026-12-03): "The complete tool source is CC0 in the CircuitUI-SFX repository"
- [`LICENSE`](https://github.com/SecondWindMC/CircuitUI-SFX/blob/main/LICENSE) in the source repository (2026-12-03): "CC0 1.0 Universal" and the CC0 waiver covers use "for any purpose whatsoever, including without limitation commercial, advertising or promotional purposes".

## Related

- [jsfxr](jsfxr.md)
- [chiptone](chiptone.md)
- [bfxr](bfxr.md)
- [jfxr](jfxr.md)
