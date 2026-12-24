"""Export one SdWa5 cabinet GLB as a binary STL in millimetres. See docs/print.md."""

import argparse
import json
import math
import re
import struct
import sys
import tempfile
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FACET = struct.Struct("<12fH")

# The walls of two parts can leave a few loose voxels between them. Anything smaller than a cube of two voxels a
# side, which is 0.4 mm on most scales, is such a speck and no part.
SPECK_VOXELS = 8


def arguments(argv):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--id", required=True, help="Speaker spec id")
    parser.add_argument("--scale", required=True, help="1:N, for example 1:10 or 1:12")
    parser.add_argument("--published", action="store_true", help="Read the committed GLB in published/")
    parser.add_argument("--solid", action="store_true", help="Reconstruct a single closed miniature for slicing")
    args = parser.parse_args(argv)
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", args.id):
        parser.error("Expected a speaker id, for example tecnare-m2122")
    if not re.fullmatch(r"1:[1-9][0-9]{0,3}", args.scale):
        parser.error("Scale must be 1:N with N between 1 and 9999")
    return args.id, int(args.scale[2:]), args.published, args.solid


def source(root, device, published):
    if published:
        path = root / "published" / device / f"{device}.glb"
    else:
        path = root / "build" / "glb" / f"{device}.glb"
        plan = root / "build" / "plans" / f"{device}.json"
        if not plan.is_file() or not path.is_file() or plan.stat().st_mtime_ns > path.stat().st_mtime_ns:
            raise ValueError(f"Run bin/console models:build --id={device} -f first")
        data = json.loads(plan.read_text(encoding="utf-8"))
        if data["id"] != device:
            raise ValueError("The build plan belongs to another device")
        # A preview can use a generated block when its local CAD is missing. A print of that block is misleading.
        if data["metadata"].get("mesh_override") and not data.get("mesh_override"):
            raise ValueError(f"Missing CAD for {device}. Restore the mesh and rebuild with -f")
    if not path.is_file():
        raise ValueError(f"No published GLB for {device}")
    return path


def inspect_stl(path):
    """Measure the written triangles, counting edges shared by fewer or more than two faces."""
    data = path.read_bytes()
    if len(data) < 84:
        raise ValueError("Missing binary STL header")
    count = struct.unpack_from("<I", data, 80)[0]
    if not count or len(data) != 84 + count * FACET.size:
        raise ValueError("Empty or incomplete binary STL")
    edges = Counter()
    low, high = [math.inf] * 3, [-math.inf] * 3
    for row in FACET.iter_unpack(memoryview(data)[84:]):
        if not all(map(math.isfinite, row[:12])):
            raise ValueError("Non-finite STL coordinate or normal")
        a, b, c = row[3:6], row[6:9], row[9:12]
        for u, v in ((a, b), (b, c), (c, a)):
            edges[(u, v) if u < v else (v, u)] += 1
            for axis, value in enumerate(u):
                low[axis] = min(low[axis], value)
                high[axis] = max(high[axis], value)
    if abs(low[2]) > 0.001:
        raise ValueError("The STL is off the bed")
    size = tuple(high[i] - low[i] for i in range(3))
    return size, count, sum(n != 2 for n in edges.values())


def specks(volumes, voxel):
    """The shells that are specks, as indexes into `volumes`, the cubic millimetres of every shell.

    A disconnected wheel or driver is larger and needs a design decision, not automatic deletion.
    """
    body = max(range(len(volumes)), key=lambda index: abs(volumes[index]))
    loose = [index for index in range(len(volumes)) if index != body]
    if any(abs(volumes[index]) >= SPECK_VOXELS * voxel**3 for index in loose):
        raise ValueError("Reconstruction left separate shells. Check the direct STL in a slicer")

    return loose


def volume(shell):
    """The volume inside a closed shell of triangles, given as its vertices."""
    origin = shell[0].co
    total = 0.0
    for face in {face for vertex in shell for face in vertex.link_faces}:
        a, b, c = (vertex.co - origin for vertex in face.verts)
        total += a.dot(b.cross(c)) / 6

    return total


def held_in(box, point):
    """The point of `box`, given as its lowest and its highest corner, that lies nearest to `point`."""
    return [min(max(value, low), high) for value, low, high in zip(point, *box, strict=True)]


def reconstruct(device, factor, voxel, box):
    """Work in print millimetres, `box` too. Keep the GLB and the direct export untouched."""
    import bmesh
    import bpy
    from mathutils import Matrix

    scene = bpy.context.scene
    parts = [(o, o.matrix_world.copy()) for o in scene.objects if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for obj, transform in parts:
        obj.parent = None
        obj.data = obj.data.copy()
        obj.data.transform(Matrix.Scale(factor, 4) @ transform)
        obj.matrix_world = Matrix.Identity(4)
        obj.select_set(True)
        mesh = bmesh.new()
        mesh.from_mesh(obj.data)
        bmesh.ops.remove_doubles(mesh, verts=list(mesh.verts), dist=0.0001)
        bmesh.ops.recalc_face_normals(mesh, faces=list(mesh.faces))
        open_surface = any(edge.is_boundary for edge in mesh.edges)
        mesh.to_mesh(obj.data)
        mesh.free()
        # A horn or cone drawn as one surface disappears in a volume reconstruction. Leave the cabinet alone.
        if open_surface and obj.get("sdwa5_id") != device:
            skin = obj.modifiers.new("print-wall", "SOLIDIFY")
            skin.thickness = 1.2
            skin.offset = 0
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.modifier_apply(modifier=skin.name)
            # Near the outside of the cabinet the wall would stand out of it and change the size of the print.
            for vertex in obj.data.vertices:
                vertex.co = held_in(box, vertex.co)

    body = parts[0][0]
    bpy.context.view_layer.objects.active = body
    if len(parts) > 1:
        bpy.ops.object.join()
    body.data.remesh_voxel_size = voxel
    body.data.remesh_voxel_adaptivity = 0
    if "FINISHED" not in bpy.ops.object.voxel_remesh():
        raise ValueError("Voxel reconstruction failed")
    compact = body.modifiers.new("compact", "DECIMATE")
    compact.ratio = 0.1
    compact.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=compact.name)
    bpy.context.view_layer.update()

    mesh = bmesh.new()
    try:
        mesh.from_mesh(body.data)
        if not mesh.faces or mesh.calc_volume(signed=True) <= 0 or any(not v.is_manifold for v in mesh.verts):
            raise ValueError("Reconstruction did not yield a closed volume")
        unseen = set(mesh.verts)
        shells = []
        while unseen:
            stack = [unseen.pop()]
            shell = []
            while stack:
                vertex = stack.pop()
                shell.append(vertex)
                for edge in vertex.link_edges:
                    other = edge.other_vert(vertex)
                    if other in unseen:
                        unseen.remove(other)
                        stack.append(other)
            shells.append(shell)
        loose = [vertex for index in specks([volume(shell) for shell in shells], voxel) for vertex in shells[index]]
        if loose:
            bmesh.ops.delete(mesh, geom=loose, context="VERTS")
            mesh.to_mesh(body.data)
    finally:
        mesh.free()
    return body


def export(device, denominator, published=False, solid=False, root=ROOT):
    import bpy

    path = source(root, device, published)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if "FINISHED" not in bpy.ops.import_scene.gltf(filepath=str(path), merge_vertices=solid):
        raise ValueError(f"Cannot import {path}")
    scene = bpy.context.scene
    ids = [(o["sdwa5_id"], o.get("sdwa5_category")) for o in scene.objects if "sdwa5_id" in o]
    if ids != [(device, "speaker")]:
        raise ValueError(f"Expected a single SdWa5 speaker with id {device}")

    # The GLB has already excluded rigging markers, coverage cones and the packed collection.
    # Move only roots. Children inherit the translation exactly once.
    bpy.context.view_layer.update()
    points = [obj.matrix_world @ v.co for obj in scene.objects if obj.type == "MESH" for v in obj.data.vertices]
    if not points:
        raise ValueError("No mesh vertices")
    factor = 1000 / denominator
    box = [[edge(axis) * factor for axis in zip(*points, strict=True)] for edge in (min, max)]
    expected = [high - low for low, high in zip(*box, strict=True)]
    tolerance = 0.001
    if solid:
        voxel = max(0.2, max(expected) / 512)
        body = reconstruct(device, factor, voxel, box)
        body.location.z -= min((body.matrix_world @ v.co).z for v in body.data.vertices)
        factor, tolerance = 1.0, 2 * voxel
    else:
        floor = min(v.z for v in points)
        for obj in scene.objects:
            if obj.parent is None:
                obj.location.z -= floor
    bpy.context.view_layer.update()
    suffix = "-solid" if solid else ""
    target = root / "build" / "print" / f"{device}-1to{denominator}{suffix}.stl"
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=target.parent) as temp:
        draft = Path(temp) / target.name
        bpy.ops.wm.stl_export(filepath=str(draft), global_scale=factor, use_scene_unit=False, ascii_format=False)
        size, count, bad_edges = inspect_stl(draft)
        if solid and bad_edges:
            raise ValueError(f"Reconstructed STL has {bad_edges} edges with other than two faces")
        if min(size) <= 0 or any(abs(a - b) > tolerance for a, b in zip(size, expected, strict=True)):
            raise ValueError(f"Wrong export size in mm. Expected {expected}, got {size}")
        draft.replace(target)
    print(f"{target.name} from {path.relative_to(root)}: {size[0]:.3f} x {size[2]:.3f} x {size[1]:.3f} mm (W x H x D)")
    print(f"{count} triangles, {bad_edges} edges with other than two faces. Check walls and details in a slicer.")
    if bad_edges:
        print("WARNING: repair the mesh before printing.")
    return target


if __name__ == "__main__":
    export(*arguments(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []))
