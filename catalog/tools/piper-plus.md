---
id: piper-plus
name: Piper Plus
url: https://github.com/ayutaz/piper-plus
category: tools
subcategories: [speech]
license: MIT
license_spdx: MIT
commercial: true
attribution_required: false
formats: [model]
tags: [ai, tts, offline, local]
added: 2026-07-19
verified: 2026-12-26
status: active
---

# Piper Plus

MIT fork of archived rhasspy/piper — local neural TTS (JA/EN/ZH/KO/ES/FR/PT/SV) without espeak-ng, positioned for commercial/embedded use. Prefer over GPL piper1-gpl when shipping closed-source games.

## Notes

- Engine/code is MIT (`LICENSE.md` on `dev`). Voice/model packs may still carry their own terms — check each HF/model card before bundling.
- Compare [sherpa-onnx](sherpa-onnx.md) / [melotts](melotts.md) for alternate local TTS paths. [espeak-ng](espeak-ng.md) is GPL-3.0 formant TTS; this fork exists to avoid that copyleft.

## Evidence

- Repo About + badge: **License: MIT**; README_EN (2026-08-24): “suitable for commercial and embedded use.”
- Live `LICENSE.md` (dev) (2026-08-24): MIT License, Copyright Michael Hansen / ayutaz — use/modify/sell permitted.
- Re-read [README_EN.md](https://raw.githubusercontent.com/ayutaz/piper-plus/dev/README_EN.md) (2026-12-26): "suitable for commercial and embedded use."
- Re-read [repository and its license](https://github.com/ayutaz/piper-plus) (2026-12-26): "MIT License"

## Related

- [sherpa-onnx](sherpa-onnx.md)
- [melotts](melotts.md)
- [kokoro-82m](kokoro-82m.md)
- [espeak-ng](espeak-ng.md)
