"""The calculation has to agree with the textbook where that has a formula, and the page with the calculation.

    python -B -m unittest discover -s tools/enclosures
"""

import math
import unittest
from pathlib import Path

import numpy as np
from overview import in_order
from ranges import graphs
from response import (
    AIR,
    DRIVER,
    FREQUENCIES,
    SOUND,
    VOLTS,
    level_of,
    network,
    reach,
    solve,
    way,
)
from shapes import load, names, shapes

PAGE = Path(__file__).resolve().parents[2] / "docs/enclosures"


def box(name):
    data = load(name)

    return network(data, shapes(data))


def ports(found):
    """Every port as its chamber and the frequency that the two are tuned to."""
    for chamber, opening, pipes in found.ways:
        if chamber in found.chambers and opening in found.openings:
            length = sum(length for length, _ in pipes) + 0.85 * math.sqrt(found.openings[opening][0] / math.pi)
            yield chamber, SOUND / (2 * math.pi) * math.sqrt(pipes[0][1] / (found.chambers[chamber] * length))


def calmest(name):
    """Where the cone moves least between 25 and 60 Hz, which is around the tuning of a box."""
    first, last = np.searchsorted(FREQUENCIES, (25, 60))

    return FREQUENCIES[first + np.argmin(solve(box(name))["excursion"][first:last])]


class TextbookTest(unittest.TestCase):
    def test_a_sealed_box_follows_its_formula(self):
        found = box("sealed")
        spring = AIR * SOUND ** 2 * DRIVER.area ** 2 / found.chambers["Rear chamber"]
        omega = 2 * np.pi * FREQUENCIES[FREQUENCIES < 120]
        coil = DRIVER.coil(omega)
        held = (DRIVER.mass * (2 * np.pi * DRIVER.resonance) ** 2 + spring - omega ** 2 * DRIVER.mass
                + 1j * omega * (2 * np.pi * DRIVER.resonance * DRIVER.mass / DRIVER.losses + DRIVER.force ** 2 / coil))
        moved = np.abs(DRIVER.force * VOLTS / coil / held)
        level = 20 * np.log10(AIR * omega ** 2 * DRIVER.area * moved / (2 * np.pi) / 20e-6)
        self.assertLess(np.abs(solve(found)["level"][:len(omega)] - level).max(), 0.5)

    def test_the_port_holds_the_cone_at_its_tuning(self):
        (_, tuned), = ports(box("bass-reflex"))
        self.assertAlmostEqual(1, calmest("bass-reflex") / tuned, delta=0.05)

    def test_a_passive_radiator_holds_the_cone_at_its_tuning(self):
        found = box("passive-radiator")
        (_, _, area, mass, spring), = found.cones
        spring += AIR * SOUND ** 2 * area ** 2 / found.chambers["Rear chamber"]
        mass += 8 / 3 * AIR * math.sqrt(area / math.pi) ** 3
        tuned = math.sqrt(spring / mass) / (2 * math.pi)
        self.assertAlmostEqual(1, calmest("passive-radiator") / tuned, delta=0.05)

    def test_a_pipe_resonates_where_it_is_a_quarter_of_a_wave_long(self):
        frequencies = np.linspace(60, 110, 501)
        admittance = way(2 * np.pi * frequencies, [(0.1, 0.05)] * 10)[:, 0, 0]
        self.assertAlmostEqual(SOUND / 4, frequencies[np.abs(admittance).argmin()], delta=0.2)

    def test_no_box_gives_more_power_than_it_takes(self):
        for name in names():
            with self.subTest(name):
                found = solve(box(name))
                self.assertGreater(found["power_out"].min(), 0)
                self.assertTrue((found["power_out"] < found["power_in"] - found["power_heat"]).all())


class RangeTest(unittest.TestCase):
    def test_a_range_ends_ten_decibels_below_the_loudest_note(self):
        loudest = FREQUENCIES[96]
        found = reach(100 - 40 * np.abs(np.log2(FREQUENCIES / loudest)))
        self.assertAlmostEqual(loudest / 2 ** 0.25, found.low, places=6)
        self.assertAlmostEqual(loudest * 2 ** 0.25, found.high, places=6)
        self.assertAlmostEqual(95, found.level, delta=0.3)
        self.assertEqual("67 to 95 Hz", str(found))

    def test_a_deep_hole_ends_a_range(self):
        level = np.full(len(FREQUENCIES), 95.0)
        level[FREQUENCIES < 40] = 80
        level[(FREQUENCIES > 60) & (FREQUENCIES < 64)] = 84
        level[(FREQUENCIES > 90) & (FREQUENCIES < 93)] = 87
        found = reach(np.where(FREQUENCIES > 100, level + 1, level))
        self.assertTrue(63 < found.low < 66, found)
        self.assertIsNone(found.high)
        self.assertIn("to over 300 Hz", str(found))


class PageTest(unittest.TestCase):
    def test_the_graphs_are_those_of_the_calculation(self):
        for file, content in graphs(PAGE):
            self.assertEqual((PAGE / file).read_text(encoding="utf-8"), content, "tools/enclosures/draw.sh")

    def test_the_page_names_the_range_of_every_type(self):
        page = (PAGE / "README.md").read_text(encoding="utf-8")
        self.assertIn("](enclosure-ranges.svg)", page)
        self.assertEqual(names(), sorted(in_order(PAGE)))
        for name in names():
            self.assertIn(f"plays from {reach(level_of(name))}]({name}-range.svg)", page)


class BoxTest(unittest.TestCase):
    def test_volume_and_tuning_are_those_of_a_bass_box(self):
        for name in names():
            with self.subTest(name):
                found = box(name)
                for volume in found.chambers.values():
                    self.assertTrue(0.07 <= volume <= 0.25, found.chambers)
                for chamber, tuned in ports(found):
                    low, high = (28, 45) if chamber == found.rear else (40, 90)
                    self.assertTrue(low <= tuned <= high, (chamber, tuned))


if __name__ == "__main__":
    unittest.main()
