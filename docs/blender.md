# Blender

## Version

**4.3.2**, pinned on both sides:

* in the ddev web container, installed from the official tarball by
  [`.ddev/web-build/Dockerfile`](../.ddev/web-build/Dockerfile)
* on your machine, for actually looking at things: `sudo apt install blender` on Debian 13 gives
  exactly 4.3.2

The pin is not pedantry — `.blend` files are version-sensitive, and a container writing a newer
format than the host can open would make the asset library unopenable. `.glb` output is
version-independent, so only `.blend` files care.

To bump: change both `ARG`s in the Dockerfile, `ddev debug rebuild`, and install the same version on
the host. If Blender then fails to start in the container, run
`ldd /opt/blender/blender | grep 'not found'` inside it — a new release occasionally needs one more
system library.

## Using the asset library

1. `ddev exec bin/console models:build && ddev exec bin/console library:build`
2. In Blender: **Preferences → File Paths → Asset Libraries → +**, point it at
   `build/library/` in this repo, name it `SdWa5`
3. Open an **Asset Browser** editor, pick the `SdWa5` library, and drag devices into your scene

Every device is a **collection asset**, so one drag brings the whole cabinet — shell, grille,
markers. Assets are filed under catalogs by category (`SdWa5/Speaker`, …) and tagged with their
category, subtype and provenance, so `provenance:estimated` can be filtered out when you want to
see only trustworthy gear.

Thumbnails are blank at first: previews cannot be rendered in background mode. Generate them once
in the GUI — select the assets in the Asset Browser and use **Asset → Generate Preview** — or just
ignore them, the names are right there.

## Building a setup

The conventions are what make this quick:

* Everything is at true scale in metres, so real-world distances just work.
* Origins are at the bottom centre of the footprint, so a cabinet dropped at z = 0 stands on the
  floor and one placed at a sub's height sits on it. Snapping (**Shift+Tab**, vertex or face) does
  the rest.
* Front faces −Y, so a cabinet rotated to aim somewhere aims where you think it does.

`build/library/sdwa5-3d.blend` also has every device instanced in a row, which makes it a decent
visual overview of the gear.

## Rendering a preview

`bin/console scene:render` does this for you with camera and lighting presets — see
[scenes.md](scenes.md#rendering). To render by hand instead, build a scene from the asset library, add
your own lighting and render normally. Two things are already taken care of:

* Rigging markers, the orange "estimated" tag and the wireframe coverage cone are **render-invisible**,
  so they will not show up in the image. The cone is the reason a device's viewport bounds look enormous
  while its exported model is still exactly its declared size.
* Materials come from one shared set, so cabinets from different specs match each other under the
  same light.

## Drawing enclosures cut open

Every type on [Speaker enclosure types](enclosures/README.md) is one small file in
[`tools/enclosures/types/`](../tools/enclosures/types/), and both of its cuts and the graph of its level are drawn from
it. A speaker with a page of its own has its file in [`cabinets/`](../tools/enclosures/cabinets/), and both of its cuts
stand on that page. [`shapes.py`](../tools/enclosures/shapes.py) explains the format and
[`response.py`](../tools/enclosures/response.py) the calculation. The tests keep a drawing from showing a box that would
not work: no panel stands in the way of the sound, a horn only widens, and volume and tuning are those of a bass box.
They also compare the calculation with the formulas of the textbook, and the page with the calculation.

[`crossover.py`](../tools/enclosures/crossover.py) draws the graph of the crossover on the page of the
[SdWa5 2×12″ top](../published/self-built-top-2x12/README.md#crossover) from the table of parts above it, and
[`circuit.py`](../tools/enclosures/circuit.py) its circuit diagram.

```bash
python3 -m venv tools/enclosures/.venv
tools/enclosures/.venv/bin/pip install -r tools/enclosures/requirements.txt
tools/enclosures/.venv/bin/python tools/enclosures/response.py scoop   # where six of them are loud
tools/enclosures/draw.sh --quick scoop   # a coarse look, in build/enclosures/render/
tools/enclosures/draw.sh scoop flexy     # the pictures of the pages, of everything when nothing is named
```

A speaker whose sizes belong to somebody else keeps its file outside this repository, and `draw.sh` takes the path of
that file. The drawing then becomes a WebP, because an SVG would state every size.

## What the build scripts do

| Script | Job |
|--------|-----|
| [`blender/build_model.py`](../blender/build_model.py) | one device: geometry, materials, metadata, export |
| [`blender/build_library.py`](../blender/build_library.py) | appends every device's collection, marks it as an asset, writes the catalog file |
| [`blender/lib/geometry.py`](../blender/lib/geometry.py) | the hexahedron shell, grille, handle recesses, markers, chamfer |
| [`blender/lib/materials.py`](../blender/lib/materials.py) | the shared material set, sRGB → linear |
| [`blender/lib/export.py`](../blender/lib/export.py) | scene reset, unit setup, custom properties, glTF/blend output |
| [`blender/standalone/`](../blender/standalone/) | one script per hand-modelled loudspeaker in [`standalone/`](../standalone/README.md), run directly rather than through the CLI, plus `common.py` for what they share |

They are always invoked through the PHP CLI (see [pipeline.md](pipeline.md)) and read a JSON build
plan — never a YAML spec directly. Running them by hand is possible but only useful for debugging:

```bash
ddev exec blender --background --factory-startup \
  --python blender/build_model.py -- --plan build/plans/top-a.json
```

`--factory-startup` is deliberate: without it a build would inherit whatever add-ons and unit
settings the person running it happens to have, and models would stop being reproducible.
