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
    LOUD,
    OPENED,
    SOUND,
    VOLTS,
    levels_of,
    loudest,
    network,
    ranges,
    reach,
    solve,
    way,
)
from shapes import load, names, shapes

PAGE = Path(__file__).resolve().parents[2] / "docs/enclosures"


def box(name, opened=1):
    data = load(name)

    return network(data, shapes(data), opened=opened)


def ports(found):
    """Every port as its chamber and the frequency that the two are tuned to."""
    for chamber, opening, (length, area) in found.ports():
        length += 0.85 * math.sqrt(found.openings[opening][0] / math.pi)
        yield chamber, SOUND / (2 * math.pi) * math.sqrt(area / (found.chambers[chamber] * length))


def calmest(found, low=25, high=60):
    """Where the cone moves least between two notes, which is around the tuning of a box."""
    first, last = np.searchsorted(FREQUENCIES, (low, high))

    return FREQUENCIES[first + np.argmin(solve(found)["excursion"][first:last])]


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
        found = box("bass-reflex")
        (_, tuned), = ports(found)
        self.assertAlmostEqual(1, calmest(found) / tuned, delta=0.05)

    def test_a_port_that_is_closed_in_part_tunes_the_box_lower(self):
        found = box("bass-reflex", OPENED)
        (_, tuned), = ports(found)
        self.assertAlmostEqual(1, calmest(found, 12, 30) / tuned, delta=0.05)
        self.assertLess(tuned, 0.6 * calmest(box("bass-reflex")))

    def test_a_passive_radiator_holds_the_cone_at_its_tuning(self):
        found = box("passive-radiator")
        (_, _, area, mass, spring), = found.cones
        spring += AIR * SOUND ** 2 * area ** 2 / found.chambers["Rear chamber"]
        mass += 8 / 3 * AIR * math.sqrt(area / math.pi) ** 3
        tuned = math.sqrt(spring / mass) / (2 * math.pi)
        self.assertAlmostEqual(1, calmest(found) / tuned, delta=0.05)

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


class LimitTest(unittest.TestCase):
    def test_a_sealed_box_is_at_the_lowest_notes_as_loud_as_its_cone_can_move(self):
        omega = 2 * np.pi * FREQUENCIES[FREQUENCIES < 40]
        moved = AIR * omega ** 2 * DRIVER.area * DRIVER.travel / math.sqrt(2) / (2 * np.pi)
        level = loudest(box("sealed"))[:len(omega)]
        self.assertLess(np.abs(level - 20 * np.log10(moved / 20e-6)).max(), 0.5)

    def test_the_power_of_the_driver_limits_the_higher_notes(self):
        found = box("sealed")
        gain = loudest(found) - solve(found)["level"]
        self.assertAlmostEqual(20 * np.log10(DRIVER.volts() / VOLTS), gain.max(), places=6)
        self.assertEqual(gain.max(), gain[-1])

    def test_the_air_in_a_port_takes_level_around_its_tuning(self):
        found = box("bass-reflex", OPENED)
        (_, tuned), = ports(found)
        volts = 10 ** ((loudest(found) - solve(found)["level"]) / 20) * VOLTS
        moved = solve(found)["excursion"] * volts / VOLTS / DRIVER.travel
        around = np.abs(np.log2(FREQUENCIES / tuned)) < 0.2
        self.assertLess(moved[around].max(), 0.9)
        self.assertLess(volts[around].max(), 0.9 * DRIVER.volts())


class RangeTest(unittest.TestCase):
    def test_a_range_ends_where_the_level_crosses_the_limit(self):
        middle = FREQUENCIES[96]
        found = reach(LOUD + 10 - 40 * np.abs(np.log2(FREQUENCIES / middle)))
        self.assertAlmostEqual(middle / 2 ** 0.25, found.low, places=6)
        self.assertAlmostEqual(middle * 2 ** 0.25, found.high, places=6)
        self.assertEqual("from 42 to 60 Hz", str(found))

    def test_a_hole_ends_a_range_and_the_widest_one_counts(self):
        level = np.full(len(FREQUENCIES), LOUD + 5.0)
        level[FREQUENCIES < 40] = LOUD - 10
        level[(FREQUENCIES > 60) & (FREQUENCIES < 64)] = LOUD - 6
        level[(FREQUENCIES > 90) & (FREQUENCIES < 93)] = LOUD + 1
        first, last = ranges(level)
        self.assertTrue(39 < first.low < 41 and 59 < first.high < 61, first)
        self.assertEqual(last, reach(level))
        self.assertIsNone(last.high)
        self.assertEqual("from 64 Hz up", str(last))


class PageTest(unittest.TestCase):
    def test_the_graphs_are_those_of_the_calculation(self):
        for file, content in graphs(PAGE):
            self.assertEqual((PAGE / file).read_text(encoding="utf-8"), content, "tools/enclosures/draw.sh")

    def test_the_page_names_the_range_of_every_type(self):
        page = (PAGE / "README.md").read_text(encoding="utf-8")
        self.assertIn("](enclosure-ranges.svg)", page)
        self.assertEqual(names(), sorted(in_order(PAGE)))
        for name in names():
            self.assertIn(f"over {LOUD} dB {reach(levels_of(name)[0])}]({name}-range.svg)", page)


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
