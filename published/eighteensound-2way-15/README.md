# Eighteen Sound 15″ 2-way top

![The Eighteen Sound 2-way](preview-closed.png)
![The Eighteen Sound 2-way with a banana for scale](preview-scale.png)

A 15″ two-way [bass reflex](../../docs/enclosures/README.md#bass-reflex) top built from Eighteen Sound's published 15″ 2 Ways
Kit. SdWa5 drew the FreeCAD model. Its outer box of
465.6 × 836 × 426.8 mm is the authority for the spec, because the drawings' 420, 800 and 335 mm are measured inside the
overhanging top and bottom panels.

| | |
|---|---|
| Build plan | [Eighteen Sound's kit](https://eighteensound.it/media/W1siZiIsIjIwMjUvMDEvMDgvMTBfNTdfNTBfNjE2XzE4c291bmRfMTVfMndheXMucGRmIl1d), 18 pages |
| 3D model | [Turn it in the browser](https://3dviewer.net/#model=https://raw.githubusercontent.com/SdWa5/3d/main/published/eighteensound-2way-15/eighteensound-2way-15.glb) · [GLB](eighteensound-2way-15.glb) · [CAD](#cad) |
| Credits | Design by [Eighteen Sound](https://www.eighteensound.it/), CAD by SdWa5 |
| At SdWa5 | [Number and power](https://sdwa5.org/Hardware/) · [Drivers](#drivers) |

## Inside

![The Eighteen Sound 2-way cut open, seen from the side](section.svg)
![The Eighteen Sound 2-way cut open in 3D](cutaway.webp)

The dashed lines show the ways of the sound. The horn is blue, the port green and the chamber behind the cone orange.
The port stands behind the cut. The front edges of the top and bottom panels are bowed and drawn straight here.

## Drivers

Ours carry the drivers and the horn of the kit.

| Part | Name |
|------|------|
| LF driver, 15″ | Eighteen Sound 15W700 ([data sheet](https://www.eighteensound.it/en/products/lf-driver/15-0/8/15W700.pdf)) |
| HF driver, 1.4″ exit | Eighteen Sound ND1460 ([data sheet](https://www.eighteensound.it/en/products/hf-driver/1-4/8/ND1460.pdf)) |
| Horn, 60° × 50° | Eighteen Sound XT1464 ([data sheet](https://www.eighteensound.it/en/products/horn/1-4/0/XT1464.pdf)) |

## Files

- [`eighteensound-2way-15.glb`](eighteensound-2way-15.glb) is the SdWa5 build of the cabinet, with the XT1464 horn, the
  woofer in its frame and the two bent port tubes.

## CAD

| File | What it is | By |
|------|------------|----|
| [`eighteensound-2way-15.FCStd`](cad/eighteensound-2way-15.FCStd) | The FreeCAD model with the octagonal horn cut-out, the Ø353 mm driver hole and two Ø100 mm ports | SdWa5 |
| [`eighteensound-2way-15.stl`](cad/eighteensound-2way-15.stl) | Its solids meshed with `ddev mesh-convert`, in millimetres. The spec's `mesh_override` | SdWa5 |

## Measurements

SdWa5 has not measured this cabinet yet.

## Licence

The design is Eighteen Sound's. The FreeCAD model and the mesh derived from it are SdWa5's own drawings, published under
CC BY-SA 4.0.
