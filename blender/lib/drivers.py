"""Driver cones, horn flares, open cells, fins and port tubes on the front baffle.

Until this existed, a cabinet's CAD cut the holes and left nothing behind them — so any view that saw
into a cabinet saw an empty box. These are the parts you actually look at.

Everything is built recessed **behind** the baffle plane, which keeps a model's bounding box equal to
its declared dimensions. That is the guarantee the whole library rests on, and adding scenery to the
front of a cabinet is the easiest way to break it by accident. The flange of a bought horn or driver is the
one part that stands in front of the baffle, and the validator keeps it within the layout's inset.

Geometry conventions follow the rest of the builder: metres, +Z up, front towards −Y. A feature's
`at_m` is `[x, z]` in the baffle frame — origin at the centre of the front face.

Cones, horns and cells are carved, and a cell is a horn whose mouth and throat are the same size. A fin
is a thin plate added as its own object behind the baffle plane, so it is seen through the opening around
it. A feature with its own `color` gets that colour on what it shows of its own: a cone's paper, the driver
at a horn's throat, a cell's back panel, or a fin's plate.

Cones and horns are the same construction: a stack of rings along −Y with quads between them. Nothing here
uses Blender's mesh primitives. They add caps you cannot switch off — a truncated cone primitive fills
its wide end with an n-gon, which is exactly what made a driver read as a flat disc — and they arrive
rotated and scaled, which would break the assumption tools/check-glb.py makes about untransformed
objects.
"""

import math

import bmesh
import bpy

from . import export, materials

# Mouth cross-sections. A pyramid takes `sides` (4 = the usual rectangular flare, 8 = an octagonal one);
# an elliptical mouth is the same ring generator run at full resolution.
PYRAMID = "pyramid"
ELLIPTICAL = "elliptical"

# How the cross-section grows from throat to mouth. Linear is a straight-walled conical horn; exponential
# grows the area exponentially with axial distance, which is what most real horns do.
LINEAR = "linear"
EXPONENTIAL = "exponential"

_ELLIPSE_SEGMENTS = 40

# Rings along an exponential flare. A linear one needs two by definition; a curve needs enough to read as
# a curve rather than as a bevelled cone.
_FLARE_STEPS = 12

# A cone's dust cap, as a fraction of the driver's diameter. Real caps run 20-35%; this reads correctly
# at the fidelity these models are built to without pretending to be a particular driver.
_DUST_CAP_RATIO = 0.28

# How far the cap domes forward out of the cone, again as a fraction of the diameter.
_DUST_CAP_RISE = 0.06

_DOME_RINGS = 4

# How far a cutter reaches past the surface it breaks through, and how far two cutters overlap each other.
# Coincident or coplanar faces are what the boolean solver is worst at, and every use of this constant is
# there to avoid producing one.
_CUTTER_OVERLAP = 0.01

# How long the wall between two joined horns takes to reach its full thickness, and the rings that taper
# spends. The wall does not start out of nowhere: it begins with a straight edge across the horns and thickens
# behind it, which is how a splitter between two horn paths is made. Clamped to whatever length is left
# between the join and the shallower horn's throat.
_JOIN_WEDGE_M = 0.060

_JOIN_WEDGE_RINGS = 4

# How thick that edge is. It is the edge of a board and not a knife: a photograph shows it 15 to 28 mm thick on the
# two kinds of Tecnare top, and one value serves every joined pair.
_JOIN_WEDGE_EDGE_M = 0.020

# The radius a carved opening's mouth is rolled over with, where the flat baffle meets the flare walls,
# and the rings it takes. A wooden horn's mouth is never a knife edge, and this is the edge a cabinet is
# looked at along. The opening at the face grows by twice this over the declared mouth, which is how a
# roundover works on a real one: the size is quoted at the outside of the roll.
_MOUTH_ROUNDOVER_M = 0.012

_MOUTH_ROUNDOVER_RINGS = 4

# How far a cell's coloured back panel stands in front of the carved back wall, and how thick it is. On the
# wall exactly, the two would be coplanar faces, and those flicker in every render.
_LINING_GAP_M = 0.002

_LINING_THICKNESS_M = 0.002
# How far a grille on a cell's back wall stands in front of it: clear of the driver's surround, which crests on
# the wall, and as close as a real grille sits.
_GRILLE_STANDOFF_M = 0.012

# A grille is drawn as one sheet with square holes this wide, every so often, unless its spec states its own. It is the
# owner's choice of 2026-12-26 from drawings of both speakers with a grille.
GRILLE_HOLE_M = 0.010
GRILLE_PITCH_M = 0.012

# How far a sheet's level strips lie behind its upright ones. Two faces in one plane would flicker.
_STRIP_LAYER_M = 0.0002

# How far a round grille's rim stands proud of the sheet's edge, and how many steps press a strip into a dome.
_GRILLE_RIM_DEPTH_M = 0.008
_GRILLE_DOME_STEPS = 8

# Rings along a tube's bend.
_BEND_STEPS = 8

# Vertices round a flange and the opening in it. A flange is seen from close up, and at an ellipse's usual number its
# corners show as three flats each.
_FLANGE_SEGMENTS = 120

# How a flange rises from its outline on the baffle to the opening it surrounds, as (way in, share of `proud_m`)
# pairs. A moulded horn's is a cushion rolled in a quarter ellipse. A driver's is its flat frame with a raised edge
# beside the cone. The screw heads end level with the flange's front, so they stand proud of both.
_FLANGE_PROFILES = {
    "horn": tuple((1.0 - math.cos(math.radians(angle)), math.sin(math.radians(angle))) for angle in range(0, 90, 15)),
    "cone": ((0.0, 0.0), (0.0, 0.85), (0.9, 0.85), (0.9, 1.0)),
}

_SCREW_HEAD_M = 0.012

# How far a join's cutter stops short of its two horns' side walls. Reaching them exactly is what a
# shared mouth wants and what the solver handles worst: over the strip where the cutter reaches into
# each horn, the two side walls would be one coplanar, oppositely wound pair. A tenth of a millimetre
# of wood left standing is invisible, and it is the safe way to be wrong.
_JOIN_SIDE_INSET = 0.0005

# The moving assembly seen from the front, as (radius fraction, depth fraction) pairs: the frame lip sits
# slightly recessed, the surround's half-roll crests level with the baffle, and the cone proper starts
# behind it. The crest is the reason a driver reads as a driver — a bare cone reads as a funnel.
_SURROUND_PROFILE = (
    (1.00, 0.10),
    (0.96, 0.00),
    (0.90, 0.10),
)


def _ring(centre, half_w, half_h, y, sides, roundness=1.0, count=None):
    """One cross-section at depth `y`, as a list of vertices.

    `sides` None or 0 gives an ellipse. An integer gives an n-gon whose walls face the axes, sized so it
    touches the half_w/half_h bounds — 4 sides land exactly on the corners of the mouth rectangle, 8 give
    the familiar octagon with its corners cut off.

    `roundness` blends between the two: 0 is the flat-walled polygon, 1 the ellipse through the same
    bounds. Both are written as one radial function of the angle, which is what lets a single ring stack
    morph from a straight-edged mouth to a round throat. `count` oversamples the ring so the intermediate
    shapes have vertices to bend; it must be a multiple of `2 * sides` or the polygon's corners and wall
    centres stop landing on sample points and the flat walls come out faceted.

    A zero-size ring collapses to a single vertex, which is how both an apex and a flat cap are expressed.
    """
    cx, cz = centre
    if half_w <= 1e-9 and half_h <= 1e-9:
        return [(cx, y, cz)]

    if sides:
        # Walls face the axes, so the corners sit half a wedge round from them.
        wedge = math.pi / int(sides)
        count = count or int(sides)
    else:
        wedge = None
        count = count or _ELLIPSE_SEGMENTS

    ring = []
    for index in range(count):
        angle = (wedge or 0.0) + 2.0 * math.pi * index / count
        if wedge is None:
            radius = 1.0
        else:
            # Distance out to a flat wall, as a multiple of the ellipse's radius in that direction: 1 at
            # the middle of a wall, 1/cos(wedge) at a corner.
            polygon = 1.0 / math.cos(math.remainder(angle, 2.0 * wedge))
            radius = polygon + (1.0 - polygon) * roundness
        ring.append((
            cx + half_w * radius * math.cos(angle),
            y,
            cz + half_h * radius * math.sin(angle),
        ))

    return ring


def _morph_count(sides, segments=_ELLIPSE_SEGMENTS):
    """Vertices per ring for a flare that changes shape along its length.

    A multiple of `2 * sides`, so both the polygon's corners and the middles of its walls land on sample
    points; near `segments`, so the round end is as smooth as any other ellipse here.
    """
    period = 2 * int(sides)

    return period * max(1, round(segments / period))


def _shell_geometry(rings):
    """Stitch a stack of rings into vertices and faces: quads between equal-length rings, triangles into
    an apex."""
    verts = []
    offsets = []
    for ring in rings:
        offsets.append(len(verts))
        verts.extend(ring)

    faces = []
    for index in range(len(rings) - 1):
        near, far = rings[index], rings[index + 1]
        near_at, far_at = offsets[index], offsets[index + 1]

        if len(near) == 1:
            for k in range(len(far)):
                faces.append((near_at, far_at + k, far_at + (k + 1) % len(far)))
        elif len(far) == 1:
            for k in range(len(near)):
                faces.append((near_at + k, near_at + (k + 1) % len(near), far_at))
        else:
            for k in range(len(near)):
                k2 = (k + 1) % len(near)
                faces.append((near_at + k, near_at + k2, far_at + k2, far_at + k))

    return verts, faces


def _mesh_object(name, verts, faces, material):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bm_verts = [bm.verts.new(vert) for vert in verts]
    for face in faces:
        bm.faces.new([bm_verts[i] for i in face])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    if material is not None:
        obj.data.materials.append(material)

    return obj


def _shell(name, rings, material):
    verts, faces = _shell_geometry(rings)

    return _mesh_object(name, verts, faces, material)


def _merged_object(name, geometries, material):
    """Several (verts, faces) pairs as one object."""
    verts, faces = [], []
    for part_verts, part_faces in geometries:
        offset = len(verts)
        verts.extend(part_verts)
        faces.extend(tuple(index + offset for index in face) for face in part_faces)

    return _mesh_object(name, verts, faces, material)


def _smooth(obj):
    """Shade a moulded part as the curves it is made of. Its rims, which turn by more than 60 degrees, stay sharp."""
    obj.data.shade_smooth()
    obj.data.set_sharp_from_angle(angle=math.radians(60.0))

    return obj


def _flare_half(mouth, throat, flare, t):
    """Half-width and half-height of a flare `t` of the way from its mouth to its throat.

    The flare law lives here alone, so anything that needs to know how wide a horn is at some depth —
    the flare's own rings, and the join that opens two of them into one mouth — agrees with the walls
    the builder actually cut.

    Exponential is geometric interpolation: area grows exponentially with depth, so each linear
    dimension grows as ratio**t. At t=0 and t=1 both laws meet the mouth and the throat exactly, so
    switching laws never changes the sizes the spec declared.
    """
    ratio_w = throat[0] / mouth[0] if mouth[0] else 1.0
    ratio_h = throat[1] / mouth[1] if mouth[1] else 1.0

    if flare == EXPONENTIAL:
        scale_w, scale_h = ratio_w ** t, ratio_h ** t
    else:
        scale_w, scale_h = 1.0 + (ratio_w - 1.0) * t, 1.0 + (ratio_h - 1.0) * t

    return mouth[0] / 2.0 * scale_w, mouth[1] / 2.0 * scale_h


def _blend(t, blend_from):
    """How far a horn has blended from its mouth's shape into its throat's at flare position `t`.

    The blend runs from `blend_from` to the throat, so a horn stays straight-walled in front of it. With
    `blend_from` 0 it runs the whole depth, which is what every horn did before `throat_blend_m` existed.
    """
    if t <= blend_from:
        return 0.0

    return (t - blend_from) / (1.0 - blend_from)


def _flare_rings(
    mouth, throat, front_y, depth, centre,
    profile=PYRAMID, throat_profile=None, sides=4, flare=LINEAR,
    cap_throat=True, cap_mouth=False, bore_depth=0.0, blend_from=0.0, segments=None,
):
    """Rings of a horn: `mouth` at the baffle, narrowing to `throat` at `depth`.

    `profile` is the mouth's cross-section and `throat_profile` the throat's, so a horn can have straight
    edges on the outside and be round where the driver bolts on — which is what a compression-driver horn
    is, since the throat is a round bolt flange. When the two differ the ring stack morphs from one shape
    to the other along the flare.

    The mouth is normally open — a horn is a hole you look into. The throat is closed off by default so
    you cannot see straight through the cabinet, but stays open when a driver sits behind it, which is
    the whole point of a horn-loaded cabinet. `cap_mouth` closes the front as well, which only boolean
    cutters want: the solver is happiest with a closed volume.

    `bore_depth` carries the throat's cross-section straight on past the throat, which is the driver
    chamber behind a horn-loaded cabinet's aperture. It belongs in this one shell rather than in a second
    cutter: two interpenetrating closed volumes in one cutter mesh are self-intersecting geometry, and the
    boolean solver discards that outright unless told otherwise. That is what silently left a wall across
    the throat of every driver-loaded horn.

    `segments` asks for that many vertices a ring instead of the fewest the shape needs.
    """
    throat_profile = throat_profile or profile
    mouth_round = 1.0 if profile == ELLIPTICAL else 0.0
    throat_round = 1.0 if throat_profile == ELLIPTICAL else 0.0

    if profile == ELLIPTICAL and throat_profile == ELLIPTICAL:
        ring_sides, count = None, segments
    else:
        ring_sides = sides or 4
        # Extra vertices only where a shape actually changes; a flare with one cross-section throughout
        # stays at the minimum the shape needs.
        count = None
        if segments or mouth_round != throat_round:
            count = _morph_count(ring_sides, segments or _ELLIPSE_SEGMENTS)

    steps = 1 if flare == LINEAR else _FLARE_STEPS

    def ring(half_w, half_h, y, roundness):
        return _ring(centre, half_w, half_h, y, ring_sides, roundness, count)

    rings = []
    if cap_mouth:
        rings.append(ring(0.0, 0.0, front_y, mouth_round))

    # The point where the blend begins gets a ring of its own, or a linear flare's two rings would blend
    # across the whole depth regardless.
    positions = sorted({step / steps for step in range(steps + 1)} | ({blend_from} if blend_from else set()))
    for t in positions:
        half_w, half_h = _flare_half(mouth, throat, flare, t)
        rings.append(ring(
            half_w, half_h, front_y + depth * t,
            mouth_round + (throat_round - mouth_round) * _blend(t, blend_from),
        ))

    back_y = front_y + depth
    if bore_depth > 0.0:
        back_y += bore_depth
        rings.append(ring(throat[0] / 2.0, throat[1] / 2.0, back_y, throat_round))

    if cap_throat:
        # A ring of zero size at the same depth fans the far end shut flat, rather than pointing it.
        rings.append(ring(0.0, 0.0, back_y, throat_round))

    return rings


def _flare(name, material, *args, **kwargs):
    return _shell(name, _flare_rings(*args, **kwargs), material)


def _driver_cone(name, diameter, front_y, depth, material, centre, tilt=None, segments=None):
    """A driver's moving assembly: surround roll, cone, and a dust cap doming forward at its centre.

    `tilt` turns the whole assembly about the centre of its front, for a driver on a tilted cell wall, and `segments`
    is the number of vertices a ring takes.
    """
    radius = diameter / 2.0
    cap_radius = max(radius * _DUST_CAP_RATIO, 0.004)
    # The dome must not reach past the baffle on a shallow cone, or the model's bounding box grows.
    rise = min(diameter * _DUST_CAP_RISE, depth * 0.5)

    rings = [
        _ring(centre, radius * r, radius * r, front_y + depth * d, None, count=segments)
        for r, d in _SURROUND_PROFILE
    ]
    # The cone proper: straight from the surround down to the neck the cap sits on.
    rings.append(_ring(centre, cap_radius, cap_radius, front_y + depth, None, count=segments))

    base_y = front_y + depth
    for index in range(1, _DOME_RINGS + 1):
        angle = (math.pi / 2.0) * index / _DOME_RINGS
        dome_radius = cap_radius * math.cos(angle)
        rings.append(_ring(centre, dome_radius, dome_radius, base_y - rise * math.sin(angle), None, count=segments))
    if tilt:
        rings = _tilt_rings(rings, (centre[0], front_y, centre[1]), tilt)

    return [_shell(name, rings, material)]


def _horn_interval(horn, axis, y):
    """A carved horn's extent on one baffle axis at absolute depth `y`, as (low, high).

    `axis` 0 is x and 1 is z, the order `at_m` uses. Measured on the *cutter's* span rather than the
    declared one: a horn's cutter starts `_CUTTER_OVERLAP` proud of the baffle and runs that much
    deeper, so the wall the boolean actually left is a few per cent off the flare the spec describes.
    A join sized off the declared flare would miss it by millimetres all the way down.
    """
    t = _horn_t(horn, y)
    half = _flare_half(horn["mouth"], horn["throat"], horn["flare"], t)[axis]
    centre = horn["centre"][axis]

    return centre - half, centre + half


def _horn_t(horn, y):
    """How far along its flare a carved horn is at absolute depth `y`, as 0 at the mouth and 1 at the
    throat."""
    span = horn["cut_depth"]

    return min(max((y - horn["cut_front_y"]) / span, 0.0), 1.0) if span else 0.0


def _horn_roundness(horn, y):
    """How round a carved horn's cross-section is at depth `y`: 0 straight-walled, 1 elliptical.

    The same blend `_flare_rings` walks from mouth to throat. A join needs it because a horn that is
    round at the throat has already begun curving where the wall between two of them ends, and a cutter
    that ignored that would cut its corners into wood no flare ever reached.
    """
    blend = _blend(_horn_t(horn, y), horn.get("blend_from", 0.0))

    return horn["mouth_round"] + (horn["throat_round"] - horn["mouth_round"]) * blend


def _horn_section(horn, y):
    """A carved horn's cross-section at depth `y`, as (centre, [half_x, half_z], roundness)."""
    half = _flare_half(horn["mouth"], horn["throat"], horn["flare"], _horn_t(horn, y))

    return horn["centre"], [half[0], half[1]], _horn_roundness(horn, y)


def _join_section(first, second, axis, y):
    """Two joined horns' common cross-section at depth `y`, in the same form as `_horn_section`.

    Across the join (`axis`) it runs from one horn's far edge to the other's — one wall round the pair,
    not two facing each other. Along it, only as far as both horns reach, stopping `_JOIN_SIDE_INSET`
    short of their side walls: a cutter face landing exactly on a flare wall is the surface pairing the
    boolean solver handles worst, and wood left standing is the safe way to be wrong.

    Returns None where the two horns have stopped leaving anything between them, which is not a join.
    """
    along = 1 - axis

    low, high = _horn_interval(first, axis, y)
    other_low, other_high = _horn_interval(second, axis, y)
    if min(high, other_high) - max(low, other_low) > 1e-9:
        return None
    span = (min(low, other_low) + _JOIN_SIDE_INSET, max(high, other_high) - _JOIN_SIDE_INSET)

    low, high = _horn_interval(first, along, y)
    other_low, other_high = _horn_interval(second, along, y)
    shared = (max(low, other_low) + _JOIN_SIDE_INSET, min(high, other_high) - _JOIN_SIDE_INSET)
    if shared[1] - shared[0] <= 1e-9:
        return None

    bounds = [shared, span] if axis else [span, shared]

    return (
        tuple((bound[0] + bound[1]) / 2.0 for bound in bounds),
        [(bound[1] - bound[0]) / 2.0 for bound in bounds],
        # The rounder horn wins: rounding pulls the corners in, so it leaves wood rather than taking it.
        max(_horn_roundness(first, y), _horn_roundness(second, y)),
    )


def _roundover_extra(distance, radius):
    """How far a mouth's roundover stands outside the flare, `distance` behind the baffle.

    A quarter circle: the full radius at the face, nothing at all by the time it reaches `radius` in,
    and tangent to the front face where it starts — which is what makes the corner read as rolled over
    rather than chamfered. In front of the face it stays at the radius, since a cutter reaching past
    the surface it breaks through is just a cutter.
    """
    if radius <= 0.0 or distance >= radius:
        return 0.0
    if distance <= 0.0:
        return radius

    return radius - math.sqrt(max(radius * radius - (radius - distance) ** 2, 0.0))


def _collar_rings(section, mouth_y, radius, count=None):
    """The roundover at an opening's mouth: the corner where the flat baffle meets the flare walls.

    A carved horn's mouth is otherwise a knife edge — the cutter meets the front face at whatever angle
    the flare happens to have. No wooden horn is built that way; the mouth is rolled over, and it is the
    edge a cabinet is looked at along, so it is worth the handful of rings.

    Its own volume rather than extra rings in the flare, because it belongs to the *opening* and a join
    has an opening the individual flares do not: one shared mouth around both horns. Cutters may overlap
    — `_carve` unions them.
    """
    if radius <= 0.0:
        return None

    rings = []
    for step in range(_MOUTH_ROUNDOVER_RINGS + 1):
        distance = -_CUTTER_OVERLAP + (radius + _CUTTER_OVERLAP) * step / _MOUTH_ROUNDOVER_RINGS
        y = mouth_y + distance
        placed = section(max(y, mouth_y))
        if placed is None:
            return None
        centre, half, roundness = placed
        extra = _roundover_extra(distance, radius)
        if step == 0:
            rings.append(_ring(centre, 0.0, 0.0, y, 4))
        rings.append(_ring(centre, half[0] + extra, half[1] + extra, y, 4, roundness, count))

    rings.append(_ring(centre, 0.0, 0.0, y, 4))

    return rings


def _join_gap(first, second, axis, y):
    """The wall between two joined horns at depth `y`: (low, high) across the join, or None if the two
    flares have run into each other and there is no wall left."""
    low, high = _horn_interval(first, axis, y)
    other_low, other_high = _horn_interval(second, axis, y)
    gap = (high, other_low) if high <= other_low else (other_high, low)

    return gap if gap[1] - gap[0] > 1e-9 else None


def _join_axis(first, second, y):
    """Which axis two horns are apart on at depth `y`: 0 for x, 1 for z, None if that is not the case.

    A join needs both — apart on one axis, so there is a wall between them, and overlapping on the
    other, so removing it opens one mouth rather than a slot into nothing. The validator rejects the
    other arrangements, so this is the same test again for a plan that was written by hand.
    """
    apart = None
    for axis in (0, 1):
        low, high = _horn_interval(first, axis, y)
        other_low, other_high = _horn_interval(second, axis, y)
        if min(high, other_high) - max(low, other_low) <= 1e-9:
            if apart is not None:
                return None
            apart = axis

    return apart


def _join_rings(first, second, back_y):
    """Two joined horns' **common section**, as a cutter reaching back to `back_y`.

    Where two horns share a mouth they are not two cavities with the wall between them knocked out —
    down to the split they are *one* horn, with one set of walls running the whole way round. Cutting
    only the strip between them leaves each horn's own cross-section standing, and every cross-section
    here narrows towards its throat, so near the side walls the two turn inwards and never meet: the
    render shows a shelf at each end of the septum instead of one flare carrying on into the next.

    So the cut is the two horns' outlines taken together at every depth — the full span across the join,
    the width they share along it — which is one continuous wall from one horn's far edge to the other's.
    Behind `back_y` the two horns' own flares take over again and the wall between them starts, its nose
    left by this cutter's far cap.

    Everything is measured off both horns at every depth rather than extruded straight back from the
    mouth plane: the gap between two exponential horns widens as they narrow, so a prism would undercut
    the flare walls sideways and still leave a fin of the wall it is meant to remove.

    Roundness follows the horns as well, since a horn that is round at its throat has already begun
    curving where a deep join ends; a plain rectangle that far in would take wood no flare ever reached.

    Behind `back_y` the wall between the two horns takes over, and it does not start at full thickness:
    the cutter carries on as a **wedge**, leaving `_JOIN_WEDGE_EDGE_M` of the gap between the two flares at
    `back_y` and all of it a wedge-length later. So the wall begins with a straight edge across the horns and
    thickens behind it, which is a splitter, instead of filling the gap from the start.

    Both ends are closed by a zero-size ring at the same depth, the way `cap_throat` shuts a flare: the
    solver wants a closed volume. Returns None when the two horns have nothing between them to remove.
    """
    front_y = min(first["cut_front_y"], second["cut_front_y"])
    if back_y - front_y <= 1e-9:
        return None

    axis = _join_axis(first, second, front_y)
    if axis is None:
        return None

    steps = _FLARE_STEPS if EXPONENTIAL in (first["flare"], second["flare"]) else 1
    # The rounder of the two at the far end decides the sampling: a cross-section that stays square all
    # the way needs four vertices, one that curves needs enough of them to curve with.
    curved = max(_horn_roundness(first, back_y), _horn_roundness(second, back_y)) > 1e-9
    count = _morph_count(4) if curved else None

    rings = []
    centre = half = None
    for step in range(steps + 1):
        y = front_y + (back_y - front_y) * step / steps
        placed = _join_section(first, second, axis, y)
        if placed is None:
            return None

        centre, half, roundness = placed
        if step == 0:
            rings.append(_ring(centre, 0.0, 0.0, y, 4))
        rings.append(_ring(centre, half[0], half[1], y, 4, roundness, count))

    rings.append(_ring(centre, 0.0, 0.0, back_y, 4))

    return rings


def _wedge_rings(first, second, back_y):
    """The taper on the leading edge of the wall between two joined horns.

    The wall does not begin at full thickness: it begins with a straight edge across the horns and thickens
    behind it, which is how a splitter between two horn paths is made and what stops the pair reading as
    two separate holes. So this leaves `_JOIN_WEDGE_EDGE_M` of the gap between the two flares at the join and
    all of it a wedge-length deeper, so the wall is wedge-shaped in section — while its edge stays a straight
    band from one side wall to the other.

    Its own closed volume rather than more rings on the common section: the two shapes meet at the same
    depth, and one ring stack passing from one to the other there is a slab of zero thickness — which the
    solver turns into non-manifold scrap. Overlapping closed volumes it handles, which is what
    `_carve`'s `use_self` is for.
    """
    axis = _join_axis(first, second, back_y)
    if axis is None:
        return None

    # At most as far as the shallower throat: past that there are no flares left for a wall to sit between.
    throat_y = min(horn["cut_front_y"] + horn["cut_depth"] for horn in (first, second))
    length = min(_JOIN_WEDGE_M, throat_y - back_y)
    if length <= 1e-9:
        return None

    # One cut per face of the wall. Taking a single slab out of the middle instead would thin the wall
    # from the inside: it would come to its edge at the *back*, two fins growing off the flares, which is
    # the shape upside down. The wall is thinnest at the front, so what has to come off is a taper along
    # each of its two faces.
    low = first if first["centre"][axis] < second["centre"][axis] else second
    high = second if low is first else first

    return [
        _wedge_side_rings(low, high, axis, back_y, length, 1.0),
        _wedge_side_rings(high, low, axis, back_y, length, -1.0),
    ]


def _wedge_side_rings(horn, other, axis, back_y, length, direction):
    """One face of that taper: what comes off the wall on `horn`'s side of it.

    It is `horn`'s own cross-section, pushed `direction` across the join by the layer being taken off —
    so the cut follows the flare it belongs to, rounding included, instead of being a shape of its own.
    A straight-sided strip does not survive here: where a horn has begun rounding towards its throat, a
    strip cut to its outer bounds takes wood the flare never reached and leaves a step along the wall.

    The layer is half of what the gap has over the wall's edge at the join, thinning to nothing a wedge-length
    deeper. Both faces stop short of the middle of the gap by half that edge, so it runs straight across a
    symmetrical pair, since both faces are pushed the same distance.
    """
    rings = []
    centre = None
    # Starting a little in front of the join, inside what the common section has already taken out. Both
    # would otherwise close off in the same plane, and two coplanar caps leave the solver a scrap face.
    for step in range(-1, _JOIN_WEDGE_RINGS + 1):
        t = max(step, 0) / _JOIN_WEDGE_RINGS
        at_y = back_y + length * t
        y = at_y if step >= 0 else back_y - _CUTTER_OVERLAP
        gap = _join_gap(horn, other, axis, at_y)
        if gap is None:
            break

        placed, half, roundness = _horn_section(horn, at_y)
        centre = list(placed)
        # Never quite nothing: at the far end the cut would otherwise land exactly on the flare's own
        # wall, and coincident faces are what the solver drops.
        layer = max((gap[1] - gap[0] - _JOIN_WEDGE_EDGE_M) / 2.0 * (1.0 - t), _JOIN_SIDE_INSET)
        # The facing wall moves across the join by the layer being taken off; the far one moves the other
        # way by a margin, so this cutter's back is inside the flare's own rather than exactly on it —
        # the whole cut would sit on the horn's surface otherwise, and coincident faces come out as holes.
        margin = 2.0 * _JOIN_SIDE_INSET
        centre[axis] += direction * (layer + margin) / 2.0
        half[axis] += (layer - margin) / 2.0
        # And short of the side walls, for the same reason from the other direction — twice the common
        # section's own margin, so the two cutters' walls do not land on each other either.
        half[1 - axis] -= 2.0 * _JOIN_SIDE_INSET

        if step < 0:
            rings.append(_ring(tuple(centre), 0.0, 0.0, y, 4))
        # Square where the wall comes to its edge, the flare's own roundness by the time the taper is
        # done. Rounded from the start, the cut would follow the flare inwards near the side walls and
        # stop short of the wall's edge, leaving that edge higher there.
        rings.append(_ring(tuple(centre), half[0], half[1], y, 4, roundness * t, _morph_count(4)))

    if len(rings) < 3:
        return None
    rings.append(_ring(tuple(centre), 0.0, 0.0, rings[-1][0][1], 4))

    return rings


def _carve(body, name, openings):
    """Cut every opening out of the body in one boolean, then delete the cutter.

    One cutter holding all the openings rather than one boolean per opening. Sequentially cutting a solid
    body five times leaves the mesh progressively messier and the EXACT solver starts dropping cuts — the
    symptom was one of two identical LF horns getting its driver bore and the other silently not. Disjoint
    closed volumes in a single cutter is a problem the solver handles exactly once, and faster.
    """
    if not openings:
        return

    cutter = _merged_object(name, openings, None)
    bpy.context.collection.objects.link(cutter)

    modifier = body.modifiers.new(name="baffle-openings", type="BOOLEAN")
    modifier.operation = "DIFFERENCE"
    modifier.object = cutter
    modifier.solver = "EXACT"
    # Nothing here builds an intentionally self-intersecting cutter, but two features close together on a
    # baffle can still overlap, and the default is to discard such a cut without a word.
    modifier.use_self = True

    bpy.context.view_layer.objects.active = body
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    bpy.data.objects.remove(cutter, do_unlink=True)


def _disc_rings(diameter, front_y, depth, centre):
    """A closed cylinder, for punching a driver's round hole in a generated baffle."""
    radius = diameter / 2.0

    return [
        _ring(centre, 0.0, 0.0, front_y, None),
        _ring(centre, radius, radius, front_y, None),
        _ring(centre, radius, radius, front_y + depth, None),
        _ring(centre, 0.0, 0.0, front_y + depth, None),
    ]


def _rim_rings(diameter, width, front_y, depth, centre):
    """A closed flat ring `width` wide round a round grille's edge, standing `_GRILLE_RIM_DEPTH_M` proud of it."""
    outer = diameter / 2.0
    inner = outer - width
    near, far = front_y - _GRILLE_RIM_DEPTH_M, front_y + depth
    rings = [
        _ring(centre, inner, inner, near, None),
        _ring(centre, outer, outer, near, None),
        _ring(centre, outer, outer, far, None),
        _ring(centre, inner, inner, far, None),
    ]

    return rings + rings[:1]


def _box_rings(centre, half_w, half_h, front_y, depth):
    """A closed straight-walled box along +Y: a cell's cutter, or a cell's back panel."""
    return [
        _ring(centre, 0.0, 0.0, front_y, None),
        _ring(centre, half_w, half_h, front_y, 4, roundness=0.0),
        _ring(centre, half_w, half_h, front_y + depth, 4, roundness=0.0),
        _ring(centre, 0.0, 0.0, front_y + depth, None),
    ]


# How strongly an exponential cell wall bows. The wall runs through the same two end depths as the straight one,
# and at its middle it stands this much of the way between them: 1 / (1 + e^(k/2)), so about 22 % at k = 2.5.
_CELL_BOW = 2.5
_CELL_BOW_RINGS = 24


def _bowed_cell_rings(centre, half_w, half_h, front_y, depth, tilt):
    """A cell's cutter whose back wall bows forward along an exponential instead of lying in a plane.

    Built as a stack of cross-sections across the tilt, each a rectangle reaching from in front of the baffle back
    to the wall's depth there, so the walls square to the tilt stay flat and only the back wall curves. The two end
    depths are the straight wall's, `BaffleFeature::cellBackDepths()`, which is what the validator checks, and
    in between the wall stands in front of the straight one. That is the TMS-2's port: flat sides and top, and a
    floor that rises in a curve from the front to the slot at the top of the back.
    """
    turn, angle = tilt
    cx, cz = centre
    extent = half_w if turn == "yaw" else half_h
    offset = extent * abs(math.tan(angle))
    shallow, deep = depth - offset, depth + offset
    rising = angle > 0
    scale = math.exp(_CELL_BOW) - 1.0
    near = front_y - _CUTTER_OVERLAP

    rings = []
    for index in range(_CELL_BOW_RINGS + 1):
        u = -extent + 2.0 * extent * index / _CELL_BOW_RINGS
        t = (u + extent) / (2.0 * extent)
        t = t if rising else 1.0 - t
        back = front_y + shallow + (deep - shallow) * (math.exp(_CELL_BOW * t) - 1.0) / scale
        if turn == "yaw":
            x = cx + u
            rings.append([
                (x, near, cz - half_h), (x, near, cz + half_h), (x, back, cz + half_h), (x, back, cz - half_h),
            ])
        else:
            z = cz + u
            rings.append([
                (cx - half_w, near, z), (cx + half_w, near, z), (cx + half_w, back, z), (cx - half_w, back, z),
            ])

    def cap(ring):
        return [tuple(sum(point[k] for point in ring) / 4.0 for k in range(3))]

    return [cap(rings[0])] + rings + [cap(rings[-1])]


def _cell_tilt(feature):
    """A cell's back-wall tilt or a tube's bend as (turn, angle in radians), or None when it has none."""
    angle = feature.get("angle_deg") or 0.0
    if not angle:
        return None
    width, height = feature["mouth_m"]

    return feature.get("turn") or ("yaw" if height >= width else "pitch"), math.radians(angle)


def _shear_back(rings, centre, tilt, from_index=0):
    """Push every ring from `from_index` on back by its offset across the cell times tan(angle).

    That turns a box's square back face into the tilted wall `BaffleFeature::cellBackDepths()` describes,
    still passing through the box's depth at its centre. The front rings stay where they are, so the
    opening in the baffle keeps its rectangle.
    """
    turn, angle = tilt
    slope = math.tan(angle)
    sheared = list(rings[:from_index])
    for ring in rings[from_index:]:
        sheared.append([
            (x, y + ((x - centre[0]) if turn == "yaw" else (z - centre[1])) * slope, z) for x, y, z in ring
        ])

    return sheared


def _tilt_rings(rings, pivot, tilt):
    """Rotate rings about `pivot` so that what faced -y faces out of a wall `_shear_back()` tilted."""
    turn, angle = tilt
    px, py, pz = pivot
    cos, sin = math.cos(angle), math.sin(angle)
    tilted = []
    for ring in rings:
        points = []
        for x, y, z in ring:
            across = (x - px) if turn == "yaw" else (z - pz)
            back = y - py
            across, back = across * cos - back * sin, across * sin + back * cos
            points.append((px + across, py + back, z) if turn == "yaw" else (x, py + back, pz + across))
        tilted.append(points)

    return tilted


def _fin(name, feature, baffle_y, baffle_z0, material):
    """A thin plate behind the baffle, turned about its front edge and optionally mitred.

    The arithmetic is `BaffleFeature::finFootprint()` on the PHP side, which the validator checks: the long
    front edge is the axis unless `turn` names the other one, `angle_deg` swings the back towards +x on a yaw
    and +z on a pitch, and the turned plate is shifted back until its foremost corner touches the baffle
    plane, so nothing reaches out of the bounding box. `setback_m` moves it further back from there. `mitre`
    cuts the front and back edges parallel to the depth axis, so mirrored neighbours share one cut face. A round
    fin is a disc that never turns.
    """
    at_x, at_z = feature["at_m"]
    at_z += baffle_z0
    width, height = feature["mouth_m"]
    depth = feature["depth_m"]
    if feature.get("round"):
        front = baffle_y + (feature.get("setback_m") or 0.0)

        return _shell(name, _disc_rings(width, front, depth, (at_x, at_z)), material)

    # A yaw turns the plate about a vertical front edge, a pitch about a horizontal one. Unstated, it is the
    # longer edge, which is what the plan carries for every fin since BaffleFeature::toArray() resolves it.
    vertical = (feature.get("turn") or ("yaw" if height >= width else "pitch")) == "yaw"
    thickness, length = (width, height) if vertical else (height, width)
    angle = math.radians(feature.get("angle_deg") or 0.0)
    # A mitred plate keeps its front and back edges parallel to the depth axis, so two mirrored neighbours
    # share one cut face and a zigzag of them has a single point at every corner. The plan resolves it to
    # false on anything but a turned plate, which keeps the division away from a zero sine.
    mitre = bool(feature.get("mitre"))

    section = []
    for u, y in ((-thickness / 2, 0.0), (thickness / 2, 0.0), (thickness / 2, depth), (-thickness / 2, depth)):
        if mitre:
            section.append((y * math.sin(angle), y * math.cos(angle) - u / math.sin(angle)))
        else:
            section.append((u * math.cos(angle) + y * math.sin(angle), -u * math.sin(angle) + y * math.cos(angle)))
    front = baffle_y + (feature.get("setback_m") or 0.0) - min(y for _, y in section)

    verts = []
    for along in (-length / 2, length / 2):
        for lateral, y in section:
            if vertical:
                verts.append((at_x + lateral, front + y, at_z + along))
            else:
                verts.append((at_x + along, front + y, at_z + lateral))
    faces = [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]

    return _mesh_object(name, verts, faces, material)


def _punched_sheet(name, centre, front_y, feature, material, pivot, tilt):
    """A sheet with square holes, drawn as crossing flat strips, so every viewer shows the holes.

    The pitch gives way by less than half a hole over the whole sheet, so a strip closes each edge. On a round sheet
    the strips end at the edge, and with `dome_m` they follow a parabola whose middle bulges that far forward.
    `tilt` turns the sheet with the cell wall it covers.
    """
    mouth, dome = feature["mouth_m"], feature.get("dome_m") or 0.0
    pitch = feature.get("pitch_m") or GRILLE_PITCH_M
    web = pitch - (feature.get("hole_m") or GRILLE_HOLE_M)
    steps = _GRILLE_DOME_STEPS if dome else 1
    verts, faces = [], []
    for level, (across, along) in enumerate((mouth, mouth[::-1])):
        holes = max(1, round((across - web) / pitch))
        for index in range(holes + 1):
            near = -across / 2.0 + index * (across - web) / holes
            half = along / 2.0
            if feature.get("round"):
                half = math.sqrt(max(0.0, half**2 - max(-near, near + web) ** 2))
            if half == 0.0:
                continue
            first = len(verts)
            for step in range(steps + 1):
                run = half * (2.0 * step / steps - 1.0)
                for side in (near, near + web):
                    x, z = (run, side) if level else (side, run)
                    bulge = dome * (1.0 - (x * x + z * z) * 4.0 / across**2)
                    verts.append((centre[0] + x, front_y + level * _STRIP_LAYER_M - bulge, centre[1] + z))
            faces += [(at, at + 1, at + 3, at + 2) for at in range(first, len(verts) - 2, 2)]

    sheet = _mesh_object(name, _tilt_rings([verts], pivot, tilt)[0] if tilt else verts, faces, material)
    sheet.data.shade_smooth()

    return sheet


def _plug(name, diameter, base_y, depth, centre, material):
    """A solid dome `depth` tall standing forward from `base_y`, as a phase plug in front of a driver."""
    radius = diameter / 2.0
    rings = [_ring(centre, 0.0, 0.0, base_y, None), _ring(centre, radius, radius, base_y, None)]
    for index in range(1, _DOME_RINGS * 2 + 1):
        angle = (math.pi / 2.0) * index / (_DOME_RINGS * 2)
        dome = radius * math.cos(angle)
        rings.append(_ring(centre, dome, dome, base_y - depth * math.sin(angle), None))

    return _shell(name, rings, material)


def _tube_rings(diameter, wall, front_y, depth, centre, bend):
    """A port's open pipe as it is seen from the front: its rim at the baffle, its straight bore and the bend.

    One sheet like a horn's flare, because the outside of the pipe faces the inside of the cabinet. The bend turns
    about the inside of the corner, `depth` behind the baffle, so the open end stays within the pipe's own width.
    """
    radius = diameter / 2.0
    bore = radius - wall
    rings = [
        _ring(centre, radius, radius, front_y, None),
        _ring(centre, bore, bore, front_y, None),
        _ring(centre, bore, bore, front_y + depth, None),
    ]
    if bend:
        turn, angle = bend
        side = math.copysign(radius, angle)
        # A yaw reads only the pivot's x and a pitch only its z.
        pivot = (centre[0] + side, front_y + depth, centre[1] + side)
        straight_end = rings[-1:]
        for step in range(1, _BEND_STEPS + 1):
            rings += _tilt_rings(straight_end, pivot, (turn, -angle * step / _BEND_STEPS))

    return rings


def _flange_rings(flange, profile, opening, centre, baffle_y):
    """The rings of a flange from its outline on the baffle in to the ring of the `opening` it surrounds.

    Each vertex stands on the line from the middle through its own vertex of the opening, so the flange and what is
    behind the opening are one continuous shell.
    """
    half_w, half_h = flange["size_m"][0] / 2.0, flange["size_m"][1] / 2.0
    corner_w, corner_h = half_w - flange["radius_m"], half_h - flange["radius_m"]

    # How many times further out than its vertex of the opening each point of the outline lies.
    reaches = []
    for x, _, z in opening:
        across, up = abs(x - centre[0]), abs(z - centre[1])
        reach = min(half_w / max(across, 1e-9), half_h / max(up, 1e-9))
        if across * reach > corner_w and up * reach > corner_h:
            # The line leaves through a corner, so it ends at the corner's arc instead of the side.
            length = across * across + up * up
            towards = across * corner_w + up * corner_h
            beyond = corner_w * corner_w + corner_h * corner_h - flange["radius_m"] ** 2
            reach = (towards + math.sqrt(towards * towards - length * beyond)) / length
        reaches.append(max(reach, 1.0))

    rings = []
    for inward, rise in profile:
        ring = []
        for (x, _, z), reach in zip(opening, reaches, strict=True):
            scale = reach + (1.0 - reach) * inward
            ring.append((
                centre[0] + (x - centre[0]) * scale,
                baffle_y - flange["proud_m"] * rise,
                centre[1] + (z - centre[1]) * scale,
            ))
        rings.append(ring)

    return rings


def _flanged(name, feature, rings, centre, baffle_y, material, screw_material):
    """A bought part from its flange inwards: `rings` behind the flange's opening as one shell, and the screws."""
    flange = feature["flange"]
    outline = _flange_rings(flange, _FLANGE_PROFILES[feature["kind"]], rings[0], centre, baffle_y)
    objects = [_smooth(_shell(name, outline + rings, material))]
    if flange["screws_m"]:
        front = baffle_y - flange["proud_m"]
        objects.append(_merged_object(name + "-screws", [
            _shell_geometry(_disc_rings(_SCREW_HEAD_M, front, flange["proud_m"], (centre[0] + x, centre[1] + z)))
            for x, z in flange["screws_m"]
        ], screw_material))

    return objects


def _feature_material(feature, role, default, roughness):
    """The feature's own `color` as a material, or the shared one when it states none."""
    color = feature.get("color")

    return materials.feature(role, color, roughness) if color else default


def _join(feature, state, placed, openings):
    """Add this horn's join to the cutters, if it has one and both sides can carry it.

    Everything a join needs is already stated by the two horns, so a spec that names a pair the builder
    cannot pair is a spec that means something else — it says so and builds the two horns unjoined,
    rather than inventing a cavity. `specs:validate` rejects all of these before a build gets here; the
    checks are repeated because a build plan can be written by hand.
    """
    join = feature.get("join")
    if not join:
        return

    partner = placed.get(join["with"])
    if not state["cut"]:
        print("sdwa5-3d: skipping the join on %s — an imported shell has its holes already"
              % feature["id"])

        return
    if partner is None or not partner.get("cut") or "mouth" not in partner:
        print("sdwa5-3d: skipping the join on %s — no carved horn %r before it"
              % (feature["id"], join["with"]))

        return

    rings = _join_rings(state, partner, state["front_y"] + join["depth_m"])
    if rings is None:
        print("sdwa5-3d: skipping the join on %s — nothing between it and %s to remove"
              % (feature["id"], join["with"]))

        return

    openings.append(_shell_geometry(rings))

    for side in _wedge_rings(state, partner, state["front_y"] + join["depth_m"]) or ():
        if side is not None:
            openings.append(_shell_geometry(side))

    # The pair's mouth is one opening, so it is rolled over as one: rounding each flare on its own would
    # leave the corner unrolled exactly where the two run together, which is the middle of what you see.
    axis = _join_axis(state, partner, state["cut_front_y"])
    collar = _collar_rings(
        lambda y: _join_section(state, partner, axis, y),
        state["front_y"], _MOUTH_ROUNDOVER_M, _morph_count(4),
    ) if axis is not None else None
    if collar is not None:
        openings.append(_shell_geometry(collar))
        state["mouth_rolled"] = partner["mouth_rolled"] = True


def _in_bore(polygon, bore):
    """Whether a face is the wall or the floor of a driver's bore, a cylinder given as (front centre, unit axis,
    radius, depth).

    Tested by facing as well as position, because a face's centre alone says little about a large face: a
    cell's side walls are a few big faces whose centres fell inside the cylinder and turned the ESX's horns
    black. The wall faces across the axis at the bore's radius and the floor faces along it at its depth.
    """
    (cx, cy, cz), (ax, ay, az), radius, depth = bore
    point, normal = polygon.center, polygon.normal
    dx, dy, dz = point.x - cx, point.y - cy, point.z - cz
    along = dx * ax + dy * ay + dz * az
    if not -0.012 <= along <= depth + 0.002:
        return False
    off = math.sqrt(max(dx * dx + dy * dy + dz * dz - along * along, 0.0))
    facing = abs(normal.x * ax + normal.y * ay + normal.z * az)
    if facing < 0.05:
        return abs(off - radius) <= 0.003
    if facing > 0.95:
        return abs(along - depth) <= 0.002 and off <= radius + 0.002

    return False


def _paint_front(body, layout, baffle_y, baffle_z0, material, bores=()):
    """Give the front face and the walls of every opening carved into it their own colour.

    A face counts as front when it faces straight forward on the baffle plane, or when it lies behind that plane
    inside the outline of a top-level feature, which is every wall the carve left: a horn's flare, a cell's sides
    and back, a driver's bore and the roundover at a mouth. The outline is widened by that roundover only as deep
    as the roundover reaches. Widened all the way back, it took in the ESX's handle cups, whose floors lie 5 mm
    outside its horns. Only faces still on the cabinet material are painted, so nothing that already took
    another colour is overwritten.

    A driver's bore is left out. `bores` holds each cut cone as (front centre, axis, radius, depth), and its wall stays
    the cabinet's colour, which reads as the driver's basket. Painted, it showed as a white ring round every ESX
    cone where the bore stands in front of the surround on the tilted wall. A tube's bore shows only through the
    tube's open end, as the inside of the cabinet, and stays unpainted too.

    Returns the number of faces painted.
    """
    margin = _MOUTH_ROUNDOVER_M + 0.002
    outlines = []
    deepest = 0.0
    for feature in layout["features"]:
        if feature.get("inside") or feature["kind"] in ("fin", "grille", "tube"):
            continue
        at_x, at_z = feature["at_m"]
        half_w, half_h = feature["mouth_m"][0] / 2, feature["mouth_m"][1] / 2
        outlines.append((at_x - half_w, at_x + half_w, at_z + baffle_z0 - half_h, at_z + baffle_z0 + half_h))
        deepest = max(deepest, feature["depth_m"])

    mesh = body.data
    slot = len(mesh.materials)
    mesh.materials.append(material)

    painted = 0
    for polygon in mesh.polygons:
        if polygon.material_index != 0:
            continue
        centre = polygon.center
        on_front = polygon.normal.y < -0.999 and abs(centre.y - baffle_y) < 0.001
        grow = margin if centre.y < baffle_y + margin else 0.001
        inside = baffle_y + 0.0005 < centre.y < baffle_y + deepest + 0.01 and any(
            left - grow <= centre.x <= right + grow and bottom - grow <= centre.z <= top + grow
            for left, right, bottom, top in outlines
        )
        if inside and any(_in_bore(polygon, bore) for bore in bores):
            continue
        if on_front or inside:
            polygon.material_index = slot
            painted += 1

    return painted


def build_features(plan, material_set, baffle_y, carve_into=None):
    """Build every baffle feature. Returns a list of objects, empty when there is no layout.

    `carve_into` is the cabinet body when the shell was generated rather than imported. A generated body
    is a solid closed box, so a feature drawn behind its front face would simply be buried in the wood —
    the openings have to be cut. A horn *is* a tapered hole in a baffle, so for those the flare is carved
    straight into the cabinet and its own material forms the walls, which is what a wooden horn actually
    is. An imported CAD shell already has its holes, so nothing is cut and only the parts behind them are
    added.
    """
    layout = plan.get("baffle_layout")
    if not layout:
        # A plain front still takes its own colour, as the ESF's does, on the face alone.
        front_color = plan["appearance"].get("front_color")
        if front_color and carve_into is not None:
            _paint_front(carve_into, {"features": []}, baffle_y, 0.0, materials.feature("front", front_color, 0.75))
        return []

    dims = plan["geometry"]["dimensions_m"]

    # A feature's `at_m` is [x, z] in the baffle frame — origin at the centre of the front face, which is
    # the frame a tape measure across a baffle gives you. The builder works in bottom-center coordinates,
    # so every z shifts up by half the height. Without this the features sit below the floor.
    baffle_z0 = dims["height"] / 2

    horn_material = material_set[materials.HORN]
    cone_material = material_set[materials.CONE]
    cabinet_material = material_set[materials.CABINET]

    objects = []
    openings = []
    placed = {}
    bores = []

    for feature in layout["features"]:
        name = "%s-%s" % (plan["id"], feature["id"])
        mouth = feature["mouth_m"]
        depth = feature["depth_m"]
        nested = bool(feature.get("inside"))

        if nested:
            parent = placed.get(feature["inside"])
            if parent is None:
                print("sdwa5-3d: skipping %s — no such parent feature %r"
                      % (feature["id"], feature["inside"]))
                continue
            # A phase plug sits at the far end of its host horn, facing forward out of the throat, unless it
            # states how far behind its host's mouth its own starts.
            centre = parent["centre"]
            front = parent["front_y"] + parent["depth"] - depth
            if feature.get("setback_m") is not None:
                front = parent["front_y"] + feature["setback_m"]
                # A horn set back may stand anywhere in its host's mouth, as the TMS-2's HF horn does at the top
                # of the port below it.
                if feature.get("at_m") is not None:
                    centre = (feature["at_m"][0], feature["at_m"][1] + baffle_z0)
        else:
            at_x, at_z = feature["at_m"]
            centre = (at_x, at_z + baffle_z0)
            front = baffle_y

        # Only openings that break the outer surface are cut; a nested plug already sits inside one. A cone
        # on a cell's back wall is the exception, because the wall is solid and the driver needs its hole.
        on_wall = nested and placed[feature["inside"]].get("kind") == "cell" and feature["kind"] in ("cone", "grille")
        tilt = placed[feature["inside"]].get("tilt") if on_wall else None
        if on_wall:
            front = parent["front_y"] + parent["depth"]
        flange = feature.get("flange")
        segments = None
        if flange:
            # A bought part lies on the baffle with its flange, so its opening starts at the flange's front.
            front -= flange["proud_m"]
            depth += flange["proud_m"]
            segments = _FLANGE_SEGMENTS
        cut = carve_into is not None and (not nested or on_wall)
        state = {"centre": centre, "front_y": front, "depth": depth, "cut": cut}

        if feature["kind"] == "fin":
            # Not cut: a fin is a part standing in a cell or a horn, seen through its opening.
            objects.append(_fin(name, feature, baffle_y, baffle_z0, _feature_material(
                feature, "fin", cabinet_material, 0.6,
            )))
            continue

        if feature["kind"] == "grille":
            # Not cut either: a sheet in front of what it covers. On a cell's back wall it stands off the wall
            # by enough to clear the driver's surround and turns with the wall; on the baffle `setback_m` is
            # measured from the cabinet's front face, so a grille can stand in front of an inset baffle. Without a
            # colour of its own it takes `appearance.grille.color`, which the plan resolves to the body's. Its parts
            # carry a mark, by which `export.show_grilles()` puts them on and takes them off.
            sheet_color = feature.get("color") or plan["appearance"]["grille"]["color"]
            pivot = None
            if on_wall:
                front = parent["front_y"] + parent["depth"] - _GRILLE_STANDOFF_M - depth
                pivot = (centre[0], parent["front_y"] + parent["depth"], centre[1])
            elif not nested:
                front = -dims["depth"] / 2 + (feature.get("setback_m") or 0.0)
            material = materials.feature("sheet", sheet_color, 0.6)
            parts = [_punched_sheet(name, centre, front, feature, material, pivot, tilt)]
            if feature.get("rim_m"):
                # A solid ring round the sheet's edge, which is what makes a black grille read against a black cone.
                rim = _rim_rings(feature["mouth_m"][0], feature["rim_m"], front, depth, centre)
                verts, faces = _shell_geometry(_tilt_rings(rim, pivot, tilt) if tilt else rim)
                rim_material = materials.feature("grille-rim", feature.get("rim_color") or sheet_color, 0.6)
                parts.append(_mesh_object(name + "-rim", verts, faces, rim_material))
            for part in parts:
                part[export.GRILLE_MARK] = True
            objects += parts
            continue

        if feature["kind"] == "plug":
            objects.append(_plug(
                name, feature["cone_diameter_m"], parent["front_y"] + parent["depth"], depth, centre,
                _feature_material(feature, "plug", cabinet_material, 0.6),
            ))
            continue

        if feature["kind"] == "tube":
            bend = _cell_tilt(feature)
            if cut:
                # A straight bore as deep as the bent end gets, because sideways that end stays within it.
                openings.append(_shell_geometry(
                    _disc_rings(mouth[0], front - _CUTTER_OVERLAP, feature["reach_m"] + _CUTTER_OVERLAP, centre),
                ))
            objects.append(_smooth(_shell(
                name, _tube_rings(mouth[0], feature["wall_m"], front, depth, centre, bend),
                _feature_material(feature, "tube", cabinet_material, 0.4),
            )))
            continue

        if feature["kind"] == "cell":
            half_w, half_h = mouth[0] / 2.0, mouth[1] / 2.0
            cell_tilt = _cell_tilt(feature)
            state.update({"kind": "cell", "tilt": cell_tilt})
            if cut and cell_tilt and feature.get("flare") == EXPONENTIAL:
                openings.append(_shell_geometry(_bowed_cell_rings(centre, half_w, half_h, front, depth, cell_tilt)))
            elif cut:
                rings = _box_rings(centre, half_w, half_h, front - _CUTTER_OVERLAP, depth + _CUTTER_OVERLAP)
                if cell_tilt:
                    # Only the back face and its cap tilt; the overlap in front of the baffle stays square.
                    rings = _shear_back(rings, centre, cell_tilt, from_index=2)
                openings.append(_shell_geometry(rings))
            if feature.get("color"):
                # The back wall in its own colour, as a panel standing just proud of the carved one: on it
                # exactly, the two faces would be coplanar and flicker. A hair narrower than the cell for
                # the same reason at its edges.
                lining = _box_rings(
                    centre, half_w - _LINING_GAP_M, half_h - _LINING_GAP_M,
                    front + depth - _LINING_GAP_M - _LINING_THICKNESS_M, _LINING_THICKNESS_M,
                )
                if cell_tilt:
                    lining = _shear_back(lining, centre, cell_tilt)
                objects.append(_shell(name + "-lining", lining, materials.feature("lining", feature["color"], 0.75)))
            placed[feature["id"]] = state
            continue

        if feature["kind"] == "cone":
            if cut:
                # A bore on a cell wall starts proud of the wall like every cutter, so it has to run on by the same
                # margin. Cut to the cone's own depth, its floor stood in front of the cone's neck and showed as a
                # ring round every ESX dust cap. A cone on the front keeps its depth, as every cone always had.
                bore_depth = depth + _CUTTER_OVERLAP + 0.001 if on_wall else depth
                disc = _disc_rings(mouth[0], front - _CUTTER_OVERLAP, bore_depth, centre)
                axis = [[(centre[0], front, centre[1]), (centre[0], front + 1.0, centre[1])]]
                if tilt:
                    disc = _tilt_rings(disc, (centre[0], front, centre[1]), tilt)
                    axis = _tilt_rings(axis, (centre[0], front, centre[1]), tilt)
                openings.append(_shell_geometry(disc))
                start, end = axis[0]
                direction = tuple(e - s for s, e in zip(start, end, strict=True))
                bores.append((start, direction, mouth[0] / 2, bore_depth - _CUTTER_OVERLAP))
            objects += _driver_cone(name, mouth[0], front, depth, _feature_material(
                feature, "cone", cone_material, 0.88,
            ), centre, tilt, segments)
            if flange:
                # The frame's inner edge runs back to the lip the surround starts at.
                radius = mouth[0] / 2.0
                lip = front + depth * _SURROUND_PROFILE[0][1]
                edge = [_ring(centre, radius, radius, y, None, count=segments) for y in (front, lip)]
                objects += _flanged(
                    name + "-frame", feature, edge, centre, baffle_y, horn_material, material_set[materials.RIGGING],
                )
        else:
            throat = feature["throat_m"] or min(mouth) * 0.2
            driver = feature.get("cone_diameter_m")
            shape = {
                "profile": feature.get("profile") or PYRAMID,
                "throat_profile": feature.get("throat_profile"),
                "sides": feature.get("sides"),
                "flare": feature.get("flare") or LINEAR,
                # Where along the flare the mouth's shape starts turning into the throat's. A stated
                # `throat_blend_m` keeps the walls straight until that far in front of the throat.
                "blend_from": max(0.0, 1.0 - feature["throat_blend_m"] / depth)
                if feature.get("throat_blend_m") else 0.0,
            }

            visible = min(driver, throat) if driver else None
            driver_depth = min(visible * 0.6, 0.12) if visible else 0.0
            state.update({
                "mouth": mouth, "throat": (throat, throat), "flare": shape["flare"],
                "cut_front_y": front - _CUTTER_OVERLAP, "cut_depth": depth + _CUTTER_OVERLAP,
                "mouth_round": 1.0 if shape["profile"] == ELLIPTICAL else 0.0,
                "throat_round":
                    1.0 if (shape["throat_profile"] or shape["profile"]) == ELLIPTICAL else 0.0,
                "blend_from": shape["blend_from"],
            })

            if cut:
                # The flare becomes a cavity in the cabinet itself. Starting the cutter slightly proud of
                # the baffle guarantees it breaks the surface instead of leaving a paper-thin skin.
                # A driver-loaded horn is cut through into its driver chamber, so the cone behind the
                # throat can actually be seen; an unloaded one stops at the throat.
                openings.append(_shell_geometry(_flare_rings(
                    mouth, (throat, throat), front - _CUTTER_OVERLAP, depth + _CUTTER_OVERLAP, centre,
                    cap_throat=True, cap_mouth=True,
                    bore_depth=(driver_depth + _CUTTER_OVERLAP) if visible else 0.0,
                    **shape,
                )))
            elif flange:
                rings = _flare_rings(
                    mouth, (throat, throat), front, depth, centre, cap_throat=not driver, segments=segments, **shape,
                )
                # Polished plastic, so it reflects like plastic (0.5) instead of like the library's matte paint.
                moulded = materials.feature(
                    "moulded", plan["appearance"].get("front_color") or plan["appearance"]["color"], 0.2, specular=0.5,
                )
                objects += _flanged(
                    name, feature, rings, centre, baffle_y, moulded, material_set[materials.RIGGING],
                )
            else:
                objects.append(_flare(
                    name, horn_material, mouth, (throat, throat), front, depth, centre,
                    cap_throat=not driver, **shape,
                ))

            if visible:
                # A horn-loaded driver sits behind the throat, seen through the aperture. Its cone is
                # clamped to the throat: a 12" cone behind a narrower throat would otherwise push
                # straight through the flare walls.
                objects += _driver_cone(
                    name + "-driver", visible, front + depth, driver_depth,
                    _feature_material(feature, "cone", cone_material, 0.88), centre,
                )

            _join(feature, state, placed, openings)

        placed[feature["id"]] = state

    # Mouth roundovers last, so a joined pair has already claimed its own — one roll round the shared
    # opening rather than one round each half of it.
    for state in placed.values():
        if not state.get("cut") or "mouth" not in state or state.get("mouth_rolled"):
            continue
        collar = _collar_rings(
            lambda y, horn=state: _horn_section(horn, y),
            state["front_y"], _MOUTH_ROUNDOVER_M, _morph_count(4),
        )
        if collar is not None:
            openings.append(_shell_geometry(collar))

    _carve(carve_into, plan["id"] + "-openings", openings)

    front_color = plan["appearance"].get("front_color")
    if front_color and carve_into is not None:
        painted = _paint_front(
            carve_into, layout, baffle_y, baffle_z0, materials.feature("front", front_color, 0.75), bores,
        )
        print("sdwa5-3d: front colour %s on %d face(s)" % (front_color, painted))

    if objects:
        print("sdwa5-3d: %d baffle feature object(s) (%s)"
              % (len(objects), layout["provenance"]))

    return objects


def build_coverage_cone(plan, material_set):
    """The cabinet's nominal dispersion, as a wireframe cone in front of the baffle.

    Lives in this module rather than with the other markers in `geometry.py` because the ring-and-shell
    machinery above is what draws it, and a dispersion pattern is the audio side of a cabinet rather than
    part of its box. It is a marker in every other respect: built only when the spec says something, and
    invisible to renders.

    Two flags carry the whole thing:

    * `hide_render` is not cosmetic. `export_glb` passes `use_renderable=True` precisely so markers stay in
      the .blend and out of the .glb, and `tools/check-glb.py` compares the exported bounding box against
      the declared dimensions to 1e-4 m. A visible ten-metre cone would fail that on every axis.
    * `display_type = "WIRE"` is what makes it usable. Solid, a 10 m cone swallows the cabinet it belongs
      to; as a wireframe it is something to sight along, which is the only reason to draw it.

    The apex sits at the middle of the baffle. That is a simplification worth naming: a real pattern
    originates from the drivers, which are spread across the baffle and cross over at different distances,
    so the cone answers "roughly where does this cabinet throw" and not "what does the summed response do".
    """
    audio = plan.get("audio") or {}
    spread = audio.get("coverage_spread_m")
    throw = audio.get("coverage_throw_m")
    if not spread or not throw:
        return []

    dims = plan["geometry"]["dimensions_m"]
    front_y = -dims["depth"] / 2.0
    centre = (0.0, dims["height"] / 2.0)

    # A zero-size ring collapses to one vertex, which is how `_shell_geometry` expresses an apex — so the
    # cone is two rings: a point on the baffle and the pattern's spread out at the throw distance.
    rings = [
        _ring(centre, 0.0, 0.0, front_y, sides=None),
        _ring(centre, spread[0] / 2.0, spread[1] / 2.0, front_y - throw, sides=None),
    ]

    cone = _shell("%s-coverage" % plan["id"], rings, material_set[materials.COVERAGE])
    cone.hide_render = True
    cone.display_type = "WIRE"

    return [cone]
