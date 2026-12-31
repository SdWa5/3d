# Published models

The public package of a device, committed so that a link to it keeps working. A folder here holds the model, its
pictures, the CAD the model is built from and, where one exists, its build plan and cut list. Everything else the
builder writes goes to `build/` and is regenerated on demand. A device belongs here when something outside this
repository points at it, for example a QR code on a build plan, when its design is SdWa5's own, or when its source CAD
may be published, because it is SdWa5's own drawing or its rights are recorded. The SKRAM has only its page and
its pictures here, because its CAD is Josh Ricci's.

Each speaker page lists individual driver ratings and their test conditions separately from measurements of the
finished box. [Sources](../docs/sources.md) records the data sheets and comparison catalogues.

Each folder's `README.md` is also the device's page on
[sdwa5.org/docs](https://sdwa5.org/docs/build-plans/). A new folder gets its page with a line in
[`scripts/site/catalog.mjs`](https://github.com/SdWa5/docs/blob/main/scripts/site/catalog.mjs) of `SdWa5/docs`.

Unlike [`standalone/`](../standalone/README.md), these models are not modelled by hand. Each `.glb` is the plain
output of `models:build` for the spec of the same id. A speaker with a grille stands open in `<id>.glb` and wears it
in `<id>-grille.glb`. Source CAD sits in a `cad/` subfolder, and only CAD whose
licence is recorded in [`docs/sources.md`](../docs/sources.md#licensing) is committed.

| Model | Spec | W × H × D (m) | Files |
|-------|------|---------------|-------|
| [Flexy Folded Horn Hybrid](flexy-folded-horn-hybrid/) | [`flexy-folded-horn-hybrid.yaml`](../specs/speakers/sdwa5/flexy-folded-horn-hybrid.yaml) | 0.591 × 0.763 × 0.964 | `.glb`, pictures, build plan EN and DE, cut plan, cut list CSV, CAD |
| [SKRAM](skram/) | [`skram.yaml`](../specs/speakers/sdwa5/skram.yaml) | 0.610 × 0.914 × 0.813 | pictures |
| [SdWa5 2×12″ Top](self-built-top-2x12/) | [`self-built-top-2x12.yaml`](../specs/speakers/sdwa5/self-built-top-2x12.yaml) | 0.500 × 0.960 × 0.520, not measured | `.glb`, pictures |
| [Achenbach 18](achenbach-18/) | [`achenbach-18.yaml`](../specs/speakers/sepp/achenbach-18.yaml) | 0.600 × 0.600 × 0.700 | `.glb`, also with the grille, pictures, CAD |
| [Eighteen Sound 2-Way 15″](eighteensound-2way-15/) | [`eighteensound-2way-15.yaml`](../specs/speakers/sepp/eighteensound-2way-15.yaml) | 0.466 × 0.836 × 0.427 | `.glb`, pictures, CAD |

The cover of the Flexy's build plan carries two QR codes. One opens the `.glb` in
[3dviewer.net](https://3dviewer.net/#model=https://raw.githubusercontent.com/SdWa5/3d/main/published/flexy-folded-horn-hybrid/flexy-folded-horn-hybrid.glb),
the other opens the Flexy's folder. So the file name and the folder name are fixed for as long as printed plans exist.

## Other Flexy resources

| Resource | Link |
|----------|------|
| MrFlexySMP's design video | https://www.youtube.com/watch?v=64m3NYRPHXs |
| His two versions without ports, a single and a double 18″ | [compared in the sources](../docs/sources.md#the-flexy-and-its-two-versions-without-ports) |
| The spec (dimensions, weight, drivers, count) | [`specs/speakers/sdwa5/flexy-folded-horn-hybrid.yaml`](../specs/speakers/sdwa5/flexy-folded-horn-hybrid.yaml) |
| The plan generator and the parts data | [`tools/flexy-plan/`](../tools/flexy-plan/) |
| The original plan as bought | [`tools/flexy-plan/original.pdf`](../tools/flexy-plan/original.pdf) |
| Sources and rights | [`docs/sources.md`](../docs/sources.md) |
| Drive folder with the design video copy, a front view and two photos of our rig (SdWa5 members) | https://drive.google.com/drive/folders/1XdZACErorGMSUiMl0TZeQFCY4FON4Mjr |
| Cabinet comparison and efficiency sheet (SdWa5 members) | https://docs.google.com/spreadsheets/d/15yo5IYkhrUXI_YFDnhXNwVoykogJKv4TkT4kepfMjbA |
| 1:10 print variants for the merch case (SdWa5 members) | Drive `Medien/Bildbearbeitung/Merch/CAD/3D Print Smoking paper rolls case - 3381901/files/` |

## Rebuilding

A package with a `cad/` builds from it, because its spec's `mesh_override` points there. Any checkout therefore builds
the real cabinet rather than the generated block. The SdWa5 2×12″ top has no CAD and is generated from the numbers in
its spec, so its `.glb` and its pictures are built again when those change.

```bash
ddev exec bin/console published:build <id>          # without an id: every package
python3 tools/check-glb.py 'published/*/*.glb'
```

It builds the model, draws the pictures and replaces the `.glb` files. The pictures are 1200 × 900 from the default
camera:

| Picture | What it shows |
|---------|---------------|
| `preview-closed.png` | The speaker, on its page and wherever it is listed |
| `preview-grille.png` | The same with the grille on, when its spec has one |
| `preview-scale.png` | The same with a banana [for scale](../docs/scenes.md#for-scale), on its page only |

Each stands on the dark stage, and as `<name>-light.png` on a light ground for pages in light mode.
[sdwa5.org/docs](https://sdwa5.org/docs/build-plans/) shows the one that fits. `section` and `cutaway` are the speaker
cut open, which [`tools/enclosures/draw.sh`](../docs/blender.md#drawing-enclosures-cut-open) draws.

A model file is only replaced and never added, so a package without one stays without. The first one of a new package
is copied from `build/glb/` by hand.

A FreeCAD model is meshed into its STL as [`meshes/README.md`](../meshes/README.md#converting-cad--ddev-mesh-convert)
describes.

```bash
ddev mesh-convert published/<id>/cad/<id>.FCStd published/<id>/cad/<id>.stl
```

The Flexy's build plan is written by `tools/flexy-plan/` over the original plan `tools/flexy-plan/original.pdf`. The
parts data lives in `tools/flexy-plan/parts.json` alone, and the CSV, the drawn cut plan and sheet 26 are generated
from it. The script
needs the Liberation Sans fonts and is byte-reproducible for a given `--date`.

```bash
python3 -m venv tools/flexy-plan/.venv
tools/flexy-plan/.venv/bin/pip install -r tools/flexy-plan/requirements.txt
cd tools/flexy-plan
.venv/bin/python build.py original.pdf ../../published/flexy-folded-horn-hybrid/build-plan-rev-e-en.pdf en
.venv/bin/python build.py original.pdf ../../published/flexy-folded-horn-hybrid/bauplan-rev-e-de.pdf de
python3 parts.py > ../../published/flexy-folded-horn-hybrid/flexy-cutlist.csv
.venv/bin/python cut_plan.py ../../published/flexy-folded-horn-hybrid
```

## Licence

Each folder's README names the rights of its device. SdWa5's own models and plans are under CC BY-SA 4.0 like the rest
of this repository's data.
