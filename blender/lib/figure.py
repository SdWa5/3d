"""A person and a banana for scale. Drawn with the picture like an aim line, never part of a scene or a model.

`App\\Render\\ScaleFigure` says which of the two and where it stands, and keeps its size in the camera's view.
"""

import math

from mathutils import Vector

from lib import materials, tubes


def _limb(name, points, radii, material, sides=16):
    """A round body along `points` with one radius each, closed at both ends."""
    verts, faces = [], []
    for index, point in enumerate(points):
        along = Vector(points[min(index + 1, len(points) - 1)]) - Vector(points[max(index - 1, 0)])
        side = along.cross(Vector((0.0, 1.0, 0.0))).normalized()
        other = along.normalized().cross(side)
        for step in range(sides):
            angle = 2 * math.pi * step / sides
            verts.append(tuple(Vector(point) + (side * math.cos(angle) + other * math.sin(angle)) * radii[index]))
    for start in range(0, len(verts) - sides, sides):
        for step in range(sides):
            after = (step + 1) % sides
            faces.append((start + step, start + after, start + sides + after, start + sides + step))
    faces += [tuple(reversed(range(sides))), tuple(range(len(verts) - sides, len(verts)))]
    obj = tubes.mesh_object(name, verts, faces, material)
    for polygon in obj.data.polygons:
        polygon.use_smooth = True
    return obj


def _person(at):
    """1.75 m tall, standing with its feet at `at`."""
    x, y, z = at
    skin = materials.feature("figure", "#ccc9c4", 0.6)
    parts = []
    for side in (-1, 1):
        leg = [(x + side * 0.10, y, z + height) for height in (0.0, 0.48, 0.90)]
        parts.append(_limb("leg", leg, (0.050, 0.055, 0.080), skin))
        arm = [(x + side * 0.20, y, z + 1.42), (x + side * 0.24, y, z + 1.12), (x + side * 0.25, y - 0.04, z + 0.82)]
        parts.append(_limb("arm", arm, (0.050, 0.042, 0.035), skin))
    heights = (0.86, 1.05, 1.25, 1.42, 1.49, 1.55, 1.57, 1.64, 1.71, 1.75)
    radii = (0.155, 0.135, 0.165, 0.175, 0.070, 0.052, 0.075, 0.098, 0.078, 0.020)
    parts.append(_limb("trunk and head", [(x, y, z + height) for height in heights], radii, skin, 24))
    return parts


def _banana(at):
    """19 cm along its bend, lying on its side."""
    x, y, z = at
    points, radii = [], []
    for step in range(15):
        angle = 1.55 * (step / 14 - 0.5)
        points.append((x + 0.115 * math.sin(angle), y + 0.115 * (1 - math.cos(angle)), z + 0.018))
        radii.append(0.018 * max(0.30, math.sin(math.pi * (0.10 + 0.80 * step / 14)) ** 0.6))
    end = Vector(points[-1]) + (Vector(points[-1]) - Vector(points[-2])).normalized() * 0.022
    return [
        _limb("banana", points, radii, materials.feature("banana", "#eccb42", 0.45)),
        _limb("stem", [points[-1], end], (0.0055, 0.0045), materials.feature("banana-stem", "#59462a", 0.8), 8),
    ]


def build(figure):
    """The parts of the figure the plan names, not yet in any collection."""
    return {"person": _person, "banana": _banana}[figure["kind"]](figure["at"])
