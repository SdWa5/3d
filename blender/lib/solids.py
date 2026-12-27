"""A device put together from the boxes and tubes its spec lists, for `shape: parts`.

What shares a colour becomes one object, as for the other open frames: nothing downstream wants a knob separately, and
only a colour of its own, or a field that shines, needs a material of its own. `App\\Spec\\ShapeValidator` has checked
that together the parts fill `dimensions_m`, so nothing is measured here.
"""

from . import materials, tubes

# Painted sheet and moulded plastic, smoother than the textured coat of a cabinet.
ROUGHNESS = 0.6


def build(plan, material_set):
    """The first part and all of its colour as the body, and one more object for every other colour or glow."""
    groups = {}
    for part in plan["geometry"]["parts"]:
        look = (part["color"], part["glow"])
        if look not in groups:
            name = "%s-%s" % (plan["id"], part["id"]) if groups else plan["id"]
            groups[look] = (name, [], [])
        _, verts, faces = groups[look]
        if part["size_m"]:
            tubes.add_box(verts, faces, part["at_m"], part["size_m"])
        else:
            tubes.add_tube(verts, faces, part["at_m"], part["to_m"], part["diameter_m"])

    objects = []
    for (color, glow), (name, verts, faces) in groups.items():
        material = materials.feature("part", color, ROUGHNESS, glow=glow) if color else material_set[materials.CABINET]
        objects.append(tubes.mesh_object(name, verts, faces, material))

    return objects[0], objects[1:]
