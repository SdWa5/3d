"""Speaker enclosures as plain geometry, one small data file per type in `types/` and per real speaker in `cabinets/`.

A file describes one cut in millimetres. `x` runs from the back of the box to its front. `y` runs up when the box is
seen from the side, and across it when it is seen from above. `section.py` draws the cut from it, `cutaway.py` the
box in 3D and `response.py` how loud a type plays, so all of them show the same shape.

seen       "from the side" or "from above"
openings   the parts of the front that are open, as ranges of y
panels     lines through the middle of every inner panel; the outer walls follow from the size of the box
borders    lines where one part of the air ends and the next one starts, such as the inner end of a port
air        a name, its kind and points in it, which are also where its label stands. The kind is horn, port, chamber
           for one behind the cone or front for a chamber or a line in front of it
           With `cut` its colour lies in the cut alone, not on the wall behind it
closed     points in spaces that stay without a colour, such as the one behind a bent reflector or the recess in front
           of a baffle
driver     size in inches, the middle of its hole in the panel, and the direction in which its cone looks
drivers    several instead of one `driver`. One with `passive`, its mass in kilograms and its resonance in hertz, has no
           motor. One with `deep` is a compression driver of that length, and its `size` is in millimetres. `steps`
           are its parts from the front to the back as [radius, length]. `long` is how many times as long as usual the
           motor of a cone is. `rim` gives the depth of a raised mounting ring from the driver face to its seat
           and `throat` describes a rear-mounted cone with a round plate, in millimetres from its mounting face
paths      the ways of the sound, each from its driver to the outside, and what it leaves the box by. A picture lets
           every way start in the middle of the driver: on its axis, or beside it at half its height. `starts` are the
           points it shows in place of the first one where response.py counts from elsewhere, and `line` is the middle
           of its line from the closed end on, where that lies behind the cone. A third number of a point is how far it
           lies behind the cut
shared     from which x on two lines run side by side without a panel between them

A real speaker also has some of these. `away` is a distance from the cut into the part of the box that is shown.

page       the folder of its page, where its pictures go
view       where the camera stands when the usual place hides something
panel      the thickness of its panels, 18 mm without it
back       the width of its back when that is narrower than the front
beside     how far the cut lies beside the middle, to pass through something that is not there
panels     also as {line, thick, from, to}, for one with a thickness of its own or that does not reach from side to side
sides      the outline of the side wall, where it does not fill the whole height and depth
front      the front edge of the lid and the floor as [x, away] from the middle to the side, where it is not straight
boards     panels that run from the back to the front: `x` is where they start and end, `ring` their outline as
           [y, away]. One with a `kind` is not wood but the air of a port, which ends in a hole in the front
horns      round and square horns and tubes: `wall` is the thickness, and every station is [x, y, half its height, half
           its width, corners, away]. 2 corners make an ellipse and 20 a rectangle

    python shapes.py                       prints the larger parts of the air that have no name
    python shapes.py OUT_FOLDER [NAME…]    writes them as polygons for Blender, which has no geometry library

A name may also be the path of a data file that lies elsewhere. `draw.sh` runs it together with the scripts that draw.
"""

import json
import math
import sys
from itertools import pairwise
from pathlib import Path

from shapely import LineString, Point, Polygon, box, unary_union
from shapely.affinity import affine_transform

TYPES = Path(__file__).parent / "types"
CABINETS = Path(__file__).parent / "cabinets"
PANEL = 18

# One picture for dark pages and one for light ones, with the same meaning of every colour in both and in 3D.
COLOURS = {
    "": {"ground": "#08080c", "ink": "#e8e8f0", "panel": "#c9a27a", "driver": "#b9b9c6",
         "horn": "#1b4a7c", "chamber": "#6e3315", "front": "#7a4096", "port": "#05685a"},
    "-light": {"ground": "#f5f5f8", "ink": "#16161e", "panel": "#8f6a45", "driver": "#3a3a46",
               "horn": "#a9cdf6", "chamber": "#fbc7ab", "front": "#d8b0f5", "port": "#93e0cf"},
}


def load(name):
    """The data of one type or cabinet, on top of the type it is `like`."""
    file = next(file for file in (TYPES / f"{name}.json", CABINETS / f"{name}.json", Path(name)) if file.is_file())
    data = json.loads(file.read_text(encoding="utf-8"))

    return {**load(data["like"]), **data} if "like" in data else data


def names(folder=TYPES):
    return sorted(file.stem for file in folder.glob("*.json"))


def spans(data):
    """How far the cut reaches in y, and how far the box goes on behind it."""
    if data["seen"] == "from above":
        return data["width"], data["height"]

    return data["height"], data["width"]


def drivers(data):
    return data.get("drivers") or [data["driver"]]


def driver_profile(driver):
    """Half of a driver as closed outlines of (radius, place on its axis), 0 being the front of its panel."""
    if "deep" in driver:
        radius, deep = driver["size"] / 2, driver["deep"]
        if "steps" in driver:
            place, steps = 0, []
            for wide, length in driver["steps"]:
                steps.append(box(0, place - length, wide, place))
                place -= length
            return {"motor": unary_union(steps)}
        return {"motor": Polygon([(0, 0), (0.6 * radius, 0), (0.6 * radius, -0.12 * deep), (radius, -0.12 * deep),
                                  (radius, -deep), (0, -deep)])}

    size = driver["inch"] * 25.4
    long = size * driver.get("long", 1)
    rim, reach = 0.5 * size, 0.46 * size
    cone = [(rim, -5), (reach, -5), (0.435 * size, 7), (0.4 * size, -5), (0.105 * size, -0.2 * size)]

    def sheet(points, thickness):
        return LineString(points).buffer(thickness / 2, cap_style="flat", join_style="mitre")

    if "throat" in driver:
        throat = driver["throat"]
        outer, inner = throat["outer"], throat["inner"]
        # The cone sits behind the annular plate. The frame seals the edge, leaving space for the cone to move.
        return {
            "plate": box(throat["radius"], 0, outer, throat["depth"]),
            "lip": box(*throat["lip"]),
            "frame": box(inner, -throat["frame"], outer, 0),
            "cone": sheet(throat["cone"], 3),
            "basket": sheet(throat["basket"], 6),
            "motor": Polygon(throat["motor"]),
        }

    if "passive" in driver:
        return {"cone": sheet([*cone, (0, -0.2 * size)], 6)}

    parts = {
        "motor": Polygon([(0, -0.15 * size), (0.08 * size, -0.165 * size), (0.11 * size, -0.2 * size),
                          (0.11 * size, -0.25 * long), (0.25 * size, -0.25 * long), (0.25 * size, -0.4 * long),
                          (0, -0.4 * long)]),
        "cone": sheet(cone, 6),
        "basket": sheet([(reach, -6), (0.43 * size, -0.06 * size), (0.235 * size, -0.255 * long)], 7),
    }

    if "rim" in driver:
        parts["rim"] = box(reach, -driver["rim"], rim, 0)
    return parts


def placed(shape, at, faces):
    """An outline of the driver on both sides of its axis, moved to its place in the cut."""
    length = math.hypot(*faces)
    along = (faces[0] / length, faces[1] / length)

    return unary_union([affine_transform(shape, [-along[1] * side, along[0], along[0] * side, along[1], *at])
                        for side in (1, -1)])


def rounded(points, radius=90):
    """The same way with round corners."""
    line = [points[0]]
    for before, corner, after in zip(points, points[1:], points[2:], strict=False):
        ends = []
        for other in (before, after):
            length = math.dist(corner, other)
            share = min(radius, length / 2) / length
            ends.append([from_here + (to - from_here) * share for from_here, to in zip(corner, other, strict=True)])
        for step in range(13):
            t = step / 12
            line.append(tuple((1 - t) ** 2 * a + 2 * t * (1 - t) * c + t ** 2 * b
                              for a, c, b in zip(ends[0], corner, ends[1], strict=True)))
    line.append(points[-1])

    return line


def drawn(path):
    """The way as a picture shows it. Every point has its distance behind the cut."""
    return [(x, y, sum(away)) for x, y, *away in path.get("starts", path["way"][:1]) + path["way"][1:]]


def around(free, part, data):
    """The pieces of the air that a part names by a point in them."""
    found = [piece for piece in pieces(free) if any(piece.contains(Point(point)) for point in part["at"])]
    if not found:
        raise ValueError(f"{data['name']}: no air at {part['at']} for {part['name']}")

    return unary_union(found)


def pieces(shape):
    return list(getattr(shape, "geoms", [shape]))


def in_cut(horn, wall):
    """The outline of a horn or a tube in the cut, with that much of its wall."""
    stations = horn["stations"]

    return Polygon([(x, y + high + wall) for x, y, high, *_ in stations]
                   + [(x, y - high - wall) for x, y, high, *_ in reversed(stations)])


def beside(horn):
    """How far the middle of a horn or a tube lies behind the cut."""
    return horn["stations"][0][5] if len(horn["stations"][0]) > 5 else 0


def rows(stations, wall, whole, steps=48):
    """A ring of [x, y, away] around every station, that much outside of it and open at the cut unless it is whole."""
    found = []
    for x, y, high, wide, corners, *away in stations:
        ring = []
        for step in range(steps if whole else steps // 2 + 1):
            angle = 2 * math.pi * step / steps - math.pi / 2
            up, side = (math.copysign(abs(value) ** (2 / corners), value) if abs(value) > 1e-9 else 0
                        for value in (math.sin(angle), math.cos(angle)))
            ring.append([x, y + up * (high + wall), sum(away) + side * (wide + wall)])
        found.append(ring)

    return found


def horn_body(horn):
    """The horn for Blender: its wall as rings inside and back outside, and the hole it needs in a panel."""
    stations, wall, whole = horn["stations"], horn["wall"], bool(beside(horn))
    front = [stations[0][0] + 2, *stations[0][1:]]

    return {
        "kind": horn.get("kind", "port" if whole else "horn"),
        "whole": whole,
        "rows": rows(stations, 0, whole) + rows(stations, wall, whole)[::-1],
        "hole": rows([front, *stations], wall, True),
    }


def panel_shapes(data):
    """Every inner panel as a polygon, with the range of `away` in which it exists."""
    found = []
    for panel in data["panels"]:
        given = panel if isinstance(panel, dict) else {"line": panel}
        thick = given.get("thick", data.get("panel", PANEL))
        shape = LineString(given["line"]).buffer(thick / 2, cap_style="flat", join_style="mitre")
        found.append((shape, given.get("from", 0), given.get("to")))

    return found


def shapes(data):
    """Panels, drivers and every part of the air as polygons of the cut."""
    across, _ = spans(data)
    panel = data.get("panel", PANEL)
    outline = box(0, 0, data["depth"], across)
    walls = outline - box(panel, panel, data["depth"] - panel, across - panel)
    for low, high in data["openings"].get("front", []):
        walls -= box(data["depth"] - panel - 1, low, data["depth"] + 1, high)
    inner = panel_shapes(data)
    panels = unary_union([walls, *(shape for shape, start, end in inner if not start and end is None)]) & outline

    placed_drivers, holes, solid, membranes = [], [], [], []
    for driver in drivers(data):
        at, faces = driver["at"], driver["faces"]
        parts = {part: placed(shape, at, faces) for part, shape in driver_profile(driver).items()}
        placed_drivers.append(parts)
        if driver.get("away"):
            continue
        solid += [shape for part, shape in parts.items() if part != "basket"]
        if "deep" in driver:
            membranes.append(parts["motor"])
            continue
        if "throat" in driver:
            # The side wall lies beyond this round driver, so all of the wall behind it belongs to the chamber.
            continue
        if "rim" in parts:
            membranes.append(parts["rim"])
        size = driver["inch"] * 25.4
        holes.append(placed(box(0, -2 * PANEL, 0.46 * size, 2 * PANEL), at, faces))
        membranes.append(placed(box(0, -0.01, 0.48 * size, 0.01), at, faces))

    horns = [horn for horn in data.get("horns", []) if not beside(horn)]
    boards = []
    for board in data.get("boards", []):
        reached = Polygon(board["ring"]).intersection(LineString([(-1, 0), (across + 1, 0)]))
        if "kind" not in board and reached.length:
            boards.append(box(board["x"][0], reached.bounds[0], board["x"][1], reached.bounds[2]))
    boards += [shape for shape, start, end in inner if not start and end is not None]
    section = (unary_union([panels, *boards]) if boards else panels) - unary_union(
        holes + [in_cut(horn, horn["wall"] / 2) for horn in horns])
    for horn in horns:
        section |= in_cut(horn, horn["wall"]) - in_cut(horn, 0)

    blown = [(in_cut(horn, 0) & outline) - unary_union([section, *solid]) for horn in horns]
    # The basket has windows, so the air behind the cone belongs to the chamber.
    free = outline - unary_union([section, *solid, *blown])
    # The same air as the wall behind the driver shows it, where the cone only is the line between two parts.
    behind = outline - unary_union([section, *membranes, *blown])
    for line in data["borders"]:
        border = LineString(line).buffer(0.01, cap_style="flat")
        free, behind = free - border, behind - border

    air = [{**part, "shape": around(free, part, data)} for part in data["air"]]
    for part in air:
        if not part.get("cut"):
            part["wall"] = around(behind, part, data)
    air += [{"kind": "horn", "at": [], "shape": shape} for shape in blown]

    return {
        "outline": outline,
        "panels": panels,
        "section": section,
        "drivers": placed_drivers,
        "tubes": [{"kind": horn.get("kind", "port"), "shape": in_cut(horn, 0)}
                  for horn in data.get("horns", []) if beside(horn)]
        + [{"kind": board["kind"], "shape": box(board["x"][0], min(y for y, _ in board["ring"]),
                                                board["x"][1], max(y for y, _ in board["ring"]))}
           for board in data.get("boards", []) if "kind" in board],
        "air": air,
        "rest": [piece for piece in pieces(free) if not any(part["shape"].contains(piece) for part in air)],
        "paths": [{**path, "way": rounded([point[:2] for point in path["way"]]), "drawn": rounded(drawn(path))}
                  for path in data["paths"]],
    }


def horns(parts):
    """The air of the horn. Without a chamber the driver hangs in the horn, whose walls are the panels alone then."""
    inside = not any(part["kind"] == "chamber" for part in parts["air"])

    return [part["wall" if inside else "shape"] for part in parts["air"] if part["kind"] == "horn"]


def widths(path, horn):
    """How wide the horn is in the middle of every straight part of its way, at a right angle to it."""
    found = []
    for start, end in pairwise(path):
        length = math.dist(start, end)
        middle = ((start[0] + end[0]) / 2, (start[1] + end[1]) / 2)
        aside = (-(end[1] - start[1]) / length * 3000, (end[0] - start[0]) / length * 3000)
        cut = LineString([(middle[0] - aside[0], middle[1] - aside[1]), (middle[0] + aside[0], middle[1] + aside[1])])
        for piece in pieces(cut & horn):
            if piece.distance(Point(middle)) < 1:
                found.append(piece.length)

    return found


def rings(shape):
    """Every polygon of a shape as its outline followed by its holes."""
    return [[[list(point) for point in ring.coords[:-1]] for ring in (polygon.exterior, *polygon.interiors)]
            for polygon in pieces(shape)]


def export(data, parts):
    across, behind = spans(data)
    half = behind / 2 + data.get("beside", 0)
    wall = data.get("panel", PANEL)

    return {
        "name": data["name"],
        "page": data.get("page"),
        "seen": data["seen"],
        "depth": data["depth"],
        "across": across,
        "half": half,
        "narrows": data.get("back", behind) / behind,
        "panels": [{"shape": ring, "from": 0, "to": None} for ring in rings(parts["panels"])]
        + [{"shape": ring, "from": start, "to": end} for shape, start, end in panel_shapes(data)
           if start or end is not None for ring in rings(shape & parts["outline"])],
        "boards": data.get("boards", []),
        "sides": data.get("sides"),
        "front": data.get("front"),
        "horns": [horn_body(horn) for horn in data.get("horns", [])],
        "air": [{"kind": part["kind"], "away": part.get("away"), "shape": rings(part["wall"])}
                for part in parts["air"] if "wall" in part],
        "drivers": [{
            **driver,
            "parts": {part: rings(shape)[0][0] for part, shape in driver_profile(driver).items()},
        } for driver in drivers(data)],
        "ways": [path["drawn"] for path in parts["paths"]],
        "panel": wall,
        "view": data.get("view"),
        "colours": COLOURS,
    }


if __name__ == "__main__":
    for name in sys.argv[2:] or names():
        data = load(name)
        parts = shapes(data)
        rest = [f"{piece.area / 100:.0f} cm² at {piece.centroid.x:.0f} {piece.centroid.y:.0f}"
                for piece in parts["rest"] if piece.area > 5000]
        print(name, "nobody's air", rest)
        if len(sys.argv) > 1:
            folder = Path(sys.argv[1])
            folder.mkdir(parents=True, exist_ok=True)
            (folder / f"{Path(name).stem}.json").write_text(json.dumps(export(data, parts)), encoding="utf-8")
