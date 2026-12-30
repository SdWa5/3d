"""The circuit diagram has to show the parts of the table on the page, and the drivers the way the page connects them.

    python -B -m unittest discover -s tools/enclosures
"""

import re
import unittest
from pathlib import Path

from circuit import BOTTOM, MINUS, TOP, circuit
from crossover import read
from shapes import COLOURS

FOLDER = Path(__file__).resolve().parents[2] / "published/self-built-top-2x12"
REVERSED = "HF drivers are connected with reversed polarity"
PLUS = r'<g fill="currentColor" stroke="none"><text x="[\d.]+" y="([\d.]+)"'


class CircuitTest(unittest.TestCase):
    def setUp(self):
        self.page = (FOLDER / "README.md").read_text(encoding="utf-8")
        self.drawn = circuit(self.page, "")

    def pluses(self, drawn):
        """The heights at which the plus terminals of the drivers stand."""
        return [float(y) for y in re.findall(PLUS, drawn)]

    def test_every_part_of_the_table_stands_in_the_diagram_in_its_order(self):
        rows, _, _ = read(self.page)
        parts = [f"{value} {unit}" for way in ("MF", "HF") for row in rows[way] for value, unit, _ in row]
        self.assertEqual(re.findall(r">([\d.]+ (?:mH|µF|Ω))<", self.drawn), parts)

    def test_the_hf_drivers_hang_on_the_minus_wire_with_their_plus(self):
        self.assertIn(REVERSED, self.page)
        first, *others = self.pluses(self.drawn)
        self.assertLess(first, (TOP + MINUS) / 2)
        self.assertEqual(len(others), 2)
        for height in others:
            self.assertLess(height, (MINUS + BOTTOM) / 2)

    def test_drivers_without_reversed_polarity_get_their_plus_on_the_wire_of_their_branch(self):
        _, *others = self.pluses(circuit(self.page.replace(REVERSED, "drivers"), ""))
        for height in others:
            self.assertGreater(height, (MINUS + BOTTOM) / 2)

    def test_the_page_shows_the_diagram_of_its_parts(self):
        self.assertIn("](circuit.svg)", self.page)
        for suffix in COLOURS:
            with self.subTest(suffix=suffix):
                drawn = (FOLDER / f"circuit{suffix}.svg").read_text(encoding="utf-8")
                self.assertEqual(circuit(self.page, suffix), drawn)


if __name__ == "__main__":
    unittest.main()
