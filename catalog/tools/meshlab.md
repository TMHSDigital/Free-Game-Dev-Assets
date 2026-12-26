---
id: meshlab
name: MeshLab
url: https://www.meshlab.net
category: tools
subcategories: [mesh, pipeline]
license: GPL-3.0-or-later
license_spdx: GPL-3.0-or-later
commercial: true
attribution_required: false
formats: [OBJ, PLY, glTF, 3MF]
tags: [cleanup]
added: 2026-08-24
verified: 2026-12-26
status: active
---

# MeshLab

ISTI-CNR Visual Computing Lab editor for triangle meshes: cleanup, hole fill, simplification, remesh, glTF/3MF I/O. This is the scan-repair step after a photogrammetry dump and before [instant-meshes](instant-meshes.md). The application is GPL-3.0 (`LICENSE.txt`). Homepage calls it "the open source system" but does not name GPL. GitHub is the license evidence. Exported meshes from *your* input are not automatically GPL; that sentence is inferred. Do not ship MeshLab itself inside a closed binary.

## Notes

- Source: [github.com/cnr-isti-vclab/meshlab](https://github.com/cnr-isti-vclab/meshlab). PyMeshLab is a separate repo
- 2025.07 adds ARM64 Linux/macOS and 3mf. Microsoft Store build exists; store ToS is extra if you install from there
- Filters can silently drop UVs or merge materials. Check the export dialog
- Checklist: GPL file visible, commercial use of the *program* under GPL, no NC/ND, Store is optional, CNR lab, not blocklisted, tool vs mesh ownership unquoted
- Recorded as `-or-later` (#95): the project's own source headers grant "version 2 of the License, or (at your option) any later version", and the GPLv3 text it ships is a later version, so the distributed program may be used under GPLv3 or any later version. LICENSE.txt is the GPLv3 text.

## Evidence

- Live GitHub `LICENSE.txt` (2026-08-24): "GNU GENERAL PUBLIC LICENSE Version 3, 29 June 2007"
- Live GitHub SPDX (2026-08-24): "GPL-3.0"
- Live homepage (2026-08-24): "the open source system for processing and editing 3D triangular meshes" (not a license name)
- Re-read [live page](https://www.meshlab.net/) (2026-12-26): "MeshLab sources are distributed under the GPL 3.0 Licensing Scheme"
- Re-read [repository and its license](https://github.com/cnr-isti-vclab/meshlab) (2026-12-26): "GNU GENERAL PUBLIC LICENSE Version 3, 29 June 2007"

## Related

- [instant-meshes](instant-meshes.md)
- [cloudcompare](cloudcompare.md)
- [assimp](assimp.md)
- [meshoptimizer](meshoptimizer.md)
- [../3d/smithsonian-open-access](../3d/smithsonian-open-access.md)
