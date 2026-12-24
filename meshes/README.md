# Override meshes and front images

Two spec keys point at files in here, and **nothing in this directory is committed** except this README. Override
meshes are third-party CAD and front images are as often as not somebody else's photograph (see
[`../docs/sources.md`](../docs/sources.md#licensing)), so the repository references both by path
instead of carrying them. CAD that may be published, because SdWa5 drew it or holds its rights, is committed in
[`../published/<id>/cad/`](../published/README.md) instead, and its spec points there.

| Key | What it is | What happens without the file |
|---|---|---|
| `mesh_override` | a real mesh replacing the generated shell | the generated block is built instead |
| `front_image` | a photograph of the cabinet's front, for a cabinet with no interior | the front stays plain |

A spec naming a file this checkout does not have is therefore **normal, not an error**:
`specs:validate` warns and `models:build` carries on. Fetch what you want and rebuild.

**Front images are additionally off unless asked for.** `models:build --front-images` applies them;
without the switch every cabinet is built plain even when its spec names a photograph. Flipping the
switch rebuilds the affected models on its own.

The size matters. PSL's front drawings are **1 px = 1 cm**, and the validator uses that to compare the
image against `geometry.dimensions_m` on both axes, so a photograph of the wrong cabinet is caught
rather than silently stretched. A file at another scale says so with `px_per_cm`.

## Fetching from the SdWa5 Shared Drive

Needs the read-only `SdWa5` rclone remote — see
[`../docs/inventory.md`](../docs/inventory.md#drive-access).

```bash
E="SdWa5:Hardware/Speaker Enclosures _ Lautsprecher-Gehäuse"

# Our own photographs of the Flexy wall and the full rig, which the Flexy and Tecnare specs cite
rclone copy "$E/MrFlexySMPs Folded Horn Hybrid/photo-flexy-wall.png" meshes/sdwa5/
rclone copy "$E/MrFlexySMPs Folded Horn Hybrid/photo-full-rig.png" meshes/sdwa5/

# Sepp's tops and subs, which docs/sources.md cites for the green of the Eighteen Sound 2-way's port tubes
rclone copy "$E/18sound/photo-sepp-tops-subs.png" meshes/sdwa5/

# PSL's photo of its ESX and EF 6, which both specs cite
rclone copy "$E/setups/PSL/photo-2026-10-01.jpeg" meshes/psl/
# PSL's print file "Krampus Gesamt.png", the front_image of deco-panel-8x2-03
rclone copy "$E/setups/PSL/deco-panel-front.png" meshes/psl/
# PSL's earlier print file, 1978 x 600 px, which the PNG replaced in 0.136.0 and nothing uses
rclone copy "$E/setups/PSL/deco-panel-front.jpg" meshes/psl/

# Innschleife's photo, which the wsx-18, sbh-18, kicker-15, tms2 and tms4 specs cite
rclone copyto "$E/setups/innschleife-photo-2026-09-19.jpeg" meshes/innschleife/photo-2026-09-19.jpeg
```

The photographs are evidence for the specs. Only `deco-panel-front.png` is built into a model, as a front image.
After fetching a mesh or a front image, rebuild the model it belongs to:

```bash
ddev exec bin/console models:build --id=<id> -f
ddev exec bin/console scene:build && ddev exec bin/console scene:render full-rig
```

## What is available, per device

| Device | Source in Drive | Usable? |
|--------|-----------------|---------|
| `flexy-folded-horn-hybrid` | **Committed**, in [`published/flexy-folded-horn-hybrid/cad/`](../published/flexy-folded-horn-hybrid/cad/), because SdWa5 owns the rights. Nothing to fetch | `flexy-1to10.stl` (1:10, watertight, 2824 faces) is the `mesh_override`: `units: cm`, `rotate_deg: [90, 0, 90]`, 3 mm narrower than spec. `subwoofer-v28.obj` has the horn but is a non-watertight shell with one side wall |
| `achenbach-18` | **Committed**, in [`published/achenbach-18/cad/`](../published/achenbach-18/cad/), because SdWa5 drew it. Nothing to fetch | `achenbach-18.stl` is the `mesh_override`, meshed from `achenbach-18.FCStd` |
| `eighteensound-2way-15` | **Committed**, in [`published/eighteensound-2way-15/cad/`](../published/eighteensound-2way-15/cad/), because SdWa5 drew it. Nothing to fetch | `eighteensound-2way-15.stl` is the `mesh_override`, meshed from `eighteensound-2way-15.FCStd` |
| `skram` | Josh Ricci's [SKRAM DIY Package](https://www.jwsound.live/designs/riccis-skram-subwoofer) is a public [zip download](https://drive.google.com/file/d/1FEIZzg-jLDTtxQ3lSJsaEyAMDtmdip2P/view) | Its `STEP Files/SKRAM 3D.step` is our `meshes/skram.step`, byte for byte. Saved as that name and meshed as below, it gives the `mesh_override` `meshes/skram.stl`. Not committed until Josh Ricci agrees, see SPEC-19 in [`../TODO.md`](../TODO.md) |
| `tecnare-m2122` | — | No 3D anywhere; datasheet line drawings only |
| `self-built-top-2x12` | — | No 3D of the cabinet; photographs only |

## Converting CAD — `ddev mesh-convert`

Blender reads none of `.FCStd`, `.step`, `.f3d` or `.SLDPRT`, so CAD has to be meshed first:

```bash
ddev mesh-convert meshes/skram.step                 # → meshes/skram.stl
ddev mesh-convert published/achenbach-18/cad/achenbach-18.FCStd published/achenbach-18/cad/achenbach-18.stl
```

It prints the bounding box in millimetres, which is what you need to choose `units` and
`rotate_deg` for the spec. Then:

```bash
ddev exec bin/console models:build --id=<id> -f
```

The builder refuses the mesh if it disagrees with the spec's declared dimensions, so a wrong
`units` or `rotate_deg` fails loudly instead of producing a mis-scaled cabinet.

### Why it is a ddev *host* command

`bin/console` runs inside the web container, which has no docker — and FreeCAD lives in a container
because installing it into the ddev image would add well over a gigabyte for a step run rarely.
`ddev mesh-convert` therefore executes on the host, where docker is. Override the image with
`MESH_CONVERT_IMAGE` if you prefer another.

Two things learned the hard way, both handled by the script:

* FreeCAD resolves `HOME` through `getpwuid` and dies with *"Getting HOME path from system failed!"*
  for a uid with no passwd entry, so it runs as root and chowns the output back.
* `FreeCAD.open()` only understands `.FCStd`; STEP and IGES go through the `Import` module.
  [`../tools/freecad-export.py`](../tools/freecad-export.py) dispatches on the extension.

It also exports **solids only**. A FreeCAD document is full of datum planes and axes, and meshing
those inflates the bounding box — which then fails the dimension check for no real reason.

A large `.FCStd` can be slow: `achenbach-18.FCStd` (3.8 MB of BREP) did not finish inside ten
minutes, while the 18sound file took about two. Give it time, or export from a FreeCAD GUI instead.
