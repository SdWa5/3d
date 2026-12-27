# Standalone models

Single loudspeakers modelled by hand rather than generated from a spec, for people who asked for a file to open in
Blender. They are not part of the gear catalogue, have no spec under `specs/` and never appear in a scene. Each one is
built by its own script under [`blender/standalone/`](../blender/standalone/) and kept the sdwa5-3d way: metres, +Z up,
front faces −Y, origin at the bottom centre. So it drops into a scene next to the library's cabinets at true scale.

**These are the one binary output this repository commits.** Everything under `build/` is regenerated on demand, but
these files are the deliverable itself, and somebody who wants one should not need ddev and Blender to get it.

| Model | Type | W × H × D (m) | Basis | Files |
|-------|------|---------------|-------|-------|
| [THA 15″ Fighter horn](tha-fighter-horn-15/) | folded front-loaded horn sub, one 15″ | 0.450 × 0.873 × 0.630 | plans | `.blend`, `.glb`, two previews |
| [Community RS660](community-rs660/) | three-way trapezoid top, 1995 | 0.514 × 0.857 × 0.514 | data sheet | `.blend`, `.glb`, three previews |

Inside each `.blend` a text block named `README` lists every dimension with its basis: **D** for a figure printed on
the source, **S** for one scaled off its drawing, **E** for an estimate. The same table heads each build script.
Each folder's `README.md` names the sources and the estimates, and is also the device's page on
[sdwa5.org/docs](https://sdwa5.org/docs/build-plans/).

## Rebuilding

```bash
ddev exec blender -b --factory-startup --python blender/standalone/build_tha_fighter_15.py -- --out standalone/tha-fighter-horn-15
ddev exec blender -b --factory-startup --python blender/standalone/build_community_rs660.py -- --out standalone/community-rs660
python3 tools/check-glb.py 'standalone/*/*.glb'
```

Each build asserts that every part is a closed solid and that the union is the declared box, and it writes the
same `sdwa5_metadata` a generated model carries, so `tools/check-glb.py` checks both alike. `StandaloneModelsTest`
reads the committed `.glb` files on every `composer test`.

It draws every preview twice in the studio of [the other previews](../published/README.md#rebuilding), on the dark
ground and as `<name>-light.png` on the light one, with the same banana for scale. The numbers of that studio are in
[`studio.json`](../blender/standalone/studio.json), and the same test compares them with the lighting presets.

## Checking against the drawings

The drawings the models were traced from are third-party and are not committed, neither as files nor packed into a
committed `.blend`. `--ref <dir>` brings them back for a check: the build then packs them as half-transparent,
true-scale image empties into the `Reference` collection and renders ortho views of the model into the same directory,
for an overlay. Write such a build to a scratch directory, never over the committed files.

```bash
# RS660: both data sheet pages at 400 dpi, then 1 px = 1 mm crops
pdftoppm -r 400 -png biamp_data_sheets_community_rs660_jun21.pdf page
ffmpeg -i page-1.png -vf "crop=664:1118:1833:625,scale=514:857:flags=area,format=gray" front-ref.png
ffmpeg -i page-2.png -vf "crop=395:659:1904:1495,scale=514:857:flags=area,format=gray" side-ref.png

# Fighter: the side section out of the plan image
ffmpeg -i 15-fighter.jpg -vf "crop=535:650:0:55" side-view.png
```

## Licence

Each folder's README names the rights of its device. SdWa5's own models and plans are under CC BY-SA 4.0 like the rest
of this repository's data.
