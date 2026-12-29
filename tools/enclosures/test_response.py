"""The calculation has to agree with the textbook where that has a formula, and the page with the calculation.

    python -B -m unittest discover -s tools/enclosures
"""

import math
import unittest
from dataclasses import replace
from pathlib import Path
from unittest.mock import patch

import numpy as np
from overview import in_order
from ranges import graphs
from response import (
    AIR,
    AIR_SPEED,
    BOXES,
    DRIVER,
    FREQUENCIES,
    GAP,
    LOUD,
    OPENED,
    SOUND,
    VOLTS,
    fallen,
    levels_of,
    loudest,
    network,
    outside,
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


def passive_cones(found):
    """Every passive cone as its chamber and the frequency that the two are tuned to."""
    for chamber, _, area, mass, spring in found.cones:
        spring += AIR * SOUND ** 2 * area ** 2 / found.chambers[chamber]
        mass += 8 / 3 * AIR * math.sqrt(area / math.pi) ** 3
        yield chamber, math.sqrt(spring / mass) / (2 * math.pi)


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
        (_, tuned), = passive_cones(found)
        self.assertAlmostEqual(1, calmest(found) / tuned, delta=0.05)

    def test_a_pipe_resonates_where_it_is_a_quarter_of_a_wave_long(self):
        frequencies = np.linspace(60, 110, 501)
        admittance = way(2 * np.pi * frequencies, [(0.1, 0.05)] * 10)[:, 0, 0]
        self.assertAlmostEqual(SOUND / 4, frequencies[np.abs(admittance).argmin()], delta=0.2)

    def test_no_box_gives_more_power_than_it_takes(self):
        for name in names():
            for boxes in (1, BOXES):
                with self.subTest(name, boxes=boxes):
                    found = solve(box(name), boxes=boxes)
                    self.assertGreater(found["power_out"].min(), 0)
                    self.assertTrue((found["power_out"] < found["power_in"] - found["power_heat"]).all())


class RowTest(unittest.TestCase):
    def test_boxes_far_from_each_other_only_add_up(self):
        for name in ("folded-horn", "w-bin"):
            found = replace(box(name), wide=1e5)
            gain = solve(found, boxes=BOXES)["level"] - solve(found)["level"]
            self.assertLess(np.abs(gain - 20 * math.log10(BOXES)).max(), 0.01)

    def test_two_small_openings_that_touch_give_twice_the_power_for_the_same_flow(self):
        omega, area = 2 * np.pi * np.array([20.0]), 1e-4
        alone, = np.linalg.inv(outside(omega, [(area, (0, 0))]))
        pair, = np.linalg.inv(outside(omega, [(area, (0, 0)), (area, (0.02, 0))]))
        self.assertAlmostEqual(2, pair[0].sum().real / alone[0, 0].real, places=2)

    def test_the_openings_of_a_box_lie_within_its_front(self):
        for name in names():
            data, found = load(name), box(name)
            across = data["height"] if data["seen"] == "from the side" else 0
            self.assertAlmostEqual(data["width"], 1000 * found.wide)
            for area, (aside, up) in found.openings.values():
                self.assertTrue(0 <= aside <= found.wide and 0 <= 1000 * up <= across and area > 0, (name, aside, up))


class LimitTest(unittest.TestCase):
    def test_sealed_boxes_are_at_the_lowest_notes_as_loud_as_their_cones_can_move(self):
        omega = 2 * np.pi * FREQUENCIES[FREQUENCIES < 40]
        moved = BOXES * AIR * omega ** 2 * DRIVER.area * DRIVER.travel / math.sqrt(2) / (2 * np.pi)
        level = loudest(box("sealed"))[:len(omega)]
        self.assertLess(np.abs(level - 20 * np.log10(moved / 20e-6)).max(), 0.5)

    def test_the_power_of_the_driver_limits_the_higher_notes(self):
        found = box("sealed")
        gain = loudest(found) - solve(found, boxes=BOXES)["level"]
        self.assertAlmostEqual(20 * np.log10(DRIVER.volts() / VOLTS), gain.max(), places=6)
        self.assertEqual(gain.max(), gain[-1])

    def test_the_air_in_a_port_takes_level_around_its_tuning(self):
        found = box("bass-reflex", OPENED)
        (_, tuned), = ports(found)
        row = solve(found, boxes=BOXES)
        volts = 10 ** ((loudest(found) - row["level"]) / 20) * VOLTS
        moved = row["excursion"] * volts / VOLTS / DRIVER.travel
        around = np.abs(np.log2(FREQUENCIES / tuned)) < 0.2
        self.assertLess(moved[around].max(), 0.9)
        self.assertLess(volts[around].max(), 0.9 * DRIVER.volts())


class RangeTest(unittest.TestCase):
    def test_a_range_ends_where_the_level_crosses_the_limit(self):
        middle = FREQUENCIES[96]
        found = reach(LOUD + 10 - 20 * np.abs(np.log2(FREQUENCIES / middle)))
        self.assertAlmostEqual(middle / 2 ** 0.5, found.low, places=6)
        self.assertAlmostEqual(middle * 2 ** 0.5, found.high, places=6)
        self.assertEqual("from 36 to 71 Hz", str(found))

    def test_a_range_ends_at_the_first_gap_even_if_the_level_there_is_still_over_the_limit(self):
        level = np.full(len(FREQUENCIES), LOUD + 15.0)
        level[FREQUENCIES < 40] = LOUD - 10
        level[(FREQUENCIES > 60) & (FREQUENCIES < 64)] = LOUD + 10
        level[(FREQUENCIES > 90) & (FREQUENCIES < 93)] = LOUD + 5
        level[(FREQUENCIES > 120) & (FREQUENCIES < 124)] = LOUD - 5
        self.assertEqual(2, len(ranges(level)))
        self.assertEqual("from 40 to 90 Hz", str(reach(level)))

    def test_only_front_and_back_of_the_cone_against_each_other_make_a_gap(self):
        ended = {"paraflex", "scoop", "tapped-horn"}
        levels = {name: levels_of(name)[0] for name in names()}
        self.assertEqual(ended, {name for name, level in levels.items() if reach(level) != ranges(level)[0]})

        level = levels["bandpass-sixth-order"]
        gap, *_ = np.flatnonzero((FREQUENCIES > 60) & (fallen(level) >= GAP))
        self.assertAlmostEqual(190, FREQUENCIES[gap], delta=2.5)
        self.assertLess(level[gap:].max(), LOUD)

        for name in levels.keys() - ended - {"bandpass-sixth-order"}:
            found = reach(levels[name])
            inside = slice(*np.searchsorted(FREQUENCIES, (found.low, found.high or math.inf)))
            self.assertLess(fallen(levels[name])[inside].max(), 4, name)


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

    def test_the_page_names_the_volumes_and_the_tuning_of_every_type(self):
        page = (PAGE / "README.md").read_text(encoding="utf-8")
        for name in names():
            data, found = load(name), box(name)
            tuned = dict([*ports(found), *passive_cones(found)])

            horn = sum(length * area for start, _, pipes in found.ways for length, area in pipes
                       if start not in found.chambers)

            def air(side, other=0, found=found, tuned=tuned):
                litres = 1000 * found.chambers.get(side, other)

                return (f"{litres:.0f} l" if litres else "–") + (f", {tuned[side]:.0f} Hz" if side in tuned else "")

            outer = data["width"] * data["height"] * data["depth"] / 1e6
            row = [data["name"], f"{outer:.0f} l", air(found.rear), air(found.front, horn)]
            self.assertIn(f"| {' | '.join(row)} |", page)

    def test_the_page_says_where_two_types_start_with_other_assumptions(self):
        def start(name, driver=DRIVER, limit=LOUD, air=AIR_SPEED, boxes=BOXES):
            with patch("response.AIR_SPEED", air):
                return f"{ranges(loudest(box(name), driver, boxes=boxes), limit)[0].low:.0f} Hz"

        page = (PAGE / "README.md").read_text(encoding="utf-8")
        for words, other in {
            f"34 m/s in the port, {LOUD} dB": {},
            "Two side by side": {"boxes": 2},
            "Twelve side by side": {"boxes": 12},
            "900 W and 9 mm of travel": {"driver": replace(DRIVER, power=900, travel=0.009)},
            "17 m/s": {"air": 17},
            "127 dB": {"limit": 127},
        }.items():
            self.assertIn(f"{words} | {start('sealed', **other)} | {start('bass-reflex', **other)} |", page)
        self.assertIn(f"One box of these two types stays below {LOUD} dB at every note.", page)
        self.assertLess(max(loudest(box(name), boxes=1).max() for name in ("sealed", "bass-reflex")), LOUD)

    def test_the_page_says_how_much_louder_a_row_is_than_one_box(self):
        def gain(name):
            level = [loudest(box(name), boxes=boxes)[np.searchsorted(FREQUENCIES, 80)] for boxes in (1, BOXES)]

            return f"{level[1] - level[0]:.0f} dB"

        page = " ".join((PAGE / "README.md").read_text(encoding="utf-8").split())
        self.assertIn(f"At 80 Hz six of our folded horns are {gain('folded-horn')} louder than one, and six sealed "
                      f"boxes {gain('sealed')}.", page)

    def test_the_page_says_where_a_data_sheet_would_let_our_examples_start(self):
        def start(name, below):
            level = solve(box(name))["level"]
            average = level[(FREQUENCIES >= 40) & (FREQUENCIES <= 120)].mean()

            return f"{ranges(level, average - below)[0].low:.0f} Hz"

        page = " ".join((PAGE / "README.md").read_text(encoding="utf-8").split())
        self.assertIn(f"our bass reflex box starts at {start('bass-reflex', 10)} and our tapped horn at "
                      f"{start('tapped-horn', 10)}. Our folded horn starts at {start('folded-horn', 10)},", page)
        self.assertIn(f"Within 3 dB of its average, our example starts at {start('w-bin', 3)}.", page)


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
