---
id: mapgrain
name: Mapgrain
url: https://mapgrain.app/
license_url: https://mapgrain.app/terms
publisher: Mapgrain
category: tools
subcategories: [textures, conversion]
license: custom
commercial: unknown
attribution_required: unknown
formats: [PNG]
delivery: [web-app]
tags: [pbr, normals, texturing, browser]
added: 2026-12-26
verified: 2026-12-26
status: needs-review
---

# Mapgrain

Free browser tool that estimates normal, height, roughness and ambient occlusion maps from a photo or height map, with a lit 3D preview. It exports 8-bit PNG maps up to 4096 pixels, with presets for Unreal (DirectX normals) and glTF (OpenGL normals). Companion pages convert normal maps between OpenGL and DirectX, and pack or unpack occlusion, roughness and metallic channels. Images are processed in the browser, with no sign-in or watermark.

## Notes

- Self-submission: listed by the publisher in issue #379
- `custom`: the site's terms of use, not a software license. They claim no ownership of your images or exports. They do not say whether the tool may be used commercially, so that field is `unknown`
- Your source image keeps its own license, and so do maps made from it
- Roughness and ambient occlusion are guesses from image brightness, as the site says; check them under several lights
- The site also offers a few PBR materials based on CC0 Poly Haven textures; this entry covers the tool
- Review: ask the publisher to state that the tool and its exports may be used in commercial projects

## Evidence

- [Terms of use](https://mapgrain.app/terms) (2026-12-26): "Mapgrain claims no ownership of your inputs or exported maps."
- Same page (2026-12-26): "You are responsible for checking the license and any limits on distributing your original texture or derived maps."
- Live page (2026-12-26): "The tools are free, with no sign-in, watermark or daily export limit. Images stay in your browser tab."

## Related

- [normalpainter](normalpainter.md)
- [xnormal](xnormal.md)
