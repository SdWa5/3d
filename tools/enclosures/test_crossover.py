"""The parts on the page have to give the crossover that its text names, and the graph has to show these parts.

    python -B -m unittest discover -s tools/enclosures
"""

import math
import unittest
from pathlib import Path

from crossover import FREQUENCIES, graph, level, read
from shapes import COLOURS

FOLDER = Path(__file__).resolve().parents[2] / "published/self-built-top-2x12"


class CrossoverTest(unittest.TestCase):
    def setUp(self):
        self.page = (FOLDER / "README.md").read_text(encoding="utf-8")
        self.rows, self.loads, self.middle = read(self.page)

    def test_both_branches_follow_a_third_order_butterworth(self):
        for way, order in (("MF", 6), ("HF", -6)):
            for hz in FREQUENCIES:
                textbook = -10 * math.log10(1 + (hz / self.middle) ** order)
                with self.subTest(way=way, hz=round(hz)):
                    self.assertAlmostEqual(level(self.rows[way][0], self.loads[way], hz), textbook, delta=0.6)

    def test_the_l_pad_takes_as_much_as_its_row_says_at_every_frequency(self):
        self.assertIn("L-pad of −5 dB", self.page)
        high_pass, pad = self.rows["HF"]
        for hz in FREQUENCIES:
            taken = level(high_pass + pad, self.loads["HF"], hz) - level(high_pass, self.loads["HF"], hz)
            with self.subTest(hz=round(hz)):
                self.assertAlmostEqual(taken, -5, delta=0.05)

    def test_the_page_shows_the_graph_of_its_parts(self):
        self.assertIn("](crossover.svg)", self.page)
        for suffix in COLOURS:
            with self.subTest(suffix=suffix):
                drawn = (FOLDER / f"crossover{suffix}.svg").read_text(encoding="utf-8")
                self.assertEqual(graph(self.page, suffix), drawn)


if __name__ == "__main__":
    unittest.main()
