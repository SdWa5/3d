"""Every type has to be right in principle, so that a drawing cannot show a box that would not work.

    python -B -m unittest discover -s tools/enclosures
"""

import math
import re
import unittest
from pathlib import Path

from section import draw
from shapely import LineString, Point, unary_union
from shapes import CABINETS, COLOURS, TYPES, drawn, drivers, horns, load, names, shapes, widths

ROOT = Path(__file__).resolve().parents[2]
PAGE = ROOT / "docs/enclosures"


class PageTest(unittest.TestCase):
    def test_the_page_shows_both_cuts_of_every_type(self):
        page = (PAGE / "README.md").read_text(encoding="utf-8")
        for name in names():
            for picture in (f"{name}.svg", f"{name}-cutaway.webp"):
                self.assertIn(f"]({picture})", page)
                for suffix in COLOURS:
                    self.assertTrue((PAGE / picture.replace(".", f"{suffix}.")).is_file(), picture + suffix)

    def test_the_drawings_are_those_of_the_data(self):
        for name in names():
            for suffix, colours in COLOURS.items():
                drawn = (PAGE / f"{name}{suffix}.svg").read_text(encoding="utf-8")
                self.assertEqual(drawn, draw(load(name), colours), f"tools/enclosures/draw.sh {name}")


class SpeakerPagesTest(unittest.TestCase):
    def test_every_speaker_is_drawn_from_its_data(self):
        for name in names(CABINETS):
            data = load(name)
            for suffix, colours in COLOURS.items():
                with self.subTest(name + suffix):
                    file = ROOT / data["page"] / f"section{suffix}.svg"
                    self.assertEqual(draw(data, colours), file.read_text(encoding="utf-8"))

    def test_a_page_with_one_cut_shows_both_on_both_grounds(self):
        pages = {file.parent for shelf in ("published", "standalone") for file in ROOT.glob(f"{shelf}/*/cutaway*")}
        self.assertLessEqual({ROOT / load(name)["page"] for name in names(CABINETS)}, pages)
        for page in pages:
            with self.subTest(page.name):
                readme = (page / "README.md").read_text(encoding="utf-8")
                shown = re.findall(r"\]\(((?:section|cutaway)\.\w+)\)", readme)
                self.assertEqual(["section", "cutaway"], [Path(file).stem for file in shown])
                for file in map(page.joinpath, shown):
                    self.assertTrue(file.is_file(), file)
                    self.assertTrue(file.with_stem(f"{file.stem}-light").is_file(), file)


class ShapesTest(unittest.TestCase):
    def each(self, *folders):
        for name in (name for folder in folders or (TYPES, CABINETS) for name in names(folder)):
            with self.subTest(name):
                data = load(name)
                yield data, shapes(data)

    def test_the_raised_driver_separates_horn_and_chamber_in_both_views(self):
        air = {part["kind"]: part for part in shapes(load("flexy"))["air"]}
        for view in ("shape", "wall"):
            with self.subTest(view):
                chamber = air["chamber"][view]
                horn = air["horn"][view]
                self.assertEqual(0, (chamber & horn).area)
                self.assertTrue(chamber.contains(Point(480, 480)))
                self.assertTrue(horn.contains(Point(480, 723)))

    def test_both_rs660_cones_seal_against_the_round_plate_of_the_model(self):
        parts = shapes(load("community-rs660"))
        rear = parts["air"][0]["shape"]
        self.assertNotIn("wall", parts["air"][1])
        self.assertTrue(parts["air"][0]["wall"].contains(Point(410, 490)))
        for index, height in ((1, 438.3), (2, 165)):
            driver = parts["drivers"][index]
            with self.subTest(height):
                self.assertEqual((506.35, height - 117, 509.35, height + 117), driver["lip"].bounds)
                self.assertEqual((414.35, height - 130.5, 420.35, height + 130.5), driver["plate"].bounds)
                self.assertTrue(parts["air"][1]["shape"].contains(Point(410, height + 50)))
                self.assertEqual(0, driver["frame"].distance(driver["plate"]))
                self.assertEqual(0, driver["frame"].distance(driver["cone"]))
                self.assertAlmostEqual(2 * (130.5 - 71) * 6, driver["plate"].area)
                self.assertAlmostEqual(0, driver["plate"].distance(parts["section"]))
                self.assertAlmostEqual(0, driver["lip"].distance(parts["section"]))
                self.assertFalse(rear.contains(Point(410, height + 50)))
                self.assertTrue(rear.contains(Point(300, height + 90)))

    def test_the_way_of_the_sound_meets_no_panel_and_no_motor(self):
        for _, parts in self.each():
            motors = [driver["motor"] for driver in parts["drivers"] if "motor" in driver]
            solid = unary_union([parts["section"], *motors])
            for path in parts["paths"]:
                # Behind the cut it runs through what the cut shows in front of it.
                shown = [(x, y) for x, y, away in path["drawn"] if not away]
                self.assertLess((LineString(shown) & solid).length, 1e-6, path["by"])

    def test_every_way_starts_in_the_middle_of_its_driver(self):
        for data, _ in self.each():
            for path in data["paths"]:
                x, y, _ = drawn(path)[0]
                found = []
                for driver in drivers(data):
                    (along_x, along_y), size = driver["faces"], driver.get("size") or 25.4 * driver["inch"]
                    length = math.hypot(along_x, along_y)
                    x_off, y_off = x - driver["at"][0], y - driver["at"][1]
                    # A cone that plays out sideways does it at half the height of its driver.
                    half = (x_off * along_x + y_off * along_y) / length + 0.2 * size
                    found += [abs(y_off * along_x - x_off * along_y) / length, abs(half)]
                self.assertLess(min(found), 1, path["by"])

    def test_every_way_ends_in_front_of_the_box(self):
        for data, parts in self.each():
            for path in parts["paths"]:
                self.assertGreater(path["way"][-1][0], data["depth"], path["by"])

    def test_no_larger_part_of_the_air_is_left_without_a_name(self):
        for data, parts in self.each():
            closed = [Point(point) for point in data.get("closed", [])]
            # The dish of an 18 inch cone holds 205 cm² of the air outside.
            larger = [piece for piece in parts["rest"] if piece.area > 21000]
            self.assertEqual([], [piece.area for piece in larger if not any(map(piece.contains, closed))])
            for point in closed:
                self.assertTrue(any(piece.contains(point) for piece in parts["rest"]), point)

    def test_two_parts_of_the_air_never_share_a_colour(self):
        for data, _ in self.each():
            kinds = [part["kind"] for part in data["air"]]
            self.assertEqual(len(set(kinds)), len(kinds), kinds)

    def test_a_horn_only_widens_behind_its_narrowest_place(self):
        for data, parts in self.each(TYPES):
            for path in (path for path in data["paths"] if path["by"] == "Horn"):
                found = widths(path["way"], horns(parts)[0])
                opening = found[found.index(min(found)):]
                self.assertGreater(len(opening), 1)
                self.assertEqual(sorted(opening), opening)


if __name__ == "__main__":
    unittest.main()
