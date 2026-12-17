---
id: cluster-vrm-limit-calculator
name: cluster VRM Limit Calculator
url: https://kokusaitomita-blip.github.io/preflight-lab-blender-guides/tools/cluster-vrm-limit-calculator.html
license_url: https://github.com/kokusaitomita-blip/preflight-lab-blender-guides
publisher: Preflight Lab
category: tools
subcategories: [pipeline]
license: custom
commercial: true
attribution_required: false
formats: []
delivery: [web-app]
tags: [blender, ai-generated]
added: 2026-12-17
verified: 2026-12-17
status: needs-review
limits: Manual cluster VRM 1.0 numbers only; no model upload or platform approval
---

# cluster VRM Limit Calculator

A free static web calculator that compares manually entered VRM 1.0 avatar numbers with cluster's published limits for triangles, materials, submeshes, nodes, texture size, total texture pixels, bones as a reference, and exported .vrm file size. Nothing is uploaded and the page makes no network requests.

## Notes

- Manual entry only. It does not read a Blender scene or a .vrm file.
- A PASS does not guarantee that cluster accepts an avatar. Rig, weights, expressions, spring bones, colliders, constraints and humanoid bone mapping are not checked.
- The limits were checked against cluster's help pages on 2026-12-16 and may change; cluster's official pages win.
- The page names a paid Blender add-on, VRM Platform Preflight, but the calculator itself is complete for manual numbers and does not require it.
- The source states that the calculator was made with AI assistance.
- Review: A maintainer should re-read the calculator and repository terms before this publisher-submitted entry becomes active.

## Evidence

- Repository terms (2026-12-17): "You may read these pages and use the calculator for free, for personal or commercial projects." https://github.com/kokusaitomita-blip/preflight-lab-blender-guides
- Live calculator (2026-12-17): "Free, offline, manual-entry check of a VRM 1.0 avatar's numbers against cluster's published limits. Nothing is uploaded; this page makes no network requests."
- Live calculator (2026-12-17): "Made with AI assistance."
