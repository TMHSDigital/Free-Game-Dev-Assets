---
id: nasa-deep-star-maps
name: NASA Deep Star Maps 2020
url: https://science.nasa.gov/svs/deep-star-maps-2020/
category: environment
subcategories: [hdri, skybox]
license: custom
commercial: unknown
attribution_required: true
attribution_string: "NASA/Goddard Space Flight Center Scientific Visualization Studio. Gaia DR2: ESA/Gaia/DPAC."
formats: [EXR, TIFF]
tags: [space, milky-way]
publisher: NASA
added: 2026-10-04
verified: 2026-12-26
status: needs-review
---

# NASA Deep Star Maps 2020

Full-sky star map built from 1.7 billion stars (Hipparcos-2, Tycho-2, Gaia DR2), supplied as linear half-float OpenEXR in plate carree projection from 4k up to 64k wide. A strong source for a space skybox. Marked needs-review: the page states credits but no license of its own, and the data blends NASA output with ESA Gaia data and Sky and Telescope constellation figures.

## Notes

- Celestial (ICRF/J2000 RA and Dec) and galactic mappings are both offered; celestial is better for 3D, per the page. Boundary, figure and grid overlays are grayscale TIFF.
- Equirectangular, so it maps straight onto a sphere or skybox cube in most engines. Distortion near the poles is a projection effect, not galaxies.
- The 64k EXR is 3.8 GB; the 4k is 34 MB. Convert to a compressed cubemap for shipping.
- The page moved to science.nasa.gov and no longer prints the old "Please give credit for this item to" line; it lists the Scientific Visualization Studio and credits Gaia DR2 to "Gaia team/ESA". The credit line here keeps the fuller wording read on 2026-10-04. Constellation figures are credited to IAU / Alan MacRobert of Sky and Telescope; omit those overlays if you cannot clear them.
- NASA's media guidelines say NASA should be acknowledged and that content must not imply endorsement. See also [nasa-3d-resources](../3d/nasa-3d-resources.md).
- Review: confirm the license for the star map, since the page states credits but no license and blends NASA, ESA Gaia and Sky and Telescope material.

## Evidence

- SVS page (2026-10-04): "Please give credit for this item to: NASA/Goddard Space Flight Center Scientific Visualization Studio."
- Same page (2026-10-04): "Gaia DR2: ESA/Gaia/DPAC"
- NASA media guidelines (2026-10-04): "NASA should be acknowledged as the source of the material."
- Same guidelines: "may be used without needing explicit permission" when used factually without implying endorsement. The SVS page has no per-item license statement, so commercial status is unconfirmed here.
- Re-read [page, now at its new address](https://science.nasa.gov/svs/deep-star-maps-2020/) (2026-12-26): "Scientific Visualization Studio"; "Credit: Gaia team/ESA"
- Same page (2026-12-26): still no license statement of its own

## Related

- [nasa-3d-resources](../3d/nasa-3d-resources.md)
- [poly-haven](poly-haven.md)
- [open-hdri](open-hdri.md)
