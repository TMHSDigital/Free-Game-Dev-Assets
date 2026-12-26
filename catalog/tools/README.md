# Tools — asset creation & pipeline

These are editors/utilities and free engine add-ons, not asset packs. Tool license ≠ license of art you create with them.

## Choosing between near-duplicates

Several pairs and clusters below do the same job. What separates them:

| If you want | Take | Over | Because |
| --- | --- | --- | --- |
| A retro SFX in ten seconds | [jsfxr](jsfxr.md) | sfxr, bfxr | Browser, nothing to install, and the permalink encodes the full parameter set so a sound is reproducible from a URL in a design doc |
| Control over the synthesis | [chiptone](chiptone.md) | jsfxr | Deepest editor of the four, still browser-based and CC0 |
| The original desktop tool | [sfxr](sfxr.md) | bfxr | Reference implementation; [bfxr](bfxr.md) adds mixing and more waveforms if you need them |
| A pixel editor under active development | [pixelorama](pixelorama.md) | libresprite | Godot-based, still shipping releases |
| Aseprite muscle memory | [libresprite](libresprite.md) | pixelorama | Fork of Aseprite from before it went proprietary, so the UX matches; development is slower |
| A mature tilemap editor | [tiled](tiled.md) | ldtk | Ortho, isometric and hex; the widest engine loader support. Note the editor is GPL, `libtiled` is BSD-2-Clause |
| Modern level-design UX | [ldtk](ldtk.md) | tiled | MIT throughout, auto-layers and entity definitions, no GPL question at all |
| An audio editor without telemetry history | [tenacity](tenacity.md) | audacity | Community fork made over exactly that objection |
| The mainstream audio editor | [audacity](audacity.md) | tenacity | Larger plugin and tutorial ecosystem |
| Photogrammetry with a GUI | [meshroom](meshroom.md) | colmap | Node graph you can watch; needs CUDA for the dense stage |
| Photogrammetry you can script | [colmap](colmap.md) | meshroom | The SfM reference, CLI-first, more control at every step |
| Interactive retopology | [instant-meshes](instant-meshes.md) | quadriflow | You paint the orientation field and watch the quads follow |
| Batch retopology | [quadriflow](quadriflow.md) | instant-meshes | Runs unattended, which is what you want in a pipeline step |

Not interchangeable despite the names: [proton-scatter](proton-scatter.md) is 3D scattering
along curves and surfaces, [scatter2d](scatter2d.md) is 2D. The four colorblindness tools
each cover a different stage: [color-oracle](color-oracle.md) simulates full-screen on
desktop, [sim-daltonism](sim-daltonism.md) is a live lens on macOS and iOS,
[daltonlens](daltonlens.md) implements the more accurate models for analysis, and
[ubisoft-chroma](ubisoft-chroma.md) is built to run over captured game footage.

## Editors & creation

| ID | Name | License | Status |
| --- | --- | --- | --- |
| [blender](blender.md) | Blender | GPL-2.0-or-later | active |
| [blockbench](blockbench.md) | Blockbench | GPL-3.0-only | active |
| [ldtk](ldtk.md) | LDtk | MIT | active |
| [tiled](tiled.md) | Tiled Map Editor | GPL-2.0-or-later | active |
| [pixelorama](pixelorama.md) | Pixelorama | MIT | active |
| [material-maker](material-maker.md) | Material Maker | MIT | active |
| [gaea](gaea.md) | Gaea Community Edition | custom | active |
| [accurig](accurig.md) | AccuRig (Reallusion) | custom | active |
| [krita](krita.md) | Krita | GPL-3.0-or-later | active |
| [inkscape](inkscape.md) | Inkscape | GPL-3.0-or-later | active |
| [tenacity](tenacity.md) | Tenacity | GPL-2.0-or-later | active |
| [jsfxr](jsfxr.md) | jsfxr | Unlicense | active |
| [retro-sfx-lab](retro-sfx-lab.md) | Retro SFX Lab | CC0 | needs-review |
| [chiptone](chiptone.md) | ChipTone | CC0 | active |
| [gimp](gimp.md) | GIMP | GPL-3.0-or-later | active |
| [libresprite](libresprite.md) | LibreSprite | GPL-2.0-only | active |
| [pixel-sprig](pixel-sprig.md) | Pixel Sprig | 0BSD | needs-review |
| [goxel](goxel.md) | Goxel | GPL-3.0-or-later | active |
| [materialize](materialize.md) | Materialize | GPL-3.0-only | active |
| [lmms](lmms.md) | LMMS | GPL-2.0-or-later | active |
| [bfxr](bfxr.md) | Bfxr | MIT | active |
| [sfxr](sfxr.md) | sfxr | MIT | active |
| [audacity](audacity.md) | Audacity | GPL-3.0-only | active |
| [blender-cell-fracture](blender-cell-fracture.md) | Cell Fracture (Blender extension) | GPL-3.0-or-later | active |
| [scene-inventory-csv](scene-inventory-csv.md) | Scene Inventory CSV (Blender extension) | GPL-3.0-or-later | needs-review |
| [godot-engine](godot-engine.md) | Godot Engine | MIT | active |
| [trenchbroom](trenchbroom.md) | TrenchBroom | GPL-3.0-or-later | active |
| [ogmo-editor](ogmo-editor.md) | Ogmo Editor 3 | MIT | active |
| [beepbox](beepbox.md) | BeepBox | MIT | active |
| [bosca-ceoil-blue](bosca-ceoil-blue.md) | Bosca Ceoil Blue | MIT | active |
| [furnace](furnace.md) | Furnace | GPL-2.0-or-later | active |
| [openmpt](openmpt.md) | OpenMPT | BSD-3-Clause | active |
| [synfig](synfig.md) | Synfig Studio | GPL-3.0-or-later | active |
| [opentoonz](opentoonz.md) | OpenToonz | BSD-3-Clause | active |
| [pencil2d](pencil2d.md) | Pencil2D | GPL-2.0-only | active |
| [dn-famitracker](dn-famitracker.md) | Dn-FamiTracker | GPL-3.0-or-later | active |
| [famistudio](famistudio.md) | FamiStudio | MIT | active |
| [fracplanet](fracplanet.md) | Fracplanet | GPL-3.0-or-later | needs-review |
| [graphicsgale](graphicsgale.md) | GraphicsGale | custom | active |
| [jfxr](jfxr.md) | jfxr | BSD-3-Clause | active |
| [milkytracker](milkytracker.md) | MilkyTracker | GPL-3.0-or-later | active |
| [multipaint](multipaint.md) | Multipaint | unknown | needs-review |
| [nebula-forge](nebula-forge.md) | Nebula Forge | custom | active |
| [normalpainter](normalpainter.md) | NormalPainter | MIT | active |
| [mapgrain](mapgrain.md) | Mapgrain | custom | needs-review |
| [paint-net](paint-net.md) | Paint.NET | custom | active |
| [palette-extractor](palette-extractor.md) | Palette Extractor (SpriteWright) | MIT | active |
| [piskel](piskel.md) | Piskel | Apache-2.0 | active |
| [pixel-composer](pixel-composer.md) | Pixel Composer | MIT | active |
| [pixelarthive-upscaler](pixelarthive-upscaler.md) | Pixel Art Upscaler (PixelArtHive) | custom | needs-review |
| [rexpaint](rexpaint.md) | REXPaint | custom | active |
| [rx-pixel-editor](rx-pixel-editor.md) | rx | GPL-3.0-only | active |
| [sprite-fusion-pixel-snapper](sprite-fusion-pixel-snapper.md) | Sprite Fusion Pixel Snapper | MIT | active |
| [sprite-fusion](sprite-fusion.md) | Sprite Fusion | custom | active |
| [spritemate](spritemate.md) | Spritemate | MIT | active |
| [sunvox](sunvox.md) | SunVox | custom | active |
| [tilemancer](tilemancer.md) | Tilemancer | GPL-3.0-or-later | active |
| [ardour](ardour.md) | Ardour | GPL-2.0-or-later | active |
| [surge-xt](surge-xt.md) | Surge XT | GPL-3.0-or-later | active |
| [laigter](laigter.md) | Laigter | GPL-3.0-or-later | active |
| [sprytile](sprytile.md) | Sprytile | MIT | active |
| [dragonbones](dragonbones.md) | DragonBones runtimes | MIT | needs-review |
| [rive](rive.md) | Rive | custom | needs-review |
| [cascadeur](cascadeur.md) | Cascadeur | custom | needs-review |
| [freemocap](freemocap.md) | FreeMoCap | AGPL-3.0-only | active |
| [armorpaint](armorpaint.md) | ArmorPaint | Zlib | active |
| [gdevelop](gdevelop.md) | GDevelop | MIT | active |
| [defold](defold.md) | Defold | custom | active |
| [tic-80](tic-80.md) | TIC-80 | MIT | active |
| [renpy](renpy.md) | Ren'Py | custom | needs-review |
| [ultimate-doom-builder](ultimate-doom-builder.md) | Ultimate Doom Builder | GPL-3.0-only | active |
| [slade](slade.md) | SLADE | GPL-2.0-only | active |

## Pipeline & compression

| ID | Name | License | Status |
| --- | --- | --- | --- |
| [gltf-transform](gltf-transform.md) | glTF Transform | MIT | active |
| [basis-universal](basis-universal.md) | Basis Universal | Apache-2.0 | active |
| [ktx-software](ktx-software.md) | KTX-Software | Apache-2.0 | active |
| [meshoptimizer](meshoptimizer.md) | meshoptimizer | MIT | active |
| [google-draco](google-draco.md) | Google Draco | Apache-2.0 | active |
| [assimp](assimp.md) | assimp | BSD-3-Clause | active |
| [free-tex-packer](free-tex-packer.md) | Free Tex Packer | MIT | active |
| [osm2world](osm2world.md) | OSM2World | MIT | active |
| [instant-meshes](instant-meshes.md) | Instant Meshes | BSD-3-Clause | active |
| [quadriflow](quadriflow.md) | QuadriFlow | BSD-3-Clause | active |
| [meshroom](meshroom.md) | Meshroom | MPL-2.0 | active |
| [colmap](colmap.md) | COLMAP | BSD-3-Clause | active |
| [meshlab](meshlab.md) | MeshLab | GPL-3.0-or-later | active |
| [cloudcompare](cloudcompare.md) | CloudCompare | GPL-2.0-or-later | active |
| [xnormal](xnormal.md) | xNormal | custom | active |
| [cheetah-texture-packer](cheetah-texture-packer.md) | Cheetah Texture Packer | LGPL-3.0-only | active |
| [ezspritesheet](ezspritesheet.md) | EzSpriteSheet | GPL-3.0-only | needs-review |
| [gdx-texture-packer-gui](gdx-texture-packer-gui.md) | GDX Texture Packer GUI | Apache-2.0 | active |
| [spritesheet-dev](spritesheet-dev.md) | SpriteSheet.dev | custom | needs-review |
| [spriteai-sheet-slicer](spriteai-sheet-slicer.md) | SpriteAI Sprite Sheet Slicer | custom | active |
| [imagealpha](imagealpha.md) | ImageAlpha | GPL-2.0-only | active |
| [pnggauntlet](pnggauntlet.md) | PNGGauntlet | custom | active |
| [pngyu](pngyu.md) | Pngyu | BSD | needs-review |
| [snowb-bmf](snowb-bmf.md) | SnowB Bitmap Font | MIT | active |
| [squoosh](squoosh.md) | Squoosh | Apache-2.0 | active |
| [svgcode](svgcode.md) | SVGcode | GPL-2.0-or-later | active |
| [tilesplit](tilesplit.md) | tilesplit | MIT | active |
| [vtracer](vtracer.md) | VTracer | MIT | active |

## Audio middleware

| ID | Name | License | Status |
| --- | --- | --- | --- |
| [fmod-studio](fmod-studio.md) | FMOD Studio | custom | active |
| [wwise](wwise.md) | Wwise Indie | custom | needs-review |

## Accessibility & localization

| ID | Name | License | Status |
| --- | --- | --- | --- |
| [ubisoft-chroma](ubisoft-chroma.md) | Ubisoft Chroma | Apache-2.0 | active |
| [sim-daltonism](sim-daltonism.md) | Sim Daltonism | Apache-2.0 | active |
| [daltonlens](daltonlens.md) | DaltonLens | BSD-2-Clause | active |
| [color-oracle](color-oracle.md) | Color Oracle | MIT | active |
| [polyglot-gamedev](polyglot-gamedev.md) | Polyglot Gamedev | CC0 | active |

## Speech / TTS (local)

| ID | Name | License | Status |
| --- | --- | --- | --- |
| [kokoro-82m](kokoro-82m.md) | Kokoro-82M | Apache-2.0 | active |
| [sherpa-onnx](sherpa-onnx.md) | sherpa-onnx | Apache-2.0 | active |
| [melotts](melotts.md) | MeloTTS | MIT | active |
| [piper-plus](piper-plus.md) | Piper Plus | MIT | active |
| [espeak-ng](espeak-ng.md) | eSpeak NG | GPL-3.0-or-later | active |

## Godot 4 add-ons

For an add-on, the license is rarely the question. Whether it still builds against your
engine version is. Maintenance was read from each repository on 2026-09-23.

| Job | Take | Godot | Latest release | Last commit |
| --- | --- | --- | --- | --- |
| Enemy and NPC logic, trees only | [beehave](beehave.md) | 4.x | v2.9.3, 2026-08 | 2026-09 |
| Trees **plus** state machines, with a debugger | [limboai](limboai.md) | 4.x, GDExtension | v1.8.1, 2026-08 | 2026-09 |
| Cameras: follow, blend, shake | [phantom-camera](phantom-camera.md) | 4.x | v0.11.0.3, 2026-07 | 2026-09 |
| Large terrain from heightmaps | [terrain3d](terrain3d.md) | 4.x, GDExtension | v1.0.2, 2026-05 | 2026-09 |
| Dialogue and timelines | [dialogic](dialogic.md) | **4.5 or newer** | **2.0 alpha 20**, 2026-07 | 2026-08 |
| Input remapping and profiles | [godot-guide](godot-guide.md) | 4.x | v0.14.0, 2026-07 (pre-1.0) | 2026-08 |
| Device detection and prompts, small | [godot-input-helper](godot-input-helper.md) | 4.x | v4.7.0, 2025-06 | **2025-06** |
| 3D props and foliage | [proton-scatter](proton-scatter.md) | 4.x | 4.0, **2023-10** | 2026-07 |
| 2D props and foliage | [scatter2d](scatter2d.md) | 4.x | v1.4.1, 2026-01 | 2026-01 |
| Textured 2D terrain edges | [smartshape2d](smartshape2d.md) | 4.x | 3.3.2, 2026-08 | 2026-08 |
| Mod support | [godot-mod-loader](godot-mod-loader.md) | 4.x on `4.x-dev` | v7.0.1, 2025-06 | 2026-08 |
| Steamworks | [godotsteam](godotsteam.md) | 4.x | v4.22.1, 2026-09 | **moved to Codeberg** |
| Creature mesh-deform animation | [creature-2d-runtimes](creature-2d-runtimes.md) | **3 only** | none | **2020-06** |
| Fracture a mesh into debris, inside Godot | [voronoishatter](voronoishatter.md) | 4.4+ (inferred) | v0.3, 2026-06 (pre-1.0) | 2026-06 |
| Swap in pieces pre-broken in Blender | [godot-destruction-plugin](godot-destruction-plugin.md) | 4.x | v7.2, 2024-06 | **2024-06** |
| Voxel destruction for MagicaVoxel models | [godot-voxel-destruction](godot-voxel-destruction.md) | 4.1+ | v1.2.0, 2026-08 | 2026-09 |
| 2D rope physics: grab, break, pull bodies | [pixelrope](pixelrope.md) | 4.4+ | v3.2.1, 2026-12 | 2026-12 |
| In-game developer console with custom commands | [rabbit-developer-console](rabbit-developer-console.md) | 4.3+ | v1.4.1, 2026-12 | 2026-12 |
| Browse and clear `user://` from the editor | [manage-user-data](manage-user-data.md) | 4.3+ | v2.14.0, 2026-12 | 2026-12 |
| This catalog in the editor, and a `CREDITS.md` | [free-game-dev-assets-godot](free-game-dev-assets-godot.md) | 4.3+ | v0.1.0, 2026-11 (pre-1.0) | 2026-11 |

Read the bold cells before depending on one:

- **Dialogic 2 is still alpha** and needs Godot 4.5. Plan for breaking changes.
- **ProtonScatter's last release is from 2023**, but `main` is maintained. Install from
  the branch, not the release.
- **Input Helper** has had no commit in fifteen months. It is small enough that this may
  simply mean finished, but check it against your engine version.
- **GodotSteam** archived its GitHub repository and moved to Codeberg; the project itself
  is active.
- **Creature 2D Runtimes** is a Godot 3 runtime last touched in 2020. It is in this list
  for completeness, not because it runs in Godot 4.
- **Godot Destruction Plugin** has had no commit since its 2024 release, and its README
  says it is "only tested in very small scenes".

Debris and rubble: the catalog has no pack of pre-broken meshes, because making them from
your own models is the normal route. Fracture in Blender with
[blender-cell-fracture](blender-cell-fracture.md) and swap the pieces in at runtime with
the Destruction Plugin, or do both steps inside Godot with VoronoiShatter. If your art is
voxels, Voxel Destruction removes voxels directly and needs no pre-broken pieces.

Beehave or LimboAI: both are maintained. Take Beehave if trees alone are enough and you
want an addon written in GDScript you can read and patch; take LimboAI when you also want
state machines and a visual debugger, and can accept a compiled C++ GDExtension. The same Godot-version trap affects
[waterways](../shaders-vfx/waterways.md) in the shaders folder: its default branch and
only release are Godot 3.

| ID | Name | License | Status |
| --- | --- | --- | --- |
| [proton-scatter](proton-scatter.md) | ProtonScatter | MIT | active |
| [scatter2d](scatter2d.md) | Scatter2D | MIT | active |
| [smartshape2d](smartshape2d.md) | SmartShape2D | MIT | active |
| [phantom-camera](phantom-camera.md) | Phantom Camera | MIT | active |
| [godot-guide](godot-guide.md) | G.U.I.D.E. | MIT | active |
| [godot-input-helper](godot-input-helper.md) | Input Helper | MIT | active |
| [dialogic](dialogic.md) | Dialogic | MIT | active |
| [creature-2d-runtimes](creature-2d-runtimes.md) | Creature 2D Runtimes (Godot 3 only) | Apache-2.0 | active |
| [godot-mod-loader](godot-mod-loader.md) | Godot Mod Loader | CC0 | active |
| [beehave](beehave.md) | Beehave | MIT | active |
| [limboai](limboai.md) | LimboAI | MIT | active |
| [terrain3d](terrain3d.md) | Terrain3D | MIT | active |
| [godotsteam](godotsteam.md) | GodotSteam | MIT | active |
| [voronoishatter](voronoishatter.md) | VoronoiShatter | MIT | active |
| [godot-destruction-plugin](godot-destruction-plugin.md) | Godot Destruction Plugin | MIT | active |
| [godot-voxel-destruction](godot-voxel-destruction.md) | Godot Voxel Destruction | MIT | active |
| [func-godot](func-godot.md) | func_godot | MIT | active |
| [folded-paper-engine](folded-paper-engine.md) | Folded Paper Engine | MIT | active |
| [pixelrope](pixelrope.md) | PixelRope | MPL-2.0 | needs-review |
| [rabbit-developer-console](rabbit-developer-console.md) | Rabbit Developer Console | MIT | needs-review |
| [manage-user-data](manage-user-data.md) | Manage User Data | MIT | needs-review |
| [perchpins](perchpins.md) | PerchPins | MIT | needs-review |
| [free-game-dev-assets-godot](free-game-dev-assets-godot.md) | Free Game Dev Assets for Godot | MIT | active |

## Unreal Engine plugins

Free, open-source plugins for Unreal Engine 5. The UE column is the range each project
states, read on 2026-10-13; a blank means the project states none. The Unreal Engine
EULA forbids combining the engine with GPL or LGPL code, so the validator rejects a
copyleft license here. Licensing and the Epic sample projects are covered in
[`docs/unreal.md`](../../docs/unreal.md).

| Job | Take | UE | Why |
| --- | --- | --- | --- |
| Dialogue as a node graph | [dlgsystem](dlgsystem.md) | 5.6-5.8 | Graph editor, Blueprint and C++ |
| Dialogue as a text script | [suds](suds.md) | | Plain-text scripts with choices, branches and variables |
| Dialogue with a validator | [mountea-dialogue-system](mountea-dialogue-system.md) | 5.2-5.8 | Own graph editor; MPL-2.0, so modified plugin files stay open |
| Save games and level persistence | [spud](spud.md) | | Saves streamed-level state without hand-written serialization |
| Quests | [suqs](suqs.md) | | Data-driven objectives and tasks |
| Event and mission flow | [flowgraph](flowgraph.md) | 5.6-5.8 | Asynchronous nodes for quests, story beats and level events |
| Hair, tails and cloth jiggle | [kawaii-physics](kawaii-physics.md) | 5.3-5.8 | Cheap bone physics in the Anim Graph |
| Async gameplay code | [ue5coro](ue5coro.md) | | C++20 coroutines as latent Blueprint nodes |
| Debug UI | [unreal-imgui](unreal-imgui.md) | 4.27-5.5 | Dear ImGui plus ImPlot, maintained fork |
| Quake/HL2-style movement | [pb-character-movement](pb-character-movement.md) | 5.5 | Source-engine feel: air strafing, bunny hopping, crouch sliding |
| Third-person locomotion (legacy) | [als-community](als-community.md) | 5.4 | Compatibility fixes only; prefer the Game Animation Sample for new work |
| Learning the Gameplay Ability System | [gas-documentation](gas-documentation.md) | 5.3 | Community GAS guide with a sample project |

| ID | Name | License | Status |
| --- | --- | --- | --- |
| [dlgsystem](dlgsystem.md) | DlgSystem | MIT | active |
| [suds](suds.md) | SUDS (Steve's Unreal Dialogue System) | MIT | active |
| [spud](spud.md) | SPUD (Steve's Persistent Unreal Data) | MIT | active |
| [suqs](suqs.md) | SUQS (Steve's Unreal Quest System) | MIT | active |
| [flowgraph](flowgraph.md) | Flow Graph | MIT | active |
| [mountea-dialogue-system](mountea-dialogue-system.md) | Mountea Dialogue System | MPL-2.0 | active |
| [kawaii-physics](kawaii-physics.md) | Kawaii Physics | MIT | active |
| [ue5coro](ue5coro.md) | UE5Coro | BSD-3-Clause-Clear | active |
| [unreal-imgui](unreal-imgui.md) | UnrealImGui (IDI-Systems fork) | MIT | active |
| [pb-character-movement](pb-character-movement.md) | PBCharacterMovement | MIT | active |
| [als-community](als-community.md) | Advanced Locomotion System Community | MIT | active |
| [gas-documentation](gas-documentation.md) | GASDocumentation | MIT | active |

## GTA-format tooling

Software only. Not a GTA V asset grant. See [`docs/fivem.md`](../../docs/fivem.md).

| ID | Name | License | Status |
| --- | --- | --- | --- |
| [sollumz](sollumz.md) | Sollumz | GPL-3.0-or-later | active |

See: [`docs/godot-budget-stack.md`](../../docs/godot-budget-stack.md) · [`docs/ai-assets.md`](../../docs/ai-assets.md) · [`docs/fivem.md`](../../docs/fivem.md).
