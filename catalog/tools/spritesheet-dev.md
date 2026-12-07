---
id: spritesheet-dev
name: SpriteSheet.dev
url: https://spritesheet.dev/
license_url: https://spritesheet.dev/terms-of-service
category: tools
subcategories: [atlas, conversion]
license: custom
commercial: true
attribution_required: false
formats: [PNG, JSON, XML, GIF]
delivery: [web-app]
tags: [spritesheet, 2d-animation, browser]
added: 2026-11-30
verified: 2026-12-07
status: needs-review
---

# SpriteSheet.dev

Free browser tool that packs PNG, JPG or WebP frames, or an animated GIF, APNG or WebP, into one sprite sheet and writes the data file an engine reads: TexturePacker-style JSON (Hash or Array), Aseprite JSON, Sparrow XML (the format Friday Night Funkin' uses), CSS animation, or a Godot 4 SpriteFrames resource (marked beta). Several named animations can share one sheet, each frame keeps its own delay, and an optional pivot is written into the JSON. A cutter splits an existing sheet back into PNG frames by grid, by its JSON or XML, or automatically, and the same cutting turns a sheet into an animated GIF. There is no account and no watermark. It is a hosted service, not open source.

## Notes

- `custom`: the site's Terms of Service, not a software licence. They allow personal and commercial use of the tools, claim no ownership of the sheets you make, and ask for no credit line
- Your frames keep their own licence. The terms ask you to use only files you have the right to use; the tool grants nothing over the art you bring
- The terms say the tools run in your browser and the site does not receive your files. That holds for the free tools only
- The same site sells an AI sprite sheet generator on credits. It needs a Google account and uploads the picture you give it; that part is out of scope here
- The terms are governed by the laws of the People's Republic of China and can change; the date at the top of the page shows the version in force. Re-read them before relying on a specific clause
- Source: the site's developer submitted this entry in issue #328 and said so. The terms and the homepage were read live on 2026-11-30, and the terms and pricing page again on 2026-12-07 after the developer's correction in issue #374
- Review: open the tool in a browser and confirm it runs without an account and that the sheet and its data file download as described

## Evidence

- Live [Terms of Service](https://spritesheet.dev/terms-of-service) (last updated 2026-12-06, read 2026-12-07): "The sprite sheet tools on this site are free to use, for personal and commercial projects, with no sign-up and no watermark."
- Same page (2026-12-07): "You keep all rights to the images you use and the sprite sheets you make. We claim no ownership of them."
- Same page (2026-12-07): "They run in your browser; we don’t receive your files."
- Same page (2026-12-07), on the paid part: "The AI generator turns a picture of your character into animated sprite sheets. It needs a Google account and credits."
- Live [pricing page](https://spritesheet.dev/pricing) (2026-12-07): "One credit makes one move: an idle, walk or attack animation of your character."

## Related

- [free-tex-packer](free-tex-packer.md)
- [cheetah-texture-packer](cheetah-texture-packer.md)
- [gdx-texture-packer-gui](gdx-texture-packer-gui.md)
- [ezspritesheet](ezspritesheet.md)
