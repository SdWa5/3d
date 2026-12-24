# Scale models

The [exporter](../blender/export_print.py) reads one speaker GLB and writes a binary STL under
`build/print/`. The GLB carries the actual fittings and bevels. The script keeps the equipment library
at full size. It scales the export from metres to millimetres by `1000 / N` for `1:N` and puts the lowest
point on the bed, with the speaker upright and its front facing −Y. Open the STL in millimetres at 100%.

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
   a size change over two voxels or a failed STL edge check.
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
