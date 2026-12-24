"""Check the print exporter with the standard library, including the bytes a slicer will see."""

import contextlib
import io
import json
import struct
import tempfile
import unittest
from pathlib import Path

from blender.export_print import arguments, held_in, inspect_stl, source, specks


class PrintExportTest(unittest.TestCase):
    def setUp(self):
        scratch = tempfile.TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        self.root = Path(scratch.name)
        self.stl = self.root / "example.stl"

    def test_scale_and_model(self):
        options = ["--id", "tecnare-m2122", "--scale", "1:12"]
        self.assertEqual(arguments(options), ("tecnare-m2122", 12, False, False))
        self.assertEqual(arguments([*options, "--published", "--solid"]), ("tecnare-m2122", 12, True, True))
        for value in ("1:0", "10", "0:12", "1:1.5", "1:0005"):
            with self.subTest(value), contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
                arguments([*options[:-1], value])
        with contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
            arguments(["--id", "../outside", "--scale", "1:10"])

    def test_published_is_explicit(self):
        path = self.root / "published" / "test" / "test.glb"
        path.parent.mkdir(parents=True)
        path.touch()
        self.assertEqual(source(self.root, "test", True), path)
        with self.assertRaisesRegex(ValueError, "models:build"):
            source(self.root, "test", False)

    def test_refuses_a_preview_without_its_cad(self):
        plan = self.root / "build" / "plans" / "skram.json"
        glb = self.root / "build" / "glb" / "skram.glb"
        plan.parent.mkdir(parents=True)
        glb.parent.mkdir()
        data = {"id": "skram", "metadata": {"mesh_override": {"file": "skram.stl"}}, "mesh_override": None}
        plan.write_text(json.dumps(data), encoding="utf-8")
        glb.touch()
        with self.assertRaisesRegex(ValueError, "Missing CAD"):
            source(self.root, "skram", False)
        data["mesh_override"] = {"path": "meshes/skram.stl"}
        plan.write_text(json.dumps(data), encoding="utf-8")
        glb.touch()
        self.assertEqual(source(self.root, "skram", False), glb)

    def test_drops_specks_and_refuses_a_loose_part(self):
        cabinet = 90000.0
        self.assertEqual(specks([cabinet], 0.2), [])
        self.assertEqual(specks([0.003, cabinet, -0.002], 0.2), [0, 2])
        with self.assertRaisesRegex(ValueError, "separate shells"):
            specks([cabinet, 0.003, 0.5**3], 0.2)

    def test_holds_a_wall_inside_the_model(self):
        box = [[-2, -1, 0], [2, 1, 8]]
        self.assertEqual(held_in(box, (0.5, -1.6, 8.6)), [0.5, -1, 8])
        self.assertEqual(held_in(box, (2, 1, 0)), [2, 1, 0])

    def tetrahedron(self, *, faces=4, floor=0):
        points = [(0, 0, floor), (2, 0, floor), (0, 3, floor), (0, 0, floor + 4)]
        with self.stl.open("wb") as stream:
            stream.write(bytes(80) + struct.pack("<I", faces))
            for a, b, c in [(0, 2, 1), (0, 1, 3), (0, 3, 2), (1, 2, 3)][:faces]:
                stream.write(struct.pack("<12fH", 0, 0, 0, *points[a], *points[b], *points[c], 0))

    def test_bounds_and_open_edges(self):
        self.tetrahedron()
        self.assertEqual(inspect_stl(self.stl), ((2, 3, 4), 4, 0))
        self.tetrahedron(faces=3)
        self.assertEqual(inspect_stl(self.stl), ((2, 3, 4), 3, 3))

    def test_rejects_bad_exports(self):
        self.tetrahedron(floor=-1)
        with self.assertRaisesRegex(ValueError, "off the bed"):
            inspect_stl(self.stl)
        self.tetrahedron(floor=float("nan"))
        with self.assertRaisesRegex(ValueError, "Non-finite"):
            inspect_stl(self.stl)
        self.stl.write_bytes(self.stl.read_bytes()[:-1])
        with self.assertRaisesRegex(ValueError, "incomplete"):
            inspect_stl(self.stl)
