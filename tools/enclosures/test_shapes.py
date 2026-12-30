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
