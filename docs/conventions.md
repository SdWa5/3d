# Conventions

The rules every model in this library follows. They exist so pieces built from different specs,
at different times, still stack, snap and scale together — without them a "library" is just a pile
of unrelated meshes.

## Units

Metres, everywhere. 1 Blender unit = 1 m, scene unit system metric, unit scale 1.0.

| Quantity | Unit | Spec field |
|----------|------|------------|
| Dimensions | m | `geometry.dimensions_m` |
| Chamfer, grille inset | m | `geometry.chamfer_m`, `appearance.grille.inset_m` |
| Rigging positions | m | `rigging.points[].position_m` |
| Weight | kg | `physical.weight_kg` |
| Driver size | inch | `audio.drivers[].size_in` |
| Coverage | degrees | `audio.coverage_deg` |

Driver sizes stay in inches because that is what they are called in the audio world — a 15" woofer
is not a 0.381 m woofer to anyone reading a spec sheet.

## Axes and orientation

* **+Z up**
* **Cabinet front faces −Y** — the direction the speaker points
* **+X is the cabinet's right**, seen from the front

This matches Blender's front view (numpad 1), which looks along +Y, so a front view shows the
speaker's front. glTF is Y-up, and the exporter converts on the way out; the scene itself stays
Z-up. Nothing in the specs ever needs to think about glTF's axes.

## Origin

`geometry.origin` decides where (0, 0, 0) sits in the finished model:

| Value | Origin at | Use for |
|-------|-----------|---------|
| `bottom-center` (default) | middle of the footprint, on the floor | anything ground-stacked |
| `rigging-point` | the first rigging point | flown cabinets |
| `geometric-center` | centre of the bounding box | odd cases; rarely what you want |

`bottom-center` is the default because it makes stacking work with no fiddling: drop a sub at
z = 0 and it stands on the floor, put a top at the sub's height and it sits on it.

### Positions are always measured from the footprint centre

Independently of `origin`, every position in a spec — rigging points above all — is given in the
**measuring frame**: middle of the footprint, on the floor, +Z up, front towards −Y. That is the
frame a tape measure gives you, and it means a position never has to be recomputed when the origin
changes. `origin` only moves the finished model; it never reinterprets the numbers.

## Naming

One name, used everywhere: spec filename == `id` == Blender collection == Blender body object ==
exported `.glb` basename. `specs/speakers/sdwa5/top-a.yaml` produces `build/glb/top-a.glb` containing a
collection `top-a`. `specs:validate` enforces the filename half of that, and duplicate ids are
rejected — two devices with one id would silently overwrite each other's model.

Ids are lowercase words separated by single dashes: `top-a`, `sub-18-horn`.

## Materials

Every model uses the same small material set, so the whole library reacts to light identically and
a colour scheme can be changed in one place:

| Material | Used for |
|----------|----------|
| `sdwa5-cabinet` | the shell and the grille frame |
| `sdwa5-grille` | the grille panel |
| `sdwa5-handle` | handle recesses |
| `sdwa5-cone` | driver cones |
| `sdwa5-horn` | horn flares |
| `sdwa5-rigging` | rigging point markers and castor brakes |
| `sdwa5-hardware` | a mast's legs, collars and winch, and castor plates and forks |
| `sdwa5-<role>-<hex>` | a baffle feature's own `color`, shared by every feature of one role and colour |
| `sdwa5-front-<hex>` | `appearance.front_color` on the front face and every opening carved into it, except a driver's bore |
| `sdwa5-sheet-<hex>` | a layout grille, drawn as flat strips |
| `sdwa5-grille-rim-<hex>` | the solid ring round a round layout grille |
| `sdwa5-coverage` | the coverage cone |
| `sdwa5-estimated` | the orange tag on guessed cabinets |

**Every visible material takes `appearance.color` unless something states its own.** A baffle feature's
`color` paints a cone's paper, a cell's back wall, a fin's plate, a grille, a plug or the driver at a horn's
throat, and `appearance.front_color` paints the front face with every opening carved into it. A driver's bore stays
the cabinet's colour, which reads as the driver's basket. The parts keep
their own materials, and they differ in `roughness` (how sharp a highlight is) but not in hue. The horn flares
used to be lighter than the shell so a mouth read as an opening; on a cabinet whose horn spans most of its
baffle that read as a differently-coloured panel instead.

**Specular is 0.2, not Blender's 0.5.** At 0.5 a black cabinet reflected about 4 % of the light at any angle
against the 0.7 % its paint reflects diffusely, and rendered mid grey. The Studio lighting preset also runs at
an exposure of −1.25 for the same reason.

Hex colours in specs are sRGB and are converted to linear on the way in — skipping that makes
every model noticeably too bright.

## Fidelity — "block level"

Models are accurate on the outside and empty on the inside:

* true outer dimensions, to the millimetre the spec claims
* chamfered edges (a bevel, applied at build time — see the bounding-box note below for why it
  cannot be left live)
* recessed grille panel behind a four-bar frame, when `appearance.grille.inset_m` is set
* a lid, a floor and side walls ahead of a recessed baffle, when `geometry.front_frame` is set
* handle recesses in the faces `physical.handles` names, as a default slot or with the places and shape it states
* small markers at the rigging points
* the openings on the front baffle, when the spec has an `audio.layout`: driver cones with a surround
  roll and a domed dust cap, horn flares with a configurable mouth shape and flare law, a driver
  chamber bored through behind a horn-loaded throat, open cells, fins and braces standing in them,
  see-through grilles and phase plugs
* castors on the face `physical.castors` names

No ports, internal bracing or wiring, and nothing behind a baffle that you cannot see through it. Detail can be raised for a single device later — either by
extending the builder or by pointing `mesh_override` at a hand-made mesh — without changing any
dimension, because the spec stays the authority. A `mesh_override` replaces the generated shell
outright, but only if the mesh agrees with the spec's declared dimensions — see
[spec-format.md](spec-format.md#mesh-overrides).

Two deliberate consequences:

* **Nothing ever lies outside `width × depth × height`.** The grille frame is what fills the inset, so a
  grille never makes a cabinet deeper than declared; handle recesses cut inward, so they never make one
  wider. Baffle features are recessed behind the baffle for the same reason — a dust cap domes forward only
  as far as the cone is deep, never past the front face.

  The box can be a little *smaller* than declared, and on one shape it always is. Easing a corner can only
  remove material, and on a **tapered** cabinet the widest point *is* a corner — so a Tecnare, whose front
  face is 500 mm and whose corners are eased by 10 mm, measures 497 mm across its widest part. A box is
  unaffected: its side faces stay where they are and only the corners between them go. `tools/check-glb.py`
  is asymmetric for exactly this reason — it refuses any overshoot at 0.1 mm, and allows an undershoot of up
  to the chamfer.

  **A wind-up stand is the one exception, and only in plan view.** A `shape: mast`'s box is its mast column, and
  its legs reach out to the stated `base_spread_m`. `tools/check-glb.py` lets width and depth reach that spread
  for such a model. Height and the floor stay strict. Scene checks still read only the column, which is why a
  backdrop keeps the legs clear by distance, see [spec-format.md](spec-format.md#mast).
* **Castors are the other exception.** They stand `protrusion_m` off their face, and `tools/check-glb.py`
  allows exactly that on the face's axis. See [spec-format.md](spec-format.md#castors).
* **Markers do not render.** Rigging markers, the estimated tag and the coverage cone are set to
  render-invisible: they exist to snap to, to nag and to sight along, not to turn up in a preview image
  handed to the crew. It is also what lets them leave the bounding box — the coverage cone reaches ten
  metres in front of a half-metre cabinet, and `tools/check-glb.py` still measures the box as declared,
  because render-invisible objects never reach the `.glb`.

## Provenance

Most SdWa5 cabinets are DIY builds of commercial designs, so a number in a spec can come from four
different places and they are not equally trustworthy. `provenance` says which:

| Value | Means | Trust |
|-------|-------|-------|
| `measured` | somebody measured the actual cabinet | the real thing |
| `plans` | taken from the build plans it was made from | very close |
| `datasheet` | taken from the original's datasheet | good enough to design with |
| `estimated` | guessed, e.g. off a photo | placeholder |

For a **clone**, `datasheet` and `plans` require `clone_of` to name the original — otherwise there
is nothing to look the numbers up in. Factory gear (`build: original`) is exempt: its datasheet is
its own.

### Dimensions and weight are tracked separately

```yaml
provenance:
  dimensions: plans      # from the build plans
  weight: measured       # hanging scale
```

Because the two diverge in practice. A hanging scale settles a cabinet's weight in a minute; taping
fourteen subs is an afternoon. With one field for both, a weighed-but-unmeasured cabinet still read
`plans` and the easy half of the work showed no progress at all. `catalog` now reports
"Dimensions measured: n of m" and "Weights measured: n of m" separately.

A single value is still accepted as shorthand for both, which is what a fresh spec usually wants.

Only an estimated **shape** gets the orange viewport tag — an estimated weight does not distort the
model, so it is reported by `catalog` rather than drawn.

Measuring promotes the field you measured and changes nothing else. Weight and outer dimensions
drift most between a DIY build and its original, so they are worth doing first.

## Metadata travels with the model

Id, category, provenance, dimensions, weight, rigging points and coverage are attached to the body
object as custom properties and exported into the glTF `extras` block, as both a JSON string and a
handful of flat scalars. A `.glb` from this repo is therefore still self-describing after it leaves
it — whoever opens it can see what it is, what it weighs and whether anyone ever measured it.

The parts of a layout grille carry `sdwa5_grille` in their extras. A program that loads `<id>-grille.glb` can take the
grille off by hiding them.

## Why glTF 2.0

It is Blender-native, metric, and the model format embedded in **GDTF/MVR** — the entertainment
industry's scene exchange standard used by Vectorworks, grandMA3, Depence and Capture. GDTF/MVR
already covers truss and rigging and has audio speakers on its roadmap, so glTF keeps a path open
to real stage-design software. FBX, OBJ and SKP are all dead ends by comparison.
