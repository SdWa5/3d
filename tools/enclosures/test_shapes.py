"""Every type has to be right in principle, so that a drawing cannot show a box that would not work.

    python -B -m unittest discover -s tools/enclosures
"""

import unittest
from pathlib import Path

from section import draw
from shapely import LineString, Point, unary_union
from shapes import CABINETS, COLOURS, TYPES, facts, horns, load, names, shapes, widths

PAGE = Path(__file__).resolve().parents[2] / "docs/enclosures"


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


class ShapesTest(unittest.TestCase):
    def each(self, *folders):
        for name in (name for folder in folders or (TYPES, CABINETS) for name in names(folder)):
            with self.subTest(name):
                data = load(name)
                yield data, shapes(data)

    def test_the_way_of_the_sound_meets_no_panel_and_no_motor(self):
        for _, parts in self.each():
            solid = unary_union([parts["section"], *(driver["parts"]["motor"] for driver in parts["drivers"])])
            # A way beside the cut runs through what the cut shows in front of it.
            for path in (path for path in parts["paths"] if "away" not in path):
                self.assertLess((LineString(path["way"]) & solid).length, 1e-6, path["by"])

    def test_every_way_ends_in_front_of_the_box(self):
        for data, parts in self.each():
            for path in parts["paths"]:
                self.assertGreater(path["way"][-1][0], data["depth"], path["by"])

    def test_no_larger_part_of_the_air_is_left_without_a_name(self):
        for data, parts in self.each():
            closed = [Point(point) for point in data.get("closed", [])]
            larger = [piece for piece in parts["rest"] if piece.area > 20000]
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

    def test_volume_and_tuning_are_those_of_a_bass_box(self):
        for data, parts in self.each(TYPES):
            result = facts(data, parts)
            for litres in result["chamber_l"]:
                self.assertTrue(80 <= litres <= 250, result)
            if any(part["kind"] == "port" for part in parts["air"]):
                self.assertTrue(28 <= result["tuned_hz"] <= 50, result)


if __name__ == "__main__":
    unittest.main()
