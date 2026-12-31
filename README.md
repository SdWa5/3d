# SdWa5 3D

3D models of SdWa5's speakers and stage equipment, for rendering event previews in Blender and for trying out different
PA setups in 3D.

Models are **generated from specs**, not collected. One text file per device declares its real dimensions, weight,
rigging points and where those numbers came from; a Blender script builds the model from it. That is what makes the
library usable: every piece shares one scale, one orientation and one origin convention, so cabinets from different
specs actually stack and snap together.

The solver also offers repeated mixed sub rows. Innschleife's counts at the next event produce four possible scenes with
WSX flanking two SBH in each of two rows, four kickers above them, and two TMS-2 around a TMS-4. The event gives them a 1.6 m interface and a 1.75 m sub-height target.
See [the generation command](docs/scenes.md#repeating-a-flanked-row).

Next-event generations use [events/next-event-light.yaml](events/next-event-light.yaml), and
[events/next-event-light-achenbach.yaml](events/next-event-light-achenbach.yaml) is the same event with four
Achenbach. `scene:stack --event=next-event-light` refuses a compiled rig wider than 13 m or higher than 4 m. Insets, gaps, aiming and flown equipment count towards
those limits. A rig too wide for the room is first built again with narrower, taller stacks, because the room is a
hard limit and the interface and target heights are goals. Every sub row is kept mirror-symmetric wherever a symmetric
arrangement stands. The event lowers the interface only for walls built from Innschleife's subs. It also states what each
system brings and how each system is set up. Ours and Sepp's gear stands upright and PSL's and Innschleife's is
turned, with Innschleife's kickers standing as measured. A next-event sweep therefore does not vary orientation, and
its scenes are named `stated`. The event puts ours and Sepp's low end central and Innschleife's low, so the combined
rig carries both wanted layouts at once, two rows of [3 Flexy | SKRAM | 3 Flexy] for ours and the photo rows for
Innschleife. PSL bring nine ESX and two EF 6, and nobody brings an Achenbach. The event leaves 0.24 m between stacks, which is what fits that combined rig into the 13 m room. That gap is measured
between the compiled cabinets of neighbouring stacks, and every stack's front stands on one line.
[events/next-event-light.yaml](events/next-event-light.yaml) is the same event without any Achenbach and with nine
ESX instead of twelve, generated into `next-event-light` and `psl-next-event-light`. Both bring four EF 6. In the
light version ours and Sepp's take a 1.6 m interface, so our stack stands as low as the other two.

PSL's 9 × 1.8 m deco panel hangs from the front of our five F33 segments on our two wind-up towers, behind the rig.
The event names that truss, and `scene:stack` adds it to every rig whose systems bring a `deco` device. Under the 4 m
ceiling the towers are cranked to 3.742 m, and each carries 35.4 kg of its 85 kg rating. The panel shows PSL's print,
stretched to the panel's 5:1, whenever its file is in `meshes/psl/`. See [the
backdrop](docs/scenes.md#a-deco-backdrop-behind-a-generated-rig).

The stack generator offers `pyramid`, `free`, `v`, `tower` and `mixed`. A tower keeps its sub rows flush; mixed
keeps the lower half flush and tapers above. Both can pack several device types to reach a row width target,
including when no sub-height ceiling is stated. The default sweep limit is 2500 candidates per invocation.
Semantic spec validation is divided by assets, baffle layouts, physical parts, shapes and vehicles behind the
unchanged `SpecValidator::validate()` entry point.

## Requirements

- [ddev](https://ddev.readthedocs.io/) — Blender and PHP both live in the container
- Docker
- Blender **4.3.2** on your machine, to look at the results:
  `sudo apt install blender` on Debian 13 gives exactly that version
- Node.js 24, only to build the [Speaker Simulator 5](#speaker-simulator-5)

## Setup

```bash
ddev start          # first run builds Blender into the web image: ~1 GB, a few minutes
ddev composer install
```

## Usage

```bash
ddev exec bin/console specs:validate      # check every spec (no Blender needed)
ddev exec bin/console models:build        # build .glb + .blend for whatever changed
ddev exec bin/console library:build       # assemble the Blender asset library
ddev exec bin/console scene:stack         # solve a rig from constraints, write it as scene files
ddev exec bin/console scene:stack         # generate every sensible rig — no flags needed
ddev exec bin/console scene:build         # assemble a setup from scenes/*.yaml
ddev exec bin/console scene:render        # render it to a PNG — no Blender knowledge needed
ddev exec bin/console scene:fly-through --quick-preview <scene>  # MP4 between outer far focus points
ddev exec bin/console scene:render full-rig-arc --aim-lines     # ...with laser lines showing the aim
ddev exec bin/console scene:render full-rig --camera=front --distance=12 --eye-height=2   # ...as seen from 12 m away
ddev exec bin/console catalog             # equipment table with weight/volume totals
ddev exec bin/console build:all           # all of the above, in order
ddev exec bin/console list                # all commands
```

For a **scale model**, [export a speaker as STL](docs/print.md) by id and scale. The export can read
a published GLB or the result of `models:build`. A separate `--solid` pass makes a one-piece miniature.

`scene:fly-through` renders an MP4 between the outer stacks' far focus points. Use
`--camera-aim=perpendicular --lens=42` for a fixed view normal to the systems with a narrower field of view.
See [fly-through videos](docs/scenes.md#fly-through-videos) for duration, frame rate and quality options.

Then in Blender: **Preferences → File Paths → Asset Libraries → +**, point it at `build/library/`, open an Asset Browser
and drag devices into a scene. Every device is one collection asset at true scale, already sitting on the floor.
See [docs/blender.md](docs/blender.md).

Tops can be placed as a **group on an arc** — `arc: {mode: convex, count: 3}` fans them out at the tightest
angle the cabinets allow, which for a tapered top is its own taper ([docs/scenes.md](docs/scenes.md#arcs--a-group-on-one-placement)).

Subs go in a **lattice**, which works its own spacing out: `row: {count: 6, gap_m: 0.02}` is a wall spaced and
centred from the cabinet's width plus a working gap, and any group nests inside any other with `in`, so two
tiers of that row — or two tiers of a fan — is one more line
([docs/scenes.md](docs/scenes.md#lattices--a-grid-that-works-its-own-spacing-out)).

Or state the rig as **constraints** and let the tiers be worked out: `stack: {max_width_m: 3.70,
interface_height_m: 2.0, from: [...]}` deals the cabinets you own into rows bottom-up, stacking subs until
the tops clear head height. Against our gear that lands on a three-tier rig with an Achenbach row between
the subs and the tops. It will mix a row where it has to — two SKRAMs in the middle of the bottom row with Flexys
either side, because a row of only two SKRAMs is narrower than the tier that would stand on it
([docs/scenes.md](docs/scenes.md#stack)).

You do not have to write that file either: `ddev exec bin/console scene:stack --max-width=3.70` solves the rig
and writes one scene per alignment, with a reason for every arrangement it left out
([docs/scenes.md](docs/scenes.md#scenestack--writing-the-scene-for-you)).

A tier can be **spread across a width** rather than centred on a spacing you worked out:
`align: {mode: block, across: sub-wall}` justifies it until its outer edges land on the sub wall's. That is a
solve and not a sum — an aimed cabinet toes in, and a toed-in cabinet is wider across x than it is wide, so
the answer depends on where the cabinet ends up ([docs/scenes.md](docs/scenes.md#align)).

Or write the setup down instead of dragging it: `scenes/full-rig.yaml` is the whole PA — a 12-cabinet sub wall in two
stacked rows plus three tops — in about twenty lines. `scene:build` reports its weight, height and footprint before
Blender is involved, and `scene:render` turns it into a preview image in about 8 seconds without you placing a single
camera. See [docs/scenes.md](docs/scenes.md).

**Four systems are documented rather than owned**, and they are documented very unevenly, which is the honest
state of a repository that describes other people's gear.

* **GMSS** — [`specs/speakers/gmss/`](specs/speakers/gmss) and
  [`scenes/gmss-full-stack.yaml`](scenes/gmss-full-stack.yaml). Fourteen cabinets whose every figure the builder
  stated himself, in centimetres, replacing a reconstruction from one site photograph that had the mid bass at half
  its real width. `provenance: estimated` throughout, because the enum has no case for "the builder said so".
* **PSL**, Pro Sound & Light — [`specs/speakers/psl/`](specs/speakers/psl). The best-sourced borrowed gear here:
  they are a rental company and publish the full technical data for all ten cabinets they hire out, so every
  dimension and weight is `datasheet`. What no rental catalogue states is **how many** there are, which is most of
  their entry in [docs/requests.md](docs/requests.md).
* **Innschleife** — [`specs/speakers/innschleife/`](specs/speakers/innschleife). The other extreme. They publish
  nothing, so the specs rest on two setup drawings that embed one photograph per cabinet **at 1 px = 1 cm** — a
  scale that makes the front width and height readable and says nothing about depth, weight or drivers — plus what
  Innschleife themselves said on 2026-09-02, which named four of the five cabinets and settled every count. The
  small tops are still `tms4`, because "die kleinen Tops" is a description rather than a name.

`catalog` lists every borrowed cabinet in the measuring backlog and `scene:build` warns that the positions rely on
un-measured gear. That is the point of the provenance field: a rig can be laid out now and corrected when somebody
gets a tape measure to it. See [docs/sources.md](docs/sources.md) for where each number came from and
[docs/requests.md](docs/requests.md) for the ones that have no source at all.

**Not everything is a loudspeaker.** [`specs/truss/`](specs/truss) holds three-point truss segments and the
telescopic stands that hold them up, and [`scenes/full-rig-truss.yaml`](scenes/full-rig-truss.yaml) puts a goalpost
over the full rig. A truss is the one device whose geometry is *not* its bounding box: it is mostly air, so drawing
the box would stand a solid wall where the span should be and hide the rig behind it. `shape: truss` builds chords
and bracing from the tube sizes instead ([docs/spec-format.md](docs/spec-format.md#truss)). Our two wind-up stands
are drawn as tripod masts with their winch and truss adapter, and a stand cranked lower slides its stages rather
than shrinking ([docs/spec-format.md](docs/spec-format.md#mast)). A device that folds states its transport size
apart from its erected one, so the load side and `scene:pack` see the Wind Up at 1.75 m and the scaffold as a
bundle, and each is drawn folded ([docs/spec-format.md](docs/spec-format.md#transport)).

Beyond that: [`specs/lighting/`](specs/lighting) holds our two GLP YPOC 250 moving heads, a member's two LED strobes
and GMSS's four Martin MAC 2000 Performance II — the only gear of theirs with a real datasheet —
and [`specs/stands/`](specs/stands) the two Krause AH7 scaffold towers.
[`scenes/gmss-full-stack-truss.yaml`](scenes/gmss-full-stack-truss.yaml) hangs the fixtures under their 9 m truss and
reports the bar total, **195.2 kg**, which is the number a truss's capacity is checked against.

**Owner is not a constraint on a scene, only a default for the sweep.**
[`scenes/all-speakers-*.yaml`](scenes) deal cabinets into one, two and three stacks regardless of whose they are,
and [`scenes/everything.yaml`](scenes/everything.yaml) is the only place every device in the repository stands in
one picture — speakers under 10 m of truss with the lights hung, both scaffold towers and all three racks
([docs/scenes.md](docs/scenes.md#all-speakers-owner-ignored)). Those two hand-written sets were laid out when the
library was two systems and 39 cabinets; it is five systems and 101 units now, so they describe a subset by
accident rather than by design.

**And two of the specs are not gear at all.** [`specs/vehicles/`](specs/vehicles) holds the transporters the rig is
driven to the gig in, which is the one category that is never modelled and never placed in a scene. The Movano's
figures are off its registration document, so the number the whole load side turns on is documented rather than
guessed: **1024 kg of payload**, derived as permitted gross minus mass in service with the driver already counted.
Sepp's Ducato is the one device in the library whose weight has been on a **scale**, and it is 365 kg heavier than
its registration document — which makes the paper authoritative about what it may weigh and merely historical about
what it does. **His 465 kg generator travels on a trailer**, which is a third bin the planner now has and which turns out to
carry its own weight and little else. **Both vans are drawn as cages** rather than solids: the vehicle's outline, the load bay inside it and
the floor between the wheel arches, so a pack can be looked at instead of imagined
([docs/load.md](docs/load.md#seeing-it)). `bin/console catalog` reports both
as a fleet beside the library and keeps them out of the weight and volume totals, because a van is the container and
never the load.

**The fleet carries our two systems' gear in one trip and cannot also carry the generator.** Re-measured on
2026-12-27, both figures:
`bin/console load:plan --owner=sdwa5 --owner=sepp --exclude=generator-25kva` assigns all 39 units across the
two vans and the trailer with **300.5 kg spare**, while the same plan **including** the 465 kg generator is
**174.9 kg short** and leaves four devices behind. So the generator is the shortfall, not the gear. Both verdicts
come out as weight *and* space, and all three bins land close enough to their limits that the planner calls the
margin `UNDECIDED` — 5.7 kg, 4 kg and 0.7 kg of headroom is inside the error of the estimates it is computed from,
which is neither a pass nor a refusal.
**Sepp's payload has been three different numbers in a day** — estimated at 1200 kg, documented at 1365 in his
Zulassungsschein, and **weighed at 1000** on a scale with a full tank and a driver. The van is 365 kg heavier than
its own papers, because shelving fitted after type approval appears in no registration field
([docs/load.md](docs/load.md)).

## Commands

| Command          | Does                                                                                                                             |
|------------------|----------------------------------------------------------------------------------------------------------------------------------|
| `specs:validate` | Validates every spec against the shared conventions. Runs without Blender, so CI runs it too                                     |
| `models:build`   | Spec → `build/glb/<id>.glb` + `build/blend/<id>.blend`, and `build/glb/<id>-grille.glb` for a speaker with a grille. Skips up-to-date models; `--force` to rebuild, `--id=<id>` to narrow. A `vehicle` has no geometry and is reported as skipped rather than filtered out in silence |
| `library:build`  | Assembles `build/library/sdwa5-3d.blend` with every device as a draggable collection asset                                       |
| `scene:stack`    | Solves a rig from constraints and writes scene files — one per alignment. With no flags it sweeps every sensible rig. The sub/top transition aims at the 2–3 m band and **a rig that misses it is written with the miss on it** rather than skipped, and **an unstated `--max-width` bounds nothing at all**. With no flags it builds **one inventory: our gear and Sepp's, pooled as one rig**, which is what stands on a stage when we play. It used to sweep every combination of owners, and the pair was the finding that came out of that — a borrowed rig writes more scenes than any single owner, since somebody else's subs under our tops is the shape of a shared gig — so the finding is the default now rather than an enumeration of 31 subsets nobody would build. `--owner=NAME` names a different inventory and **each one gets its own folder** under `scenes/generated/`, so the system is stated once in a directory name instead of in every file name inside it, `--systems=VALUE` says how separately the systems stand (`pooled`, `systems-apart`, or `tops-shared` for each system's subs with every top dealt across those walls), `--group=NAME:owner+owner` says which owners are **one system** — `sdwa5` and `sepp` are, by default, so a separated rig gives them one wall rather than two — `--per-owner` is the older way to ask for `systems-apart`, `--order=NAME,NAME` states which system stands where, left to right, instead of leaving it to the tallest-in-the-middle rule — a system's own stacks stay adjacent, and a rig the order names nothing in keeps the height rule, `--event=ID` builds from what each system is actually bringing to that event rather than everything it owns, `--folders=AXIS,AXIS` makes any axis a directory level instead of a field in the name (default: the inventory alone, which is the tree that already exists), `--stacks=N` narrows the stack count without collapsing the rest of the sweep, `--orientation=MODE` decides which cabinets lie on their sides (**tops never do**, and laying the subs down more than doubles what the sweep can build), `--roll-mirror=ID` names those cabinets outright instead, `--low-end=MODE` says where the lowest-reaching cabinets belong (`low` puts them on the floor, `central` pulls them onto the centre line even when that costs a row, and it is `central` that stacks two SKRAMs one above the other), `--mouths=free` leaves horn subs as dealt instead of turning them so their mouths meet, which every solved stack does by default without moving a cabinet, `--shape=MODE` picks the wall's silhouette (`pyramid` narrows as it rises, `v` widens, `free` asks only the bearing rule, and all three are width rules in metres rather than cabinet counts), `--dry-run` prints, `--force` overwrites. **A rig that does not stand up is written rather than refused** — named `-impossible`, with the offending cabinets caged in red in its render. **Every option narrows one axis rather than collapsing the sweep**, so "sweep everything, but only two stacks" is `--stacks=2`. A bare sweep writes **166 scenes** into `scenes/generated/sdwa5-sepp/`, and the eleven inventories that are committed come to 2219 across as many folders. **The sweep is solved across every core** — 25 minutes in one process against 1m58s in twenty-eight, byte-identical either way — and `--jobs=1` puts it back in one |
| `scene:build`    | Scene YAML → `build/scenes/<id>.blend`, with a weight/footprint report and warnings for borrowed or over-used gear. **A cabinet the geometry checks object to — standing on nothing, or inside another cabinet — is caged in red so the render shows *which* one** ([docs/pipeline.md](docs/pipeline.md#a-cabinet-the-checks-object-to-is-caged-in-red)). Takes a scene id, a path or a folder, and a folder builds every scene below it. Keeps each solve in `build/plans/<dir>/_compiled-<id>.json` for `scene:render` ([docs/pipeline.md](docs/pipeline.md#one-solve-per-scene-per-build)). `--dry-run` skips Blender and writes nothing |
| `scene:render`   | Renders a scene, or every scene in a folder, to `build/renders/<id>-<camera>.png`. Camera and lighting presets, auto-framed from the scene's own size, or stood at `--distance` metres from the rig's front and `--eye-height` metres up with the lens zoomed to fit; `--labels` names every device and adds a colour legend, `--aim-lines` draws where cabinets point, `--grilles` puts the grilles on ([docs/scenes.md](docs/scenes.md#grilles)), `--for-scale` adds a person or a banana ([docs/scenes.md](docs/scenes.md#for-scale)); `--presets` lists them. Quality is Full HD at 128 samples, with `--quick-preview` (960×540/16) and `--high-quality` (4K/384) either side; an explicit `--samples`/`--resolution` wins over both. Redraws when an input moves **or** when the settings differ from the ones recorded in `build/renders/built-with.json`. Reuses the solve `scene:build` kept while nothing it was solved from has moved, and solves the scene itself otherwise |
| `ddev mesh-convert` | Meshes a `.FCStd` or `.step` into `meshes/` so a spec can use it as a `mesh_override`. A ddev *host* command, since FreeCAD runs in its own container |
| `published:build` | Builds what the packages in [`published/`](published/README.md) show again: their pictures and `.glb` files, for the ids given or for every package |
| `build:all`      | The whole pipeline in order: validate, models, library, scenes, renders. Every stage skips what is already current; `--force` rebuilds anyway. `--dry-run` lists the stages. It also **deletes generated scene files the sweep no longer writes** — a replay renames rather than replaces, so a renamed axis leaves the old file behind — and `--keep-stale` switches that off. The regenerate stage replays across every core, `--jobs=1` for one. Renders **one** picture per scene; `--every-variant` asks for all four lighting presets in both aim modes, a folder each, and `--lighting=X` or `--aim-lines=X` picks one out |
| `scene:diff`     | What a regeneration changed in `scenes/generated/`, counted against a git revision (default `HEAD`). Per folder it prints the verdicts on each side, the rigs that changed verdict, appeared or vanished, the rigs whose dealt rows changed, and the summed and worst distance of the subs from their target height. It reads the file headers and compiles nothing, so it takes seconds. `--list` names every rig that changed verdict, and `--all` shows unchanged folders too, which makes the table a baseline ([docs/pipeline.md](docs/pipeline.md#measuring-a-regeneration)) |
| `scene:pack`     | The load plan as a scene: the convoy in a row with each vehicle's load standing inside it. Positions come from **one stated rule** — heaviest first onto the bay floor in rows, then columns on top, a unit turned only when it does not fit as it stands — not from an optimal pack, and the scene's own notes name what the rule could not place. Folding gear is packed folded, and 31 of our 32 units find a place. `--write` writes it to `scenes/packs/` ([docs/load.md](docs/load.md#seeing-a-pack)) |
| `load:plan`      | Assigns the gear across the transporters and reports weight and space as **two** verdicts. `--owner=sdwa5 --owner=sepp --exclude=generator-25kva` is the invocation this collective uses: only our gear and Sepp's travel in these vans — GMSS, PSL and Innschleife arrive in their own — and Sepp's 465 kg generator goes on a trailer. A payload overrun exits non-zero, since it is a legal problem rather than an inconvenience; a bounding-box volume over the bay is stated as evidence, and under it is never a permission. ([docs/load.md](docs/load.md)) |
| `catalog`        | Equipment table plus total weight, total volume and how many specs still need measuring. Transporters are reported separately as a fleet, with payload and bay volume each, and are kept out of the library's weight and volume totals. `--write` also writes `docs/catalog.md` |

## Speaker Simulator 5

The 3D builder in the browser, SIM5 for short, is a page for laying out a rig. It arranges speakers for a stage of
your own, opens the scenes of this repository or a file of your own, shows items that float or overlap after each
change and saves the rig as a new scene file.

- **Left is what you can put in, right is what you have built.** Left are speakers and parts to add by hand, a rig
  suggested for your speakers and your stage, and the ready-made rigs. Right are the selected item, then size, weight,
  checks and parts of the rig. "File" at the top opens, names and saves it. Where only one side has room, as on a phone,
  four tabs take their place: "Speakers", "Rigs", "Selected" and "Rig info". They lie below the room, and at the right
  edge when the phone lies on its side.
- **The rules stay in PHP.** The classes of `src/` run unchanged in the browser, by PHP as WebAssembly in a worker.
  [`App\Web\Builder`](src/Web/Builder.php) opens a scene, applies each change, checks the rig and writes the file.
  The JavaScript in [`web/`](web) draws it and previews a cabinet while it is dragged.
- **A suggestion needs your speakers and your stage.** You say how many of each speaker you have, then width, height and
  number of stacks. The list starts with the speakers of the rig in the room. The page draws every shape of a
  [`stack`](docs/scenes.md#stack) that fits, by the rules of `scene:stack`, and the drawing you press opens.
- **A listed rig opens ready solved.** The build has solved it already, and its drawing comes from the same answer.
  The list hides what is bigger than the stage. A searched rig and a file of your own are solved in the page.
- **The rig is back after a reload and at the next visit.** The browser keeps the last one with its name, a file is for
  more than one and for another device. Each tab has its own, and a new tab begins with the one that was changed last.
  Undo and the view start afresh, and the rig of a lobby stays with the lobby. The rules are in
  [`web/src/last.js`](web/src/last.js).
- **The person for scale walks.** Drag it to put it somewhere, or press it to see the rig with its eyes. It runs, jumps,
  crouches, lies down, slides, and climbs onto a stack. "Controls" in the corner of the room lists the keys. A game pad
  and two thumbs on a phone do it too, and a pad also moves the view outside the walk. The movement is in
  [`web/src/body.js`](web/src/body.js), without any drawing.
- **Whoever walks builds with the hands**, as in games made of blocks. A device from the slots below the view stands
  see-through where it would go: on the floor or a top, or beside a cabinet without a gap. One press places it, another
  one removes what the cross aims at. Turned and tipped over, it reaches all 24 ways a cabinet can lie. The last slot is
  the empty hand. It selects what stands there already, and then the same keys turn and tip that item, and the wheel
  lifts it. [`web/src/hands.js`](web/src/hands.js) proposes the place, and PHP decides as for every other change.
- **▲ and ▼ lift the selected item and lower it**, by 5 cm, and held they go on. An item that goes up hangs by itself, and
  one that comes down onto the floor or another item stands there again. A truss stand gets longer or shorter instead.
  The rule is in [`web/src/height.js`](web/src/height.js).
- **The same key does the same in a walk and beside it**: it turns, tips, copies, hangs, lifts or removes an item, and
  `Alt` leaves neighbours and grid alone. The table is in [`web/src/keys.js`](web/src/keys.js). A walk has `M` in place
  of dragging, which takes an item into the hand until it is put down elsewhere or back. A game pad outside the walk
  uses the cross in the middle: `A` selects what is there, and held it takes that along with the view.
- **Undo takes back the last 100 changes made on this screen**, one after the other. In a lobby it leaves alone what
  somebody else has done to an item since.
- **The view has four styles**: default, pretty with shadows and a floor that mirrors, lines, and comic. "Picture" saves the
  view as a PNG with 3840 pixels on its longer side, and "Full screen" leaves nothing but the room.
- **The settings hold the field of view, the graphics and how one looks around**, and the browser
  keeps them. "Fast" draws at most one pixel per point, leaves out shadows and mirror, and asks a laptop with two graphics
  cards for the smaller one. From the next visit on it also leaves edges rough.
  The field of view follows the shape of the room by [`web/src/angle.js`](web/src/angle.js): an upright phone opens
  further up, so that it sees enough to the sides.
- **In a lobby several people build at one rig**, up to 16. Each page solves its own edits. The server in
  [`lobby/`](lobby) only passes the rigs on and says who was first. The page of whoever was second repeats the edit on
  the newer rig. Everybody has a colour: the others see it as a frame around what one has selected, and as a figure
  while one walks. No names, no chat, and nothing is stored on a disk. "Earlier rig" brings back one that was replaced.
- **The open lobby takes everybody**, and more than 16 people get another one. Its rig starts afresh an hour after its
  first item, and two minutes after the last person has left. The button "Lobby" says how many are in there before one
  joins.
- **A private lobby takes who has a link**, and the link says what one can do there. An editor builds. A player walks
  through the room and changes nothing. A spectator looks, and nobody sees where. Whoever made the lobby gives out the
  links and can close it, which ends them. The rig stays until nobody was there for a day. After that, or after a
  restart of the server, the same links work again as soon as the owner comes back with the same browser.
- **Tipping is not checked**, and neither is load or what holds a hanging item. A turned item is judged by the box
  around it, so one that barely stands can pass. The page says so too.
- **A saved rig holds every cabinet on its own.** Groups, notes, grilles, figures for scale, aim lines, focus and aim
  points of an opened scene stay in that scene's file. A rig that should stay is committed under `scenes/_solo/`,
  with its `id` set to the name of the file.

```bash
ddev exec bin/console models:build  # the models in build/glb
ddev exec php web/answers.php       # the listed rigs in build/answers, solved by the PHP of the project
web/engine.sh                       # PHP as WebAssembly in build/php, needs Docker to compile it
npm --prefix web ci --ignore-scripts
npm --prefix web run build          # writes build/site/public
composer --working-dir=lobby install    # on the computer itself, needs PHP with pcntl. The tests start this server
CHROME=/usr/bin/chromium npm --prefix web test    # any Chrome or Chromium
python3 -m http.server 8080 --bind 127.0.0.1 --directory build/site/public
```

[`web.yml`](.github/workflows/web.yml) does the same on GitHub at each push and puts the result of `main` on the branch
`web`. Hosting is described in
[`SdWa5/vps`](https://github.com/SdWa5/vps/blob/main/docs/docs-site.md#speaker-simulator-5).

## Adding a device

1. Copy an existing file from the owner's folder under [`specs/speakers/`](specs/speakers), for example
   [`specs/speakers/sdwa5/`](specs/speakers/sdwa5) for our own gear. The filename must equal the `id`, and the folder
   must be the one named after the `owner` field — so **the id does not repeat the owner**, since the folder has
   already said it
2. Fill in the real numbers, from the cloned original's datasheet or by measuring
   ([docs/measuring.md](docs/measuring.md)), and set `provenance` to say which
3. `ddev exec bin/console specs:validate && ddev exec bin/console models:build --id=<id>`
4. Record where the numbers came from in [docs/sources.md](docs/sources.md)

Field reference: [docs/spec-format.md](docs/spec-format.md).

## Repository layout

```
specs/          one YAML file per device — <category>/<owner>/<id>.yaml
src/Load/       the pack: which unit rides in which van, and the two verdicts on it
src/Scene/      the solver and the scene compiler — five layered classes, see docs/pipeline.md
src/Web/        what the 3D builder asks PHP for
web/            the 3D builder in the browser: page, PHP entry, build script and tests
lobby/          the server of its lobbies, an image of its own
blender/        bpy build scripts, invoked headless by the PHP CLI
src/            PHP: spec loading, validation, catalog, build orchestration
tests/          PHPUnit, mirroring src/
tools/          check-glb.py, freecad-export.py, paint-tile.py, flexy-plan/ (the Flexy build plan, cut list and cut plan), enclosures/ (speakers and enclosure types cut open, the graphs of the types, a crossover and its circuit diagram), and the scripts writing the scenes/_solo/ mock-ups
scenes/         setups as YAML — one file per event layout
scenes/generated/  the sweep's output, one folder per inventory — committed so it can be read on the web
events/         one file per event: the room, how each system is set up and what each system brings
meshes/         override meshes — third-party CAD, gitignored except its README
standalone/     hand-modelled single loudspeakers — .blend, .glb and previews, committed
published/      the public package per device — .glb, preview, plan PDFs, cut list, cut plan and source CAD, committed
build/          generated models, asset library, renders — gitignored
.handoff/, reference-files/, root-level images, scenes/generated/scratch-*/  local working material — gitignored
docs/
```

No *binary* artefact is committed, with three exceptions. `build/` and `meshes/` are reproducible or third-party, so the
repository stays text-only and diffable. The exception is [`standalone/`](standalone/README.md), single loudspeakers
modelled by hand for people who asked for a Blender file, where the `.blend` and `.glb` are the deliverable itself. The other is [`published/`](published/README.md), the public package of a device
whose source CAD may be published or that a printed build plan links to by QR code, with the CAD it comes from. The third are the icon and the logo of the 3D builder, `web/favicon.ico` and `web/logo.webp`.
The generated scenes under `scenes/generated/` **are** committed, on purpose, so that any of
them can be read on the web without a checkout and a solve — see [docs/scenes.md](docs/scenes.md).

## Current state

**Five systems, 42 devices, 106 units, 6876.1 kg, 36.4 m³.** `bin/console catalog` is the authority and
[docs/catalog.md](docs/catalog.md) is its written form. What we own ourselves is the first two rows:

| Device                   | Owner | Qty | W × H × D (m)                               | kg each          | Model                    |
|--------------------------|-------|-----|---------------------------------------------|------------------|--------------------------|
| Flexy Folded Horn Hybrid | sdwa5 | 12  | 0.591 × 0.763 × 0.964                       | 85               | CAD — four horn mouths, VVV brace, castors |
| SKRAM                    | sdwa5 | 2   | 0.610 × 0.914 × 0.813                       | 90               | CAD — vent array         |
| Tecnare M2122            | sdwa5 | 2   | 0.500 × 0.960 × 0.520 (tapered, 0.345 rear) | 68               | generated + curved front, 5 horns, HF drivers (off photos, HF horns measured) |
| Self-built 2×12″ top     | sdwa5 | 1   | the M2122's, not taped yet                  | 68 (est.)        | generated + stepped front, 5 horns, HF drivers (off photos) |
| Eighteensound 2-Way 15″  | sepp  | 2   | 0.466 × 0.836 × 0.427                       | 43 (est.)        | CAD + horn, cone, ports  |
| Achenbach 18             | sepp  | 6   | 0.600 × 0.600 × 0.700                       | 50 (est.)        | CAD + 18″ cone, optional grille |

That is 25 cabinets and 1790 kg, and it is the inventory a bare `scene:stack` builds. Another 4129.8 kg belongs to
GMSS, PSL and Innschleife and arrives in their own vans — see the four borrowed systems above, and
[docs/inventory.md](docs/inventory.md) for the system-by-system state.

**Four of these six cabinets carry their own CAD** via `mesh_override`, so the models show the openings you actually see on a
cabinet rather than a black box. The meshes of the Flexy, the Achenbach 18 and the Eighteen Sound 2-way are committed under [`published/`](published/README.md). The SKRAM's is third-party and is not committed —
[`meshes/README.md`](meshes/README.md) links its public download, and `ddev mesh-convert` turns
FreeCAD or STEP into something Blender can read.

Behind those openings there are now **drivers and horns**, from each spec's `audio.layout`: cones with a surround and
a domed dust cap, and horn flares whose mouth shape, throat shape and flare law come from the spec
([docs/spec-format.md](docs/spec-format.md#baffle-layout)). The Tecnare has no CAD anywhere, so its whole baffle is
generated: lid and floor curve forward past a flat horn insert, the flares are carved into that, and each HF horn has
its driver behind it. The HF horns are measured, [most of the front](docs/sources.md#the-tecnares-front) is read off
photographs, and the rest is estimated.
Its two 12″ horns are **connected**: the wall between them stops behind the baffle, so the front shows one opening and
the two throats only part company inside, which any pair of horns can now say with `join`.

**PSL's and Innschleife's cabinets look like their photographs.** Their fronts are read off one photo per system and
corrected by the owner. Open cells, braces and boards (`fin`), see-through grilles, phase plugs, tilted driver walls
and a front colour of its own give the ESX and EF 6 their black bodies with white fronts and the Innschleife subs and
tops their folded horns and port horns. Castors can be drawn too, and the Flexy has four blue ones on its back.

**A generated stack stands flush at the front**, every tier on the front edge of the one below, and a stereo tops row
packs its near-field fills outward against the long throws ([docs/scenes.md](docs/scenes.md#stack)). **A mirrored
pair stands all its tops in one row across both walls** at an equal pitch, and the walls close in only as far as the
middle tops need ([docs/scenes.md](docs/scenes.md#a-shared-tops-row-on-a-mirrored-pair)).

**Our three tops are two models.** Two are factory Tecnares, and the third is self-built and modelled on them, with a
front of its own. A scene still names the Tecnare and a count, and the self-built one
[stands in for the third](docs/scenes.md#a-cabinet-that-stands-in-for-another).

Most are DIY builds of commercial designs, so their dimensions come from the designs themselves — CAD meshes, cut lists,
published build plans and one datasheet ([docs/sources.md](docs/sources.md)
records which, per device). Amps, DSP, racks and truss are documented in Drive but not modelled yet.

**Nothing has been measured yet** apart from one weight, a van's on a weighbridge. Every other number describes a
design, a datasheet or a scaled drawing rather than the cabinet in the barn, or it is an outright estimate, like three
weights of our own and Sepp's speakers. The [catalog](docs/catalog.md) names the provenance of each. Dimensions and
weights are tracked separately, because a hanging scale settles a weight in a minute while taping fourteen subs is an
afternoon; `catalog` reports both counts on every run, so the gap between "we have models" and "we have accurate
models" stays visible — see [docs/measuring.md](docs/measuring.md) and [`TODO.md`](TODO.md).

## Documentation

- [Conventions](docs/conventions.md) — units, axes, origin, naming, materials, fidelity, provenance
- [Spec format](docs/spec-format.md) — every field, and what the validator rejects
- [Pipeline](docs/pipeline.md) — how a spec becomes a model, and the failure modes
- [Blender](docs/blender.md) — version pinning, asset library, building setups
- [Enclosure types](docs/enclosures/README.md) — how each type of box works, cut open in 2D and 3D, and what it reaches
- [Measuring the size and weight of a cabinet](docs/measuring.md) — checklist for turning a real cabinet into a spec
- [Room scanning](docs/room-scanning.md) — single-phone capture and a 3 cm validation protocol
- [Inventory](docs/inventory.md) — the gear list, and Drive access via rclone
- [Scenes](docs/scenes.md) — writing a PA setup as a file, stacking and repetition
- [Sources](docs/sources.md) — where each device's numbers come from, and licensing
- [Signal chain](docs/signal-chain.md) — limiter thresholds, amplifier gain and DSP routing, per event
- [Standalone models](standalone/README.md) — single loudspeakers modelled by hand, their sources and estimates
- [Published models](published/README.md) — committed spec builds with their source CAD, and the build plans that printed QR codes point at

Org-level documentation lives in the association's [`docs`](https://github.com/SdWa5/docs) repository.

## Development

```bash
python3 -B -m unittest discover -s .github/tests -v  # CI installer, print export and model check
python3 -B -m unittest discover -s tools/flexy-plan -v  # Flexy parts data, cut list and cut plan
tools/enclosures/.venv/bin/python -B -m unittest discover -s tools/enclosures -v  # shapes and levels of the enclosure types, and a crossover, see docs/blender.md
ddev exec composer test                          # PHPUnit
ddev exec composer static                        # PHPStan level 5 + Symfony coding standards
ddev exec composer cs-fix                        # apply the coding standards
pipx run 'ruff==0.16.6' check .                  # Python code and CI installer tests
ddev exec bin/console specs:validate             # same check CI runs
ddev exec bin/console models:build                # every model, with front photographs where their file exists
ddev exec bin/console scene:build --dry-run      # scenes compile, no Blender needed — not a CI step, see below
python3 tools/check-glb.py 'build/glb/*.glb' 'standalone/*/*.glb' 'published/*/*.glb'   # exported models match their own metadata
python3 tools/check-glb.py --against <older copy of build/glb> 'build/glb/*.glb'   # which parts of which models a change altered
CHROME=$(command -v chromium) npm --prefix web test   # the built 3D builder in a real browser
gitleaks dir . --redact --config .gitleaks.toml   # no secret in the working tree
gitleaks git . --redact --config .gitleaks.toml   # nor anywhere in the history
```

`scene:build --dry-run` with no argument is the one line above that CI does **not** run. It compiles all 2219
scenes, which was 26 minutes of a 135-minute job and is work `composer test` already does to a stricter standard in
`ShippedScenesTest`. It is still worth running by hand before a release, and `SDWA5_FULL_REPLAY=1 ddev exec composer
test` runs it as part of the suite.

`composer test` is **11 min 10 s** on twenty-eight cores, measured on 2026-10-03 with `SDWA5_REPLAY_SEED=161189769`.
It was 23 min 06 s on the same seed before TOOL-22 gave each slow `scene:stack` test the smallest sweep that still
proves its statement, and before the four tests that asked for the identical dry run started sharing one through
`SceneStackTestCase::dryRun()`. To see where the time goes, log a run and rank it:

```bash
ddev exec vendor/bin/phpunit --log-junit build/phpunit-junit.xml
ddev exec php tools/phpunit-timing.php build/phpunit-junit.xml
```

**Each sampled replay has 60 s.** `BuildAllCommandTest` replays 120 random generated scenes, each in its own
process, and kills one that runs past the budget. Without that the draw decided the wall time: one rig of four systems
in a single pooled stack takes 6 min 27 s alone, and drawn into the suite it held the run for over ten minutes. The
slowest replay that finished in two measured draws took 26.8 s. A stopped scene keeps its file, the test names it
together with the three slowest replays, and more than five stopped replays fail the test, because that is the solver
getting slower rather than an unlucky draw. `SDWA5_REPLAY_BUDGET=<seconds>` moves the budget and `SDWA5_FULL_REPLAY=1`
switches it off together with the sampling.

The largest class is `ShippedScenesTest`, about 4 min cold. It checks every shipped scene for a cabinet hanging in
the air or sitting inside another, and it once walked all 2489 of them down one core for 10 minutes.

**Locally it remembers which scenes passed**, in `build/test-cache/`, keyed on the scene file and on every file under
`src/`, `specs/`, `events/`, `composer.lock`, the test itself and `tests/Support/`, plus the PHP version. A run after a
commit that touches none of those takes 0.5 s for the class and 7 min 26 s for the whole suite, a run after a scene change checks only the changed
scenes, and any change to `src/` checks everything again. Only passes are remembered, so a failing scene is always
checked afresh. The class prints how many checks it reused. CI never reads the cache, and `SDWA5_TEST_CACHE=0 ddev exec
composer test` runs cold locally. It now runs one case per inventory and solves the scenes inside each across cores, through
the same `Parallel` the sweep uses. **The library is still checked whole and is never sampled** — that is the
promise the class exists for, and a test asserts that the chunks hold every scene on disk, because a case is now an
inventory rather than a scene and a dropped one would no longer even shorten the list of test names.

The suite runs with opcache's tracing JIT on, configured in [`.ddev/php/opcache-jit.ini`](.ddev/php/opcache-jit.ini)
and in `ini-values` on setup-php in the workflow. **Those two have to stay in step**, because `opcache.jit_buffer_size`
can only be set at startup and a local timing that does not match CI's is worse than no local timing. It is worth
about 1.5x on the commands and about 1.5x on the suite: 0.2085 s/scene interpreted against 0.1320 s/scene traced over
an evenly spread 40-scene sample, and 0.3304 s/case against 0.2154 s/case for the 434 cases of a since deleted `generated/next-event`
inside PHPUnit.

**To time an interpreted run, use `-d opcache.jit_buffer_size=0`.** `-d opcache.jit=off` does not work, because
`phpunit.xml` sets the mode again at runtime and switches the JIT back on before a single test executes. That is what
made 0.113.0 report the suite as gaining nothing.

In CI, `composer test` runs as three parallel jobs. Each takes its `--filter` from
[`.github/phpunit-shards.json`](.github/phpunit-shards.json), and a step in the `static` job fails unless the shards
together list every test exactly once. A single shard runs locally the same way:

```bash
ddev exec composer test -- --filter "$(jq -r '.["other-commands"]' .github/phpunit-shards.json)"
```

Both workflows grant `contents: read`, pin their actions to upstream commits and do not persist checkout
credentials. Only the job of `web.yml` that replaces the branch `web` may write. The gitleaks 8.30.1
archive must match a committed SHA-256 before extraction or installation. Five installer regression tests run in their own job, and Ruff includes
their Python source. See [CI dependency maintenance](docs/pipeline.md#ci-dependencies). The existing
PHP 8.3 setup, JIT guards, shard filters and manually triggered exhaustive job keep their behavior.

The two `gitleaks` runs are the same ones [`.github/workflows/tests.yml`](.github/workflows/tests.yml) performs, and
the same check runs in the other two SdWa5 repositories. All three went public on 2026-09-30, and a public repository
publishes every past commit at once. This repository is clean in both tree and history, measured 2026-09-08, so the gate exists to stop
the next secret rather than to find a current one.

Tests do not need Blender: the spec, catalog and orchestration layers are unit-tested, and the Blender invocation is
tested through a fake process runner. PHP owns the specs, Python owns the geometry —
see [docs/pipeline.md](docs/pipeline.md#why-php-and-python).

## Licence

Two licences, because this repository is part tooling and part writing.

- **MIT** ([LICENSE](LICENSE)) for the code and configuration: `src/`, `tests/`, `bin/`, `blender/`, `web/`, `lobby/`, `.github/`, `.ddev/` and the build configuration
  (`composer.json`, `phpstan.neon`, `phpunit.xml`, `pyproject.toml`, `.php-cs-fixer.dist.php`).
- **CC BY-SA 4.0** ([LICENSE-docs](LICENSE-docs)) for the prose and data: `docs/`, `README.md`, `CHANGELOG.md`, `TODO.md`, `specs/`, `events/`, `scenes/` and the models under `standalone/` and `published/`.

Attribute as "Musikverein Schmeiß die Wand an 5 (SdWa5)" with a link to the repository. Share-alike applies to the prose, so a
derivative of the documentation stays under the same licence. The code carries no such condition.

**The built 3D builder** contains PHP, three.js and the YAML component of Symfony. Its `licences.txt` holds their
licences and notices.

**Not licensed**: `web/favicon.ico` and `web/logo.webp`, the association's marks.

**Not ours to license**: any mesh referenced by a spec's `mesh_override`. Those files are third-party
CAD, they are deliberately not committed, and `docs/sources.md` records where each one came from and
under what terms.
