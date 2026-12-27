# Achenbach 18″ subwoofer

![The Achenbach 18](preview-closed.png)

An 18″ [bass reflex](../../docs/enclosures/README.md#bass-reflex) subwoofer of the Achenbach design, 600 × 600 × 700 mm. SdWa5
drew the FreeCAD model, whose panel geometry matches the panel sizes Achenbach publishes.

| | |
|---|---|
| Build plan | [Achenbach's plan](https://lsv-achenbach.de/images/lautsprecher/plaene/pdf/18-195l.pdf) with a parts list, in German |
| 3D model | [Turn it in the browser](https://3dviewer.net/#model=https://raw.githubusercontent.com/SdWa5/3d/main/published/achenbach-18/achenbach-18.glb) · [GLB](achenbach-18.glb) · [CAD](#cad) |
| Credits | Design by [Achenbach](https://lsv-achenbach.de/), CAD by SdWa5 |
| At SdWa5 | [Number, drivers and power](https://sdwa5.org/Hardware/) |

## With its grille

![The Achenbach 18 with its grille](preview-grille.png)

[Turn it in the browser](https://3dviewer.net/#model=https://raw.githubusercontent.com/SdWa5/3d/main/published/achenbach-18/achenbach-18-grille.glb) · [GLB](achenbach-18-grille.glb)

## Files

- [`achenbach-18.glb`](achenbach-18.glb) is the SdWa5 build of the cabinet. It stands open, so the driver is in view.
- [`achenbach-18-grille.glb`](achenbach-18-grille.glb) is the same cabinet with a grille across the whole front.

## CAD

| File | What it is | By |
|------|------------|----|
| [`achenbach-18.FCStd`](cad/achenbach-18.FCStd) | The FreeCAD model, 600 × 700 × 600 mm with the driver cut-out and corner braces | SdWa5 |
| [`achenbach-18.stl`](cad/achenbach-18.stl) | Its solids meshed with `ddev mesh-convert`, in millimetres. The spec's `mesh_override` | SdWa5 |

## Measurements

One cabinet, measured indoors on 2026-09-29 with the mic about 1 m in front of it and played full range, stays within
about 4 dB of flat from 40 to 125 Hz and is 10 dB down at 31.5 Hz. One mic position in a room can move a band below
300 Hz by several dB.

![Level of the Achenbach 18, the SKRAM and the Flexy at 1 m](https://sdwa5.org/docs/dsp/speakers/achenbach-18-level.svg)

0 dB is each curve's own mean from 40 to 125 Hz. The measurements page lists
[the numbers](https://sdwa5.org/docs/dsp/measurements.html#s2-subs).

## Licence

The design is Achenbach's. The FreeCAD model and the mesh derived from it are SdWa5's own drawings, published under
CC BY-SA 4.0.
