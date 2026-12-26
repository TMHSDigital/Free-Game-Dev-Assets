---
id: city-sample
name: City Sample
url: https://www.fab.com/listings/4898e707-7855-404b-af0e-a505ee690e68
license_url: https://www.fab.com/eula
category: environment
subcategories: [sample-projects, buildings]
license: custom
commercial: true
attribution_required: false
formats: []
delivery: [unreal-project]
limits: "May not be redistributed in source form or committed to a public repository"
tags: [unreal-engine, city, realistic, nanite, vehicles]
publisher: Epic Games
ue_versions: "5.0-5.8"
added: 2026-10-13
verified: 2026-10-13
status: needs-review
---

# City Sample

Epic's free sample project showing how the city from The Matrix Awakens: An Unreal Engine 5 Experience was built: a full city with buildings, drivable vehicles and MetaHuman-based crowds, demonstrating World Partition, Nanite, Lumen, Chaos, Mass AI, Niagara, MetaSounds and Temporal Super Resolution. Delivered as an Unreal project through Fab. Three extracted packs (Buildings, Vehicles, Crowds) are also on Fab separately and are marked UE-only.

## Notes

- Contents: the full city project; from 5.8 it is built in-engine with the PCG framework and includes the CitySamplePCG plugin with building primitives and examples for building cities through the Unreal MCP server
- Sub-packs: [City Sample Buildings](https://www.fab.com/listings/008fe959-5511-428e-93bd-f99b1179f6d5) (over 2,000 modular modules, UE 5.0 – 5.4), [City Sample Vehicles](https://www.fab.com/listings/2909157b-ddfa-4cef-a925-69dc2467021f) (13 drivable vehicles, UE 5.0 – 5.3) and [City Sample Crowds](https://www.fab.com/listings/903037e9-e1ac-4f41-96e8-1683c6fa7ad4) (MetaHuman-adapted crowd characters and wardrobe, UE 5.0 – 5.3). Use them when you need only part of the city
- UE versions: the main listing's "Unreal Engine versions" field read 5.0 – 5.8 on 2026-10-13 (last update August 27, 2026); the sub-packs stop at 5.3 or 5.4 as listed above
- License: all four listings use the Fab Standard License, free on both tiers. The three sub-pack descriptions state "UE-Only Content - Licensed for Use Only with Unreal Engine-based Products"; the main City Sample description does not. Since the sub-packs are extracted from the same project, treat the whole city as Unreal-only until Epic says otherwise. `engine_lock` is omitted only because the main listing does not carry the line; kept at needs-review for that open question
- Redistribution: this is Epic content and may not be redistributed in source form or committed to a public repository. Epic's content license says you "may not Distribute Licensed Content in source format to third parties except to employees, affiliates, and contractors who are utilizing the Licensed Content in good faith to develop a Project on your behalf"
- Gotchas: the full project is a very large download and is built for high-end hardware; grab a sub-pack instead if you only need buildings, cars or crowd characters. The sub-packs have not been updated past UE 5.3 or 5.4, so check they open in your engine version before relying on them
- Not verified on 2026-12-26: unrealengine.com, which hosts Epic's license text, refused the request (403), and the Fab listing did not give its license terms to a plain request, so the license was not re-read and the date above stays 2026-10-13.
- Review: confirm whether the main City Sample project is UE-only like its three sub-packs, whose listings carry the UE-Only line.

## Evidence

- Live [Fab listing](https://www.fab.com/listings/4898e707-7855-404b-af0e-a505ee690e68) (2026-10-13): "License terms" "Standard License"; both Personal and Professional tiers priced at 0 USD; "Unreal Engine versions" "5.0 – 5.8"; no "UE-Only Content" line in the description
- Same listing description (2026-10-13): "It consists of a city, complete with buildings, vehicles, and crowds of MetaHuman characters."; "With 5.8, we added our building primitives and examples that allow LLMs to build cities using the Unreal MCP server."
- Live City Sample Buildings, Vehicles and Crowds listings (2026-10-13): each description ends "UE-Only Content - Licensed for Use Only with Unreal Engine-based Products"; each lists "License terms" "Standard License"
- Live [Fab EULA](https://www.fab.com/eula) Standard License summary (2026-10-13): "Use the assets commercially or privately"; "You are not required to give credit to the publisher you acquired the Fab asset from"
- Live [Unreal Engine content license](https://www.unrealengine.com/eula/content) (2026-10-13): "you may not Distribute Licensed Content in source format to third parties except to employees, affiliates, and contractors who are utilizing the Licensed Content in good faith to develop a Project on your behalf"

## Related

- [quaternius-downtown-city-megakit](../3d/quaternius-downtown-city-megakit.md)
- [kenney-city-kit-commercial](../3d/kenney-city-kit-commercial.md)
- [3dmodelscc0-city](../3d/3dmodelscc0-city.md)
- [lyra-starter-game](../3d/lyra-starter-game.md)
