"""Exercise tools/check-glb.py with small models written here."""

import contextlib
import importlib.util
import io
import json
import struct
import tempfile
import unittest
from pathlib import Path

LOADER = importlib.util.spec_from_file_location(
    "check_glb", Path(__file__).resolve().parents[2] / "tools/check-glb.py",
)
check_glb = importlib.util.module_from_spec(LOADER)
LOADER.loader.exec_module(check_glb)


class CheckGlbTest(unittest.TestCase):
    def setUp(self):
        scratch = tempfile.TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        self.before = Path(scratch.name) / "before"
        self.after = Path(scratch.name) / "after"
        self.before.mkdir()
        self.after.mkdir()

    def write(self, path, parts, declared_width=2.0):
        """A model 2 m wide and 3 m deep with one triangle a part, given as its height and its colour."""
        gltf = {"nodes": [], "meshes": [], "materials": [], "accessors": [], "bufferViews": []}
        binary = b""
        for name, (height, color) in parts.items():
            corners = [(0.0, 0.0, 0.0), (2.0, 0.0, 0.0), (0.0, height, 3.0)]
            accessors = []
            for content, bounds in (
                (struct.pack("<9f", *sum(corners, ())), {"min": [0.0] * 3, "max": [2.0, height, 3.0]}),
                (struct.pack("<3H2x", 0, 1, 2), {}),
            ):
                accessors.append(len(gltf["accessors"]))
                gltf["accessors"].append({"bufferView": len(gltf["bufferViews"]), **bounds})
                gltf["bufferViews"].append({"byteOffset": len(binary), "byteLength": len(content)})
                binary += content
            index = len(gltf["meshes"])
            gltf["nodes"].append({"name": name, "mesh": index})
            gltf["materials"].append({"name": color})
            gltf["meshes"].append({"primitives": [
                {"attributes": {"POSITION": accessors[0]}, "indices": accessors[1], "material": index},
            ]})
        gltf["nodes"][0]["extras"] = {"sdwa5_metadata": json.dumps({
            "id": path.stem,
            "origin": "bottom-center",
            "dimensions_m": {"width": declared_width, "height": 4.0, "depth": 3.0},
        })}
        document = json.dumps(gltf).encode()
        document += b" " * (-len(document) % 4)
        path.write_bytes(
            struct.pack("<III", 0x46546C67, 2, 28 + len(document) + len(binary))
            + struct.pack("<II", len(document), 0x4E4F534A) + document
            + struct.pack("<II", len(binary), 0x004E4942) + binary
        )

    def run_tool(self, *arguments):
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            code = check_glb.main([str(argument) for argument in arguments])

        return code, output.getvalue()

    def test_measures_a_model_against_its_own_metadata(self):
        self.write(self.after / "top.glb", {"cabinet": (4.0, "black")})
        code, output = self.run_tool(self.after / "*.glb")
        self.assertEqual(code, 0)
        self.assertIn("1 file(s) checked, 0 failed", output)

        self.write(self.after / "top.glb", {"cabinet": (4.0, "black")}, declared_width=1.5)
        code, output = self.run_tool(self.after / "*.glb")
        self.assertEqual(code, 1)
        self.assertIn("FAIL: width is 2.0000 m but the spec says 1.5000 m", output)

    def test_names_the_parts_that_differ_from_an_older_build(self):
        self.write(self.before / "sub.glb", {"cabinet": (4.0, "black")})
        self.write(self.after / "sub.glb", {"cabinet": (4.0, "black")})
        self.write(self.after / "stand.glb", {"mast": (4.0, "grey")})
        self.write(self.before / "top.glb", {
            "top": (4.0, "black"), "top-horn": (1.0, "black"), "top-port": (1.0, "black"), "top-grille": (1.0, "black"),
        })
        self.write(self.after / "top.glb", {
            "top": (4.0, "black"), "top-horn": (2.0, "black"), "top-port": (1.0, "green"), "top-screws": (1.0, "grey"),
        })

        code, output = self.run_tool("--against", self.before, self.after / "*.glb")

        self.assertEqual(code, 0, "a difference is no failure")
        self.assertIn("3 file(s) checked, 0 failed\n2 file(s) differ from %s\n" % self.before, output)
        self.assertIn("    stand.glb: new\n", output)
        self.assertIn("    top.glb: grille gone, horn changed, port changed, screws new\n", output)

    def test_refuses_a_folder_that_does_not_exist(self):
        with contextlib.redirect_stderr(io.StringIO()) as errors, self.assertRaises(SystemExit):
            self.run_tool("--against", self.before / "missing", self.after / "*.glb")
        self.assertIn("no such folder", errors.getvalue())


if __name__ == "__main__":
    unittest.main()
