#!/usr/bin/env python3
"""Check that an exported .glb is internally consistent.

    python3 tools/check-glb.py build/glb/*.glb
    python3 tools/check-glb.py --against /tmp/glb-before build/glb/*.glb

Every model carries its declared dimensions in the glTF `extras`, so the file can be checked
against itself: the geometry's bounding box must equal `dimensions_m`, and the cabinet must sit on
the floor. A wind-up stand (`shape: mast`) is the one exception in plan view, where its legs may
reach the `base_spread_m` it declares. That is the promise the whole library rests on — models
from different specs only stack and snap together if it holds — and a builder bug would
otherwise be invisible until somebody noticed a stack looking wrong.

With `--against` it also names the parts that differ from the models of the same name in another folder, such as a
copy of `build/glb/` from before a change. An unchanged part is exported bit for bit as before.

Plain Python, no bpy: runnable without Blender, on the host or in the container.
"""

import argparse
import glob
import json
import struct
import sys
from pathlib import Path

TOLERANCE_M = 1e-4

_GLB_MAGIC = 0x46546C67
_CHUNK_JSON = 0x4E4F534A


def load_gltf_json(path):
    with open(path, "rb") as handle:
        magic, version, _length = struct.unpack("<III", handle.read(12))
        if magic != _GLB_MAGIC:
            raise ValueError("not a GLB file")
        if version != 2:
            raise ValueError("unexpected glTF version %d" % version)
        chunk_length, chunk_type = struct.unpack("<II", handle.read(8))
        if chunk_type != _CHUNK_JSON:
            raise ValueError("first chunk is not JSON")
        return json.loads(handle.read(chunk_length))


def bounding_box(gltf):
    """Union of every POSITION accessor, offset by its node's translation.

    Good enough because the builder never rotates or scales nodes — the glTF exporter bakes the
    Z-up to Y-up conversion into the coordinates themselves.
    """
    low = [float("inf")] * 3
    high = [float("-inf")] * 3
    for node in gltf.get("nodes", []):
        if "mesh" not in node:
            continue
        offset = node.get("translation", [0.0, 0.0, 0.0])
        for primitive in gltf["meshes"][node["mesh"]]["primitives"]:
            accessor = gltf["accessors"][primitive["attributes"]["POSITION"]]
            for axis in range(3):
                low[axis] = min(low[axis], accessor["min"][axis] + offset[axis])
                high[axis] = max(high[axis], accessor["max"][axis] + offset[axis])

    if low[0] == float("inf"):
        raise ValueError("no mesh geometry found")

    return low, high


def metadata_of(gltf):
    for node in gltf.get("nodes", []):
        extras = node.get("extras") or {}
        if "sdwa5_metadata" in extras:
            return json.loads(extras["sdwa5_metadata"])

    raise ValueError("no sdwa5_metadata in any node's extras")


def check(path):
    """Returns a list of problems; empty means the file is fine."""
    gltf = load_gltf_json(path)
    metadata = metadata_of(gltf)
    low, high = bounding_box(gltf)

    dims = metadata["dimensions_m"]
    # glTF is Y-up: x = width, y = height, z = depth.
    expected = [dims["width"], dims["height"], dims["depth"]]
    actual = [high[axis] - low[axis] for axis in range(3)]

    # An override mesh is real CAD and is allowed to differ from the declared size by the tolerance
    # the spec set; a generated model has no such excuse and is held to the tight default.
    override = metadata.get("mesh_override") or {}
    tolerance = float(override.get("tolerance_m", TOLERANCE_M)) if override else TOLERANCE_M

    # Undershooting is allowed by up to the chamfer, and only undershooting. Easing a corner can only
    # ever remove material, and on a *tapered* cabinet the widest point IS a corner — so a 500 mm-front
    # trapezoid with 10 mm eased edges genuinely measures a couple of millimetres under 500 across, because
    # the widest part has been eased off. A box is unaffected: its side faces stay put and only the corners
    # between them go. Overshooting has no such excuse in either case — nothing may lie outside the
    # declared box, which is the promise the asset library rests on.
    chamfer = float(metadata.get("chamfer_m") or 0.0)
    undershoot = max(tolerance, chamfer)

    # A wind-up stand's legs reach past its mast column, to the base spread and no further. The spread is the
    # declared box in plan view, so width and depth may reach it. Height and the floor stay held to the column.
    spread = metadata.get("base_spread_m")

    # Castors stand off one face, outside the declared box, by the height they declare and no more. The face's
    # axis may overshoot by that much.
    castors = metadata.get("castors") or {}
    allowance = [0.0, 0.0, 0.0]
    if castors:
        allowance[2 if castors["face"] == "back" else 0] = float(castors["protrusion_m"])

    problems = []
    for axis, label in enumerate(("width", "height", "depth")):
        if spread is not None and label != "height":
            if actual[axis] > float(spread) + tolerance:
                problems.append(
                    "%s is %.4f m and reaches past the %.4f m base spread" % (label, actual[axis], float(spread))
                )
            elif actual[axis] < expected[axis] - undershoot:
                problems.append(
                    "%s is %.4f m, narrower than the %.4f m mast column" % (label, actual[axis], expected[axis])
                )
            continue
        over = actual[axis] - expected[axis] - allowance[axis]
        if over > tolerance:
            problems.append(
                "%s is %.4f m but the spec says %.4f m — %.4f m of it lies outside the declared box"
                % (label, actual[axis], expected[axis], over)
            )
        elif -over > undershoot:
            problems.append(
                "%s is %.4f m but the spec says %.4f m, which is %.4f m short of what a %.3f m chamfer explains"
                % (label, actual[axis], expected[axis], -over - undershoot, chamfer)
            )

    # Only the default origin promises this; a cabinet with origin `rigging-point` hangs from its
    # hardware and a `geometric-center` one straddles zero on purpose.
    if metadata.get("origin") == "bottom-center" and abs(low[1]) > max(tolerance, TOLERANCE_M):
        problems.append("origin is bottom-center but the lowest point is at %.4f m" % low[1])

    # `provenance` is per field: the geometry is what this check is about.
    provenance = metadata.get("provenance") or {}
    if isinstance(provenance, dict):
        provenance = provenance.get("dimensions", "?")

    note = ""
    if override:
        deltas = [actual[i] - expected[i] for i in range(3)]
        worst = max(deltas, key=abs)
        note = "  [override %s, tolerance %.3f m, worst axis %+.4f m]" % (
            override.get("file", "?"), tolerance, worst)

    print("%s — %s, dims %s, %.4f × %.4f × %.4f m%s" % (
        path, metadata["id"], provenance, actual[0], actual[1], actual[2], note))
    for problem in problems:
        print("    FAIL: %s" % problem)

    return problems


def parts_of(path):
    """Everything that is drawn of each mesh node, by the node's name: its place, corners, triangles and material."""
    gltf = load_gltf_json(path)
    data = Path(path).read_bytes()
    # Twelve bytes of file header, then each chunk behind eight bytes of its own.
    binary = data[20 + struct.unpack_from("<I", data, 12)[0] + 8:]

    parts = {}
    for node in gltf["nodes"]:
        if "mesh" not in node:
            continue
        drawn = [node.get("translation")]
        for primitive in gltf["meshes"][node["mesh"]]["primitives"]:
            for index in [*primitive["attributes"].values(), primitive["indices"]]:
                view = gltf["bufferViews"][gltf["accessors"][index]["bufferView"]]
                start = view.get("byteOffset", 0)
                drawn.append(binary[start:start + view["byteLength"]])
            drawn.append(gltf["materials"][primitive["material"]])
        parts[node["name"]] = drawn

    return parts


def differences(path, folder):
    """The parts that set a model apart from the one of the same name in `folder`."""
    older = folder / Path(path).name
    if not older.is_file():
        return ["new"]

    before, after = parts_of(older), parts_of(path)
    found = []
    for name in sorted(before.keys() | after.keys()):
        # Every part but the cabinet itself is named `<device>-<part>`.
        part = name.removeprefix(older.stem + "-")
        if name not in before:
            found.append(part + " new")
        elif name not in after:
            found.append(part + " gone")
        elif before[name] != after[name]:
            found.append(part + " changed")

    return found


def main(argv):
    parser = argparse.ArgumentParser(description="Check exported models against their own metadata.")
    parser.add_argument("glb", nargs="+", help="a model, or a quoted pattern")
    parser.add_argument("--against", type=Path, metavar="FOLDER", help="name what differs from the models in FOLDER")
    args = parser.parse_args(argv)
    if args.against and not args.against.is_dir():
        parser.error("no such folder: %s" % args.against)

    paths = []
    for pattern in args.glb:
        paths.extend(sorted(glob.glob(pattern)) or [pattern])

    failed = 0
    different = []
    for path in paths:
        try:
            if check(path):
                failed += 1
            found = differences(path, args.against) if args.against else []
            if found:
                different.append("%s: %s" % (Path(path).name, ", ".join(found)))
        except (OSError, ValueError) as error:
            print("%s — FAIL: %s" % (path, error))
            failed += 1

    print("\n%d file(s) checked, %d failed" % (len(paths), failed))
    if args.against:
        print("%d file(s) differ from %s" % (len(different), args.against))
        for line in different:
            print("    " + line)

    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
