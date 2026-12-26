"""The published cut plan holds every blank once, and a panel saw can cut it."""

import unittest
import xml.etree.ElementTree as ElementTree
from pathlib import Path

import cut_plan
import parts

PUBLISHED = Path(__file__).resolve().parents[2] / "published/flexy-folded-horn-hybrid"


def drawn(file):
    """(number, x, y, width, height) of every blank, read back from a drawing."""
    return [
        (int(rect.get("class").removeprefix("part-")), *(int(rect.get(key)) for key in ("x", "y", "width", "height")))
        for rect in ElementTree.parse(file).iter("{http://www.w3.org/2000/svg}rect")
        if rect.get("class")
    ]


def cuttable(pieces):
    """Whether cuts from edge to edge, each as wide as the blade, take the pieces apart."""
    if len(pieces) < 2:
        return True
    for start, size in ((1, 3), (2, 4)):
        for edge in {piece[start] + piece[size] for piece in pieces}:
            before = [piece for piece in pieces if piece[start] + piece[size] <= edge]
            after = [piece for piece in pieces if piece[start] >= edge + cut_plan.KERF]
            if after and len(before) + len(after) == len(pieces):
                return cuttable(before) and cuttable(after)
    return False


class CutPlanTest(unittest.TestCase):
    def setUp(self):
        self.blanks = {part["sheet"]: part for part in parts.blanks(parts.load())}
        self.sheets = {file: drawn(file) for file in sorted(PUBLISHED.glob("cut-plan-*.svg"))}

    def test_every_blank_is_there_in_its_size(self):
        wanted = [(number, *sorted(part["blank"])) for number, part in self.blanks.items() for _ in range(part["qty"])]
        found = [(number, *sorted((w, h))) for sheet in self.sheets.values() for number, _, _, w, h in sheet]
        self.assertEqual(sorted(found), sorted(wanted))

    def test_every_blank_lies_inside_the_trim(self):
        for file, sheet in self.sheets.items():
            for number, x, y, width, height in sheet:
                self.assertGreaterEqual(min(x, y), cut_plan.TRIM, f"{file.name}: {number}")
                self.assertLessEqual(x + width, cut_plan.STOCK[0] - cut_plan.TRIM, f"{file.name}: {number}")
                self.assertLessEqual(y + height, cut_plan.STOCK[1] - cut_plan.TRIM, f"{file.name}: {number}")

    def test_every_cut_runs_from_edge_to_edge(self):
        self.assertFalse(cuttable([(1, 0, 0, 10, 10), (2, 13, 0, 10, 10)]), "a gap narrower than the blade")
        for file, sheet in self.sheets.items():
            self.assertTrue(cuttable(sheet), file.name)

    def test_the_drawings_are_the_scripts_own(self):
        for file, sheet in self.sheets.items():
            again = cut_plan.svg([(self.blanks[number], *place) for number, *place in sheet])
            self.assertEqual(file.read_text(encoding="utf-8"), again, file.name)

    def test_the_page_shows_every_sheet_and_names_a_size_that_does_not_fit(self):
        page = " ".join((PUBLISHED / "README.md").read_text(encoding="utf-8").split())
        self.assertEqual([f"({file.name})" in page for file in self.sheets], [True, True])
        for file in self.sheets:
            for label in ElementTree.parse(file).iter("{http://www.w3.org/2000/svg}text"):
                if label.text.isdigit():
                    length, width = self.blanks[int(label.text)]["blank"]
                    self.assertIn(f"number {label.text}, the only one without its size, is {length} × {width} mm", page)


if __name__ == "__main__":
    unittest.main()
