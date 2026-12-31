"""Renders an enclosure cut open: the far half of the box with its drivers, and the way of the sound as an arrow.

The shape comes from the same data file as the drawing of `section.py`. `shapes.py` writes it as polygons, because
Blender has no geometry library of its own.

    blender -b --factory-startup --python cutaway.py -- CUT.json OUT_FOLDER [--quick]
"""

import json
import math
import os
import sys
from functools import partial
from itertools import pairwise
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.geometry import tessellate_polygon

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "blender/standalone"))

import common  # noqa: E402  (after sys.path)
from lib import materials  # noqa: E402

DASH, GAP, TUBE = 46, 30, 6.5
# Where the camera stands and its focal length in millimetres.
VIEWS = {"from the side": ((-1.9, -0.8, 0.36), 54), "from above": ((-1.0, -0.22, 1.75), 46)}
ZONES = {"horn": "#1f6fd0", "chamber": "#b04a18", "front": "#9a45c0", "port": "#00a383"}


class Cut:
    """Turns a point of the drawing and its distance from the cut into a place in the scene."""

    def __init__(self, data):
        self.data = data
        self.side = data["seen"] == "from the side"
        self.half = data["half"]

    def wall(self, x, y, away):
        """The same for what ends at the side wall, which may come closer towards the back."""
        return self.place(x, y, away * (1 - (1 - self.data["narrows"]) * (1 - x / self.data["depth"])))

    def place(self, x, y, away):
        front = self.data["depth"] / 2 - x
        if self.side:
            return Vector((away - self.half / 2, front, y)) / 1000

        return Vector((y - self.data["across"] / 2, front, self.half - away)) / 1000

    def size(self):
        across, away = self.data["across"] / 1000, self.half / 1000

        return (away, across, self.data["depth"] / 1000) if self.side else (across, away, self.data["depth"] / 1000)


def prism(cut, polygon, start, end=None):
    """A polygon with its holes, from one distance behind the cut to another or to the far wall."""
    place = cut.wall if end is None else cut.place

    return between(polygon, *(partial(lambda away, x, y: place(x, y, away), away)
                              for away in (start, cut.half - cut.data["panel"] if end is None else end)))


def beam(cut, ring, start, end):
    """An outline of [y, away] from one depth of the box to another."""
    return between([ring], partial(cut.place, start), partial(cut.place, end))


def between(polygon, *ends):
    """A polygon with its holes as a body between two ends, each a function that gives a point its place."""
    bm = bmesh.new()
    levels = [[[bm.verts.new(end(*point)) for point in ring] for ring in polygon] for end in ends]
    triangles = tessellate_polygon([[Vector((*point, 0)) for point in ring] for ring in polygon])
    for level in levels:
        flat = [vert for ring in level for vert in ring]
        for corners in triangles:
            bm.faces.new([flat[index] for index in corners])
    for near, far in zip(*levels, strict=True):
        for index in range(len(near)):
            following = (index + 1) % len(near)
            bm.faces.new([near[index], near[following], far[following], far[index]])

    return bm


def around(cut, rows, closed, caps=False):
    """Rings of [x, y, away] joined one after another, and the last one with the first unless they get caps."""
    bm = bmesh.new()
    rows = [[bm.verts.new(cut.place(*point)) for point in ring] for ring in rows]
    for number, (near, far) in enumerate(pairwise(rows if caps else [*rows, rows[0]])):
        for index in range(len(near) if closed else len(near) - 1):
            following = (index + 1) % len(near)
            # The first half of the rings runs along the inside.
            bm.faces.new([near[index], near[following], far[following], far[index]]).material_index = \
                int(number >= len(rows) // 2 - 1)
    if caps:
        bm.faces.new(rows[0])
        bm.faces.new(rows[-1])
    elif not closed:
        for end in (0, -1):
            bm.faces.new([ring[end] for ring in rows]).material_index = 2

    return bm


def turned(cut, driver, outline, start, end):
    """An outline of (radius, place on the axis) turned around the axis of the driver, away from the cut."""
    length = math.hypot(*driver["faces"])
    along = (driver["faces"][0] / length, driver["faces"][1] / length)
    aside = (-along[1], along[0])
    steps = max(2, round((end - start) / 5))
    bm = bmesh.new()
    rows = []
    for step in range(steps + 1):
        angle = math.radians(start + (end - start) * step / steps)
        rows.append([bm.verts.new(cut.place(
            driver["at"][0] + along[0] * axis + aside[0] * radius * math.cos(angle),
            driver["at"][1] + along[1] * axis + aside[1] * radius * math.cos(angle),
            radius * math.sin(angle),
        )) for radius, axis in outline])
    for near, far in pairwise(rows):
        for index in range(len(outline)):
            following = (index + 1) % len(outline)
            bm.faces.new([near[index], near[following], far[following], far[index]])
    bm.faces.new(rows[0])
    bm.faces.new(rows[-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)

    return bm


def box(model, cut):
    """The panels up to the far wall, that wall, and on it the parts of the air in the colours of the drawing."""
    data, wall = cut.data, cut.data["panel"]
    wood, edge = model.material("plywood", "925f1f"), model.material("cut plywood", "e8cf9c")
    zones = {kind: model.material(kind, colour.lstrip("#"), roughness=0.9) for kind, colour in ZONES.items()}
    outline = data["sides"] or [[0, 0], [data["depth"], 0], [data["depth"], data["across"]], [0, data["across"]]]
    model.mesh_object("far-wall", between([outline], *(partial(lambda away, x, y: cut.wall(x, y, away), away)
                                                       for away in (cut.half - wall, cut.half))), "Box", wood)

    holes = []
    for driver in data["drivers"]:
        if "inch" in driver and "throat" not in driver:
            radius = 0.46 * driver["inch"] * 25.4
            cylinder = [[0, -3 * wall], [radius, -3 * wall], [radius, 3 * wall], [0, 3 * wall]]
            holes.append(turned(cut, driver, cylinder, -90, 270))
    holes += [around(cut, horn["hole"], closed=True, caps=True) for horn in data["horns"]]
    holes += [beam(cut, board["ring"], board["x"][0], board["x"][1] + 2) for board in data["boards"] if "kind" in board]
    if data["front"]:
        # What the front edge of the lid and the floor leaves away, as seen from above.
        ahead = data["depth"] + 50
        ring = [[ahead, -10], [data["front"][0][0], -10], *data["front"], [data["front"][-1][0], cut.half + 10],
                [ahead, cut.half + 10]]
        holes.append(between([ring], *(partial(lambda y, x, away: cut.place(x, y, away), y)
                                       for y in (-10, data["across"] + 10))))
    holes = [model.mesh_object(f"hole-{index + 1}", hole, "Box", wood) for index, hole in enumerate(holes)]

    for index, given in enumerate(data["panels"]):
        panel = model.mesh_object(f"panel-{index + 1}", prism(cut, given["shape"], given["from"], given["to"]), "Box",
                                  wood)
        common.difference(panel, holes)
        panel.data.materials.append(edge)
        towards = (cut.place(0, 0, 0) - cut.place(0, 0, 1)).normalized()
        plane = cut.place(0, 0, 0).dot(towards)
        for face in panel.data.polygons:
            if face.normal.dot(towards) > 0.99 and abs(face.center.dot(towards) - plane) < 1e-5:
                face.material_index = len(panel.data.materials) - 1
    for hole in holes:
        bpy.data.objects.remove(hole)

    for index, board in enumerate(data["boards"]):
        # The air of a port fills its hole in the front, which shows no other colour then.
        end = board["x"][1] - ("kind" in board) / 2
        model.mesh_object(f"board-{index + 1}", beam(cut, board["ring"], board["x"][0], end), "Box",
                          zones[board["kind"]] if "kind" in board else wood)
    for index, horn in enumerate(data["horns"]):
        shell = model.mesh_object(f"horn-{index + 1}", around(cut, horn["rows"], closed=horn["whole"]), "Box",
                                  zones[horn["kind"]])
        shell.data.materials.append(zones[horn["kind"]] if horn["whole"] else wood)
        shell.data.materials.append(edge)

    for part in data["air"]:
        # From above, the panels of the narrow port hide its floor, so its colour lies just below the cut.
        floor = part["away"] or (30 if part["kind"] == "port" and not cut.side else None)
        for index, polygon in enumerate(part["shape"]):
            sheet = prism(cut, polygon, cut.half - wall - 1) if floor is None else prism(cut, polygon, floor - 1, floor)
            model.mesh_object(f"{part['kind']}-{index + 1}", sheet, "Air", zones[part["kind"]])


def speakers(model, cut):
    metal = model.material("driver", "8a8a94", roughness=0.45, metallic=0.3)
    paper = model.material("cone", "33333a", roughness=0.8)
    for number, driver in enumerate(cut.data["drivers"], start=1):
        for name, outline in driver["parts"].items():
            # The basket has windows, through which the back of the cone reaches the chamber.
            spokes = [(0, 7), (53, 67), (113, 127), (173, 180)] if name == "basket" else [(0, 180)]
            for index, (start, end) in enumerate(spokes):
                model.mesh_object(f"{name}-{number}-{index + 1}", turned(cut, driver, outline, start, end), "Driver",
                                  paper if name == "cone" else metal)


def dashes(way):
    """The pieces of a line that are drawn, as lists of points, and the direction of its end."""
    lengths = [0]
    for before, after in pairwise(way):
        lengths.append(lengths[-1] + math.dist(before, after))

    def at(place):
        index = next((index for index in range(1, len(way)) if place <= lengths[index]), len(way) - 1)
        share = (place - lengths[index - 1]) / (lengths[index] - lengths[index - 1])

        return tuple(a + (b - a) * share for a, b in zip(way[index - 1], way[index], strict=True))

    found, start = [], 0
    while start < lengths[-1] - 40:
        end = min(start + DASH, lengths[-1] - 40)
        inside = [point for point, place in zip(way, lengths, strict=True) if start < place < end]
        found.append([at(start), *inside, at(end)])
        start += DASH + GAP

    return found, (at(lengths[-1] - 60), way[-1])


def arrows(model, cut):
    ink = model.material("sound", "ffffff", roughness=1.0)
    for number, way in enumerate(cut.data["ways"], start=1):
        # In the cut itself the whole line lies in front of the panels.
        pieces, (base, tip) = dashes([(x, y, away - TUBE) for x, y, away in way])
        curve = bpy.data.curves.new(f"sound-{number}", "CURVE")
        curve.dimensions, curve.bevel_depth, curve.bevel_resolution, curve.use_fill_caps = "3D", TUBE / 1000, 4, True
        for piece in pieces:
            spline = curve.splines.new("POLY")
            spline.points.add(len(piece) - 1)
            for point, target in zip(spline.points, piece, strict=True):
                point.co = (*cut.place(*target), 1)
        curve.materials.append(ink)
        line = bpy.data.objects.new(curve.name, curve)

        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=0.021, radius2=0, depth=0.06)
        start, end = cut.place(*base), cut.place(*tip)
        bm.transform(Matrix.Translation((start + end) / 2) @ (end - start).to_track_quat("Z", "Y").to_matrix().to_4x4())
        head = model.mesh_object(f"tip-{number}", bm, "Sound", ink)

        model.collections["Sound"].objects.link(line)
        for obj in (line, head):
            obj.visible_shadow = False

    return ink


class Pictures(common.Previews):
    """The studio of the other previews, a little closer, with arrows that stand out from either ground."""

    def __init__(self, model, out_dir, colours, ink, lens, quick):
        super().__init__(model, out_dir)
        self.colours, self.ink, self.lens, self.quick = colours, ink, lens, quick

    def _render(self, path, res, hidden, out_dir=None):
        colour = self.colours["-light" if path.endswith("-light.png") else ""]["ink"]
        self.ink.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = \
            materials.hex_to_linear_rgba(colour.lstrip("#"))
        self.camera.data.lens = self.lens
        if self.quick:
            self.model.scene.cycles.samples = 24
            res = (res[0] // 2, res[1] // 2)
        super()._render(path, res, hidden, out_dir)


def main(source, out_dir, quick):
    with open(source, encoding="utf-8") as file:
        data = json.load(file)
    name = os.path.splitext(os.path.basename(source))[0]
    cut = Cut(data)
    model = common.Model(name, ["Box", "Air", "Driver", "Sound"])
    box(model, cut)
    speakers(model, cut)
    ink = arrows(model, cut)
    model.metadata(*cut.size(), provenance="Simplified, not a building plan", source=os.path.basename(source))
    direction, lens = VIEWS[data["seen"]]
    direction = data["view"] or direction
    # The studio stands as far away as the box is large, so a tall slim one needs a wider view.
    _, height, _ = cut.size()
    lens = min(lens, 43.5 * math.hypot(*cut.size()) / height)
    Pictures(model, out_dir, data["colours"], ink, lens, quick).studio({name: (direction, ())})


if __name__ == "__main__":
    given = sys.argv[sys.argv.index("--") + 1:]
    main(*given[:2], quick="--quick" in given)
