"""The types of speaker enclosures as plain geometry, one small data file per type in `types/`.

A file describes one cut in millimetres. `x` runs from the back of the box to its front. `y` runs up when the box is
seen from the side, and across it when it is seen from above. `section.py` draws the cut from it and `cutaway.py` the
box in 3D, so both show the same shape.

seen       "from the side" or "from above"
openings   the parts of the front that are open, as ranges of y
panels     lines through the middle of every inner panel; the outer walls follow from the size of the box
borders    lines where one part of the air ends and the next one starts, such as the inner end of a port
air        a name, its kind and points in it, which are also where its label stands. The kind is horn, port, chamber
           for one behind the cone or front for a chamber in front of it
closed     points in spaces that no sound reaches, such as the one behind a bent reflector
driver     size in inches, the middle of its hole in the panel, and the direction in which its cone looks
paths      the ways of the sound, each from the cone to the outside, and what it leaves the box by

    python shapes.py                       prints what every type would do
    python shapes.py OUT_FOLDER [TYPE…]    writes the types as polygons for Blender, which has no geometry library

`draw.sh` runs it together with the scripts that draw.
"""

import json
import math
import sys
from itertools import pairwise
from pathlib import Path

from shapely import LineString, Point, Polygon, box, unary_union
from shapely.affinity import affine_transform

TYPES = Path(__file__).parent / "types"
PANEL = 18
SOUND = 343.0

# One picture for dark pages and one for light ones, with the same meaning of every colour in both and in 3D.
COLOURS = {
    "": {"ground": "#08080c", "ink": "#e8e8f0", "panel": "#c9a27a", "driver": "#b9b9c6",
         "horn": "#1b4a7c", "chamber": "#6e3315", "front": "#7a4096", "port": "#05685a"},
    "-light": {"ground": "#f5f5f8", "ink": "#16161e", "panel": "#8f6a45", "driver": "#3a3a46",
               "horn": "#a9cdf6", "chamber": "#fbc7ab", "front": "#d8b0f5", "port": "#93e0cf"},
}


def load(name):
    """The data of one type, on top of the type it is `like`."""
    data = json.loads((TYPES / f"{name}.json").read_text(encoding="utf-8"))

    return {**load(data["like"]), **data} if "like" in data else data


def names():
    return sorted(file.stem for file in TYPES.glob("*.json"))


def spans(data):
    """How far the cut reaches in y, and how far the box goes on behind it."""
    if data["seen"] == "from above":
        return data["width"], data["height"]

    return data["height"], data["width"]


def driver_profile(inch):
    """Half of a cone driver as closed outlines of (radius, place on its axis), 0 being the front of its panel."""
    size = inch * 25.4
    rim, reach = 0.5 * size, 0.46 * size

    def sheet(points, thickness):
        return LineString(points).buffer(thickness / 2, cap_style="flat", join_style="mitre")

    return {
        "motor": Polygon([(0, -0.15 * size), (0.08 * size, -0.165 * size), (0.11 * size, -0.2 * size),
                          (0.11 * size, -0.25 * size), (0.25 * size, -0.25 * size), (0.25 * size, -0.4 * size),
                          (0, -0.4 * size)]),
        "cone": sheet([(rim, -5), (reach, -5), (0.435 * size, 7), (0.4 * size, -5), (0.105 * size, -0.2 * size)], 6),
        "basket": sheet([(reach, -6), (0.43 * size, -0.06 * size), (0.235 * size, -0.255 * size)], 7),
    }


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
            ends.append((corner[0] + (other[0] - corner[0]) * share, corner[1] + (other[1] - corner[1]) * share))
        for step in range(13):
            t = step / 12
            line.append(tuple((1 - t) ** 2 * a + 2 * t * (1 - t) * c + t ** 2 * b
                              for a, c, b in zip(ends[0], corner, ends[1], strict=True)))
    line.append(points[-1])

    return line


def around(free, part, data):
    """The pieces of the air that a part names by a point in them."""
    found = [piece for piece in pieces(free) if any(piece.contains(Point(point)) for point in part["at"])]
    if not found:
        raise ValueError(f"{data['name']}: no air at {part['at']} for {part['name']}")

    return unary_union(found)


def pieces(shape):
    return list(getattr(shape, "geoms", [shape]))


def shapes(data):
    """Panels, driver and every part of the air as polygons of the cut."""
    across, _ = spans(data)
    outline = box(0, 0, data["depth"], across)
    walls = outline - box(PANEL, PANEL, data["depth"] - PANEL, across - PANEL)
    for low, high in data["openings"].get("front", []):
        walls -= box(data["depth"] - PANEL - 1, low, data["depth"] + 1, high)
    inner = [LineString(line).buffer(PANEL / 2, cap_style="flat", join_style="mitre") for line in data["panels"]]
    panels = unary_union([walls, *inner]) & outline

    at, faces = data["driver"]["at"], data["driver"]["faces"]
    driver = {part: placed(shape, at, faces) for part, shape in driver_profile(data["driver"]["inch"]).items()}
    hole = placed(box(0, -2 * PANEL, 0.46 * data["driver"]["inch"] * 25.4, 2 * PANEL), at, faces)

    # The basket has windows, so the air behind the cone belongs to the chamber.
    free = outline - unary_union([panels - hole, driver["motor"], driver["cone"]])
    # The same air as the wall behind the driver shows it, where the cone only is the line between two parts.
    membrane = placed(box(0, -0.01, 0.48 * data["driver"]["inch"] * 25.4, 0.01), at, faces)
    behind = outline - unary_union([panels - hole, membrane])
    for line in data["borders"]:
        border = LineString(line).buffer(0.01, cap_style="flat")
        free, behind = free - border, behind - border

    air = [{**part, "shape": around(free, part, data), "wall": around(behind, part, data)} for part in data["air"]]

    return {
        "outline": outline,
        "panels": panels,
        "section": panels - hole,
        "driver": driver,
        "air": air,
        "rest": [piece for piece in pieces(free) if not any(part["shape"].contains(piece) for part in air)],
        "paths": [{**path, "way": rounded(path["way"])} for path in data["paths"]],
    }


def facts(data, parts):
    """What the shape would do: volume and tuning of the chamber, and how the horn opens along its way."""
    _, behind = spans(data)
    inside = (behind - 2 * PANEL) / 1000
    result = {}

    chambers = [part["shape"] for part in parts["air"] if part["kind"] in ("chamber", "front")]
    ports = [part["shape"] for part in parts["air"] if part["kind"] == "port"]
    result["chamber_l"] = [round(shape.area / 1000 * inside) for shape in chambers]
    if ports:
        chamber = min(chambers, key=ports[0].distance).area / 1e6 * inside
        left, low, right, high = ports[0].bounds
        area = (high - low) / 1000 * inside
        length = (right - left) / 1000 + 0.85 * math.sqrt(area / math.pi) * 1.5
        result["tuned_hz"] = round(SOUND / (2 * math.pi) * math.sqrt(area / (chamber * length)), 1)

    horn = horns(parts)
    ways = [path["way"] for path in data["paths"] if path["by"] == "Horn"]
    if horn:
        result["horn_m"] = round((LineString(ways[0]) & horn[0].buffer(1)).length / 1000, 2)
        result["horn_cm2"] = [round(width * inside * 10) * len(ways) for width in widths(ways[0], horn[0])]

    return result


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

    return {
        "name": data["name"],
        "seen": data["seen"],
        "depth": data["depth"],
        "across": across,
        "behind": behind,
        "panels": rings(parts["panels"]),
        "air": [{"kind": part["kind"], "shape": rings(part["wall"])} for part in parts["air"]],
        "driver": {
            **data["driver"],
            "parts": {part: rings(shape)[0][0] for part, shape in driver_profile(data["driver"]["inch"]).items()},
        },
        "paths": [path["way"] for path in parts["paths"]],
        "panel": PANEL,
        "colours": COLOURS,
    }


if __name__ == "__main__":
    for name in sys.argv[2:] or names():
        data = load(name)
        parts = shapes(data)
        rest = [f"{piece.area / 100:.0f} cm² at {piece.centroid.x:.0f} {piece.centroid.y:.0f}"
                for piece in parts["rest"] if piece.area > 5000]
        print(name, facts(data, parts), "nobody's air", rest)
        if len(sys.argv) > 1:
            folder = Path(sys.argv[1])
            folder.mkdir(parents=True, exist_ok=True)
            (folder / f"{name}.json").write_text(json.dumps(export(data, parts)), encoding="utf-8")
