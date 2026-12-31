# Achenbach 18″ subwoofer

![The Achenbach 18](preview-closed.png)
![The Achenbach 18 with its grille](preview-grille.png)
![The Achenbach 18 with a banana for scale](preview-scale.png)

An 18″ [bass reflex](../../docs/enclosures/README.md#bass-reflex) subwoofer of the Achenbach design, 600 × 600 × 700 mm. SdWa5
drew the FreeCAD model, whose panel geometry matches the panel sizes Achenbach publishes.

| | |
|---|---|
| Build plan | [Achenbach's plan](https://lsv-achenbach.de/images/lautsprecher/plaene/pdf/18-195l.pdf) with a parts list, in German |
| 3D model | [Turn it in the browser](https://3dviewer.net/#model=https://raw.githubusercontent.com/SdWa5/3d/main/published/achenbach-18/achenbach-18.glb) · [with its grille](https://3dviewer.net/#model=https://raw.githubusercontent.com/SdWa5/3d/main/published/achenbach-18/achenbach-18-grille.glb) · [GLB](achenbach-18.glb) · [GLB with its grille](achenbach-18-grille.glb) · [CAD](#cad) |
| Credits | Design by [Achenbach](https://lsv-achenbach.de/), CAD by SdWa5 |
| At SdWa5 | [Number and power](https://sdwa5.org/Hardware/) · [Drivers](#drivers) |

## Inside

![The Achenbach 18 cut open, seen from the side](section.svg)
![The Achenbach 18 cut open in 3D](cutaway.webp)

The dashed lines show the ways of the sound. The ports are green and the chamber behind the cone is orange. The ports
stand in the corners, behind the cut.

## Drivers

Ours carry the B&C 18TBW100 ([data sheet](https://www.bcspeakers.com/en/products/lf-driver/18-0/8/18tbw100)).

### Driver sensitivity

Each row describes one driver. Power is the maker's nominal or AES rating. The frequency range describes
the driver's response, not the recommended crossover. Sensitivity is the maker's rating at 2.83 V and 1 m.
Loudspeaker Database lists 1 W at 1 m in an infinite baffle. Different test conditions can give different numbers.

| Driver | Rated power | Frequency range | Impedance | Sensitivity | Other source |
|---|---|---|---|---|---|
| 18TBW100 | 1500 W nominal | 35–1000 Hz | 8 Ω | 96 dB | [94 dB, Loudspeaker Database](https://loudspeakerdatabase.com/BC/18TBW100_8%CE%A9) |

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
