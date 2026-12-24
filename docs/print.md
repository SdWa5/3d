# Scale models

The [exporter](../blender/export_print.py) reads one speaker GLB and writes a binary STL under
`build/print/`. The GLB carries the actual fittings and bevels. The script keeps the equipment library
at full size. It scales the export from metres to millimetres by `1000 / N` for `1:N` and puts the lowest
point on the bed, with the speaker upright and its front facing −Y. Open the STL in millimetres at 100%.

## Pick a scale

`--scale` takes any `1:N`, so a model can join the figures, cars or stage set it stands beside. 1:12 is a good
start. It is the standard dollhouse scale, our own miniatures use it, and an 18 mm panel is still 1.5 mm thick.

| Scale | Common for | Flexy | SdWa5 2×12″ top | 18 mm panel |
|-------|------------|-------|-----------------|-------------|
| 1:6 | 12-inch figures, fashion dolls | 98.0 × 127.2 × 182.0 | 82.8 × 160.0 × 86.7 | 3.0 |
| 1:10 | RC cars, 7-inch action figures | 58.8 × 76.3 × 109.2 | 49.7 × 96.0 × 52.0 | 1.8 |
| 1:12 | Dollhouses, 6-inch action figures | 49.0 × 63.6 × 91.0 | 41.4 × 80.0 × 43.3 | 1.5 |
| 1:18 | Large die-cast cars, 3¾-inch action figures | 32.7 × 42.4 × 60.7 | 27.6 × 53.3 × 28.9 | 1.0 |
| 1:24 | Car kits, half-scale dollhouses, Playmobil | 24.5 × 31.8 × 45.5 | 20.7 × 40.0 × 21.7 | 0.75 |
| 1:25 | Theatre set models | 23.5 × 30.5 × 43.7 | 19.9 × 38.4 × 20.8 | 0.72 |
| 1:32 | Slot cars, toy soldiers, gauge 1 railways | 18.4 × 23.8 × 34.1 | 15.5 × 30.0 × 16.2 | 0.56 |
| 1:35 | Military kits | 16.8 × 21.8 × 31.2 | 14.2 × 27.4 × 14.9 | 0.51 |
| 1:43 | Die-cast cars | 13.7 × 17.7 × 25.4 | 11.6 × 22.3 × 12.1 | 0.42 |
| 1:48 | Lego figures, US O gauge railways | 12.3 × 15.9 × 22.8 | 10.4 × 20.0 × 10.8 | 0.38 |
| 1:50 | Die-cast trucks, architectural models | 11.8 × 15.3 × 21.8 | 9.9 × 19.2 × 10.4 | 0.36 |
| 1:64 | Small die-cast cars, S gauge railways | 9.2 × 11.9 × 17.1 | 7.8 × 15.0 × 8.1 | 0.28 |
| 1:87 | H0 railways | 6.8 × 8.8 × 12.6 | 5.7 × 11.0 × 6.0 | 0.21 |

All sizes are in millimetres, width × height × depth of the direct STL. A 0.4 mm nozzle prints lines 0.45 mm wide
and [no thinner wall](https://help.prusa3d.com/article/modeling-with-3d-printing-in-mind_164135), so from 1:43 on a
panel needs a finer nozzle or a resin printer. For a figure of unknown scale, divide 1800 mm by its height. One of
150 mm is 1:12.

The uses come from Wikipedia's [list of scale model sizes](https://en.wikipedia.org/wiki/List_of_scale_model_sizes).
Gauge 1, S and H0 are also fixed in [NEM 010](https://www.morop.org/images/NEM_register/NEM_E/nem010_en_2011.pdf),
the European norm for model railways.

## Try a published model

From the repository root, with Blender on the path, run

```sh
blender --background --factory-startup --python-exit-code 1 --python blender/export_print.py -- \
  --id flexy-folded-horn-hybrid --scale 1:10 --published
```

This writes `build/print/flexy-folded-horn-hybrid-1to10.stl`. The
[published Flexy](../published/flexy-folded-horn-hybrid/README.md) measures 58.8 × 76.3 × 109.2 mm
(width × height × depth) at 1:10. Its CAD is 3 mm narrower than the plan at full size and its castors
extend behind the box. Scaling the nominal 591 × 763 × 964 mm cabinet would miss both details.

## Build from a spec

For the Tecnare, build the speaker and then export a one-piece version for the slicer.

```sh
ddev exec bin/console models:build --id=tecnare-m2122 -f
ddev exec blender --background --factory-startup --python-exit-code 1 --python blender/export_print.py -- \
  --id tecnare-m2122 --scale 1:12 --solid
```

The result is `build/print/tecnare-m2122-1to12-solid.stl`. The 960 mm cabinet stands 80 mm high at
1:12 and 96 mm at 1:10. Omit `--solid` for the direct geometry. Use `--published` only for a model in
the [published collection](../published/README.md). Otherwise rebuild after any spec, mesh or builder change.
Use `--python-exit-code 1` so an exception fails the command. A failed export leaves any previous STL in place.

For `--id skram`, first supply [the local CAD](../meshes/README.md). A preview can fall back to a plain
block. The exporter refuses that build. The [rails](sources.md#skram-cabinet-and-rails) add 1 mm to
both width and height at 1:10 compared with the miniatures made without them. Keep third-party meshes
and exports local. The publication and sales questions in [SPEC-19](../TODO.md) are still open.

## What to check

1. **Direct STL.** This preserves the drawing, including thin surfaces such as the Tecnare cones.
   The exporter reads back the STL, checks the bed and each extent to 0.001 mm and reports how many
   edges have other than two incident triangles. A warning means the drawing needs work before printing.
2. **Solid STL.** The optional pass gives open accessories a 1.2 mm wall, joins the parts, reconstructs
   the surface on a voxel grid and reduces the triangle count to about a tenth. The voxel size is
   0.2 mm or the longest extent divided by 512, whichever is larger. This rounds edges and can close
   small gaps. The pass rejects disconnected shells, non-manifold vertices, non-positive volume,
   a size change over two voxels or a failed STL edge check. It still refuses the Achenbach 18 below 1:18 (TOOL-30)
   and the 2×12″ top at 1:6, 1:18, 1:43 and 1:64 (TOOL-34 in the [TODO](../TODO.md)). The direct STL works at every
   scale of the table.
3. **Slicer and test print.** Inspect the horn mouths, braces, wheels, wall thickness and support access.
   Check for lost details and intersections. Print a sample before quoting a series. A one-piece shell
   does not preserve the clearances of a separate snap-in front or the hollowing of a material-saving print.

For comparison, the two-part 1:10 Tecnare prototype uses four 2.4 mm pins in 2.7 mm sockets. This gives
0.15 mm clearance per face. Scaling that joint directly to 1:12 would leave 0.125 mm. Keep the fit as
a separate design parameter and test it on the target printer.

## Regression checks

```sh
python3 -B -m unittest discover -s .github/tests -p test_export_print.py -v
python3 tools/check-glb.py 'published/*/*.glb'
```

The unit tests run without Blender. For an end-to-end check, run both examples above, verify the
printed dimensions and confirm the solid export reports zero edges with other than two faces.
