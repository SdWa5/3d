# Flexy folded horn

![The Flexy](preview-closed.png)
![The Flexy with a banana for scale](preview-scale.png)

A [folded horn subwoofer with ports](../../docs/enclosures/README.md#folded-horn-hybrid) for one 18″ driver, 591 × 763 ×
964 mm. The design is MrFlexySMP's. He also drew
[two versions without ports](../../docs/sources.md#the-flexy-and-its-two-versions-without-ports), a smaller single
and a double 18″.

| | |
|---|---|
| Build plan | [English](build-plan-rev-e-en.pdf) · [German](bauplan-rev-e-de.pdf), 26 sheets A3 |
| Cut list | [Drawn on two sheets](#build-and-cut-plan) of 2500 × 1250 mm · [CSV](flexy-cutlist.csv) |
| 3D model | [Turn it in the browser](https://3dviewer.net/#model=https://raw.githubusercontent.com/SdWa5/3d/main/published/flexy-folded-horn-hybrid/flexy-folded-horn-hybrid.glb) · [GLB](flexy-folded-horn-hybrid.glb) · [CAD](#cad) |
| Credits | Design by [MrFlexySMP](https://www.youtube.com/watch?v=64m3NYRPHXs), CAD and build plan by [Oliver Ripper](https://github.com/Oletarier/bassw-rfel-folded-horn) |
| At SdWa5 | [Number and power](https://sdwa5.org/Hardware/) · [Drivers](#drivers) |

## Inside

![The Flexy cut open, seen from the side](section.svg)
![The Flexy cut open in 3D](cutaway.webp)

The dashed lines show the ways of the sound. The horn is blue, the port green and the chamber behind the cone orange.
The braces and the frame are left out.

## Drivers

Ours carry the Eighteen Sound 18NLW9601 ([data sheet](https://www.eighteensound.it/en/products/lf-driver/18-0/8/18NLW9601.pdf)) or its
forerunner, the 18NLW9600 ([data sheet](https://images.static-thomann.de/pics/atg/atgdata/document/specs/237905.pdf)).
We recone both with the kit of the 18NLW9601, because the one of the older driver is no longer available.

### Driver sensitivity

Each row describes one driver. Power is the maker's nominal or AES rating. The frequency range describes
the driver's response, not the recommended crossover. Sensitivity is the maker's rating at 2.83 V and 1 m.
Loudspeaker Database lists 1 W at 1 m in an infinite baffle. Different test conditions can give different numbers.

| Driver | Rated power | Frequency range | Impedance | Sensitivity | Other source |
|---|---|---|---|---|---|
| 18NLW9601 | 1800 W nominal | 30–2300 Hz | 8 Ω | 96 dB | [94.9 dB, Loudspeaker Database](https://loudspeakerdatabase.com/18Sound/18NLW9601_8%CE%A9) |
| 18NLW9600 | 1800 W AES | 32–2500 Hz | 8 Ω | [96.5 dB, earlier sheet](https://images.thomann.de/pics/prod/237905_datasheet.pdf) | [97 dB, later maker's sheet](https://en.toutlehautparleur.com/media/catalog/product/datasheet/eighteen_sound/18NLW9600-8.pdf) |

The two 18NLW9600 figures come from different editions of the same manufacturer's data.
They describe the original driver. A reconed unit needs its own measurement.

## Build and cut plan

The build plan has 26 sheets A3, [in English](build-plan-rev-e-en.pdf) and [in German](bauplan-rev-e-de.pdf). The last
one holds the parts list, the cut list and the recommended stock sizes.

Two sheets of 18 mm multiplex hold every part, and larger sheets take the same plan. All cuts run from edge to edge, with
4 mm for the blade and 10 mm of trim around each sheet. Each number is the part's page in the build plan, and number 22,
the only one without its size, is 140 × 60 mm. Parts without a fill are optional, and the lid comes from the cut-out of
the top panel.

![Cut plan of the Flexy, sheet 1 of 2](cut-plan-1.svg)
![Cut plan of the Flexy, sheet 2 of 2](cut-plan-2.svg)

[`flexy-cutlist.csv`](flexy-cutlist.csv) is the cut list for import into
[cutlistoptimizer.com](https://www.cutlistoptimizer.com/), in the columns `Length,Width,Qty,Material,Label,Enabled`.
Blanks are rounded up to whole millimetres, the optional parts are imported disabled, and the lid has no row of its own.

The build plan is revision E of 26.12.2026. This is what changed since an older print:

- Revision B added the sheet numbers, part names, the paper size in every scale field and the notes on the optional
  parts.
- Revision C states the material, 18 mm multiplex, on the cover and on every sheet. It also appends sheet 26.
- Revision D credits MrFlexySMP's video on the cover and in the PDF metadata.
- Revision E links the video that shows this cabinet. Revision D linked his double 18″ without ports. The drawings and
  the parts are the same.

## Files

- [`flexy-folded-horn-hybrid.glb`](flexy-folded-horn-hybrid.glb) is the SdWa5 build of the cabinet, including its
  castors and fittings. Its metadata names MrFlexySMP's video as `clone_of.url`.

## CAD

| File | What it is | By |
|------|------------|----|
| [`subwoofer-v28.obj`](cad/subwoofer-v28.obj) | The design's full-scale CAD in millimetres, 24 bodies, 573 mm wide because it models one side wall. The parts list was measured on it. The same file is in [Oliver Ripper's repository](https://github.com/Oletarier/bassw-rfel-folded-horn) | Oliver Ripper |
| [`subwoofer-v28.x`](cad/subwoofer-v28.x) | The same model as a DirectX export | Oliver Ripper |
| [`subwoofer-v28-both-side-walls.obj`](cad/subwoofer-v28-both-side-walls.obj) | A FreeCAD re-export with the second side wall added, 588 mm wide. It is the only complete full-scale model | SdWa5, from Oliver Ripper's CAD |
| [`flexy-1to10.stl`](cad/flexy-1to10.stl) | The 1:10 print model in centimetres, watertight and 2824 faces. The spec's `mesh_override` | SdWa5, from Oliver Ripper's CAD |
| [`horn-extension.FCStd`](cad/horn-extension.FCStd) | A horn extension for the Flexy in FreeCAD, 2023 | SdWa5 |
| [`horn-extension.xlsx`](cad/horn-extension.xlsx) | Its calculation, with the horn segments and the cut sizes | SdWa5 |

## Measurements

One cabinet, measured indoors on 2026-09-29 with the mic about 1 m in front of it and played full range, stays within
about 4 dB of flat from 40 to 125 Hz and is 19 dB down at 31.5 Hz. One mic position in a room can move a band below
300 Hz by several dB.

![Level of the Flexy, the SKRAM and the Achenbach 18 at 1 m](https://sdwa5.org/docs/dsp/speakers/flexy-folded-horn-hybrid-level.svg)

0 dB is each curve's own mean from 40 to 125 Hz. The measurements page lists
[the numbers](https://sdwa5.org/docs/dsp/measurements.html#s2-subs).

On 2026-12-17 a Flexy and a SKRAM played one after the other on the same spot in a hall, with the same signal and
without a low-pass. On average the Flexy was about 4 dB louder from 40 to 125 Hz, and it was 8 dB quieter at 31.5 Hz.

![Level of a Flexy and a SKRAM on the same spot in a hall](https://sdwa5.org/docs/dsp/speakers/flexy-folded-horn-hybrid-hall.svg)

0 dB is the Flexy's mean from 40 to 125 Hz. Each curve is the mean of three mics on the floor, 2 and 4 m away. The
hall sessions show [each mic alone](https://sdwa5.org/docs/dsp/hall-sessions.html#flexy) and a second Flexy on that
spot, 0.1 dB apart from the first on average.

On 2026-12-18 two Flexy played in our stack in the same hall, with two SKRAM and two tops. Each pair played alone,
through [its filters](#filters) and at the level it has in our system. From 40 to 125 Hz both pairs of subs were about
equally loud on average, and at 31.5 Hz the Flexy were about 20 dB quieter.

![Level of two Flexy, two SKRAM and two tops of our stack in a hall](https://sdwa5.org/docs/dsp/speakers/flexy-folded-horn-hybrid-stack.svg)

0 dB is the mean of the tops from 1 to 4 kHz at each mic. Each curve is the mean of three mics on stands, 5 and 10 m
away, smoothed over a third of an octave. The hall sessions show
[each mic alone](https://sdwa5.org/docs/dsp/hall-sessions.html#set-flexy-both-wiz).

On 2026-12-19 twelve Flexy played at the event Krampustek, with two SKRAM, two tops and the same filters. From 40 to
125 Hz the Flexy were about 10 dB louder than the SKRAM.

![Level of twelve Flexy, two SKRAM and two tops at Krampustek](https://sdwa5.org/docs/dsp/speakers/flexy-folded-horn-hybrid-krampustek.svg)

This graph is made like the one above, with the mics 5 and 9 m away. The tops stood side by side in the hall and about
3 m apart at Krampustek, which alone lifts both kinds of subs by about 2.5 dB here. The Krampustek sessions show
[each group against the hall](https://sdwa5.org/docs/dsp/krampustek-sessions.html#sub-groups).

## Filters

The Flexy gets these filters in our system. The curves show the processing alone, without the cabinet.

![Filters of the Flexy, the SKRAM and the tops](https://sdwa5.org/docs/dsp/speakers/flexy-folded-horn-hybrid-filters.svg)

[Settings](https://sdwa5.org/docs/dsp/stack.html#stages) lists every value.

## Licence

The Flexy design is MrFlexySMP's, from the video [\[Plan\] 145dB Subwoofer Folded Horn](https://www.youtube.com/watch?v=64m3NYRPHXs).
The CAD model and the build plan are by Oliver Ripper, and SdWa5 bought them together with the full rights. The horn
extension and the derived meshes in `cad/` are SdWa5's own work. All of it is published here under CC BY-SA 4.0 like
the rest of this repository's data.
