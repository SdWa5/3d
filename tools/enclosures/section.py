"""Draws the cut of a type or a cabinet as `<name>.svg` for dark pages and `<name>-light.svg` for light ones.

    python section.py OUT_FOLDER [NAME…]
"""

import sys
from pathlib import Path

from shapes import COLOURS, load, names, shapes, spans

CANVAS = (640, 480)
MARGIN = 26


def draw(data, colours):
    parts = shapes(data)
    across, _ = spans(data)
    reach = max(point[0] for path in parts["paths"] for point in path["way"])
    scale = min((CANVAS[1] - 2 * MARGIN) / across, (CANVAS[0] - 2 * MARGIN - 50) / reach)
    left = (CANVAS[0] - 50 - reach * scale) / 2
    low = (CANVAS[1] + across * scale) / 2

    def place(x, y):
        return f"{left + x * scale:.1f} {low - y * scale:.1f}"

    def outline(shape):
        rings = []
        for polygon in getattr(shape, "geoms", [shape]):
            for ring in (polygon.exterior, *polygon.interiors):
                rings.append("M" + "L".join(place(*point) for point in list(ring.coords)[:-1]) + "Z")

        return "".join(rings)

    lines = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{CANVAS[0]}" height="{CANVAS[1]}" '
        f'viewBox="0 0 {CANVAS[0]} {CANVAS[1]}" font-family="Arial, Liberation Sans, sans-serif" font-size="20">',
        f'<title>{data["name"]}, cut open, seen {data["seen"]}</title>',
        f'<defs><marker id="tip" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" '
        f'orient="auto"><path d="M0 0L10 5L0 10Z" fill="{colours["ink"]}"/></marker></defs>',
        f'<rect width="{CANVAS[0]}" height="{CANVAS[1]}" fill="{colours["ground"]}"/>',
    ]
    for part in parts["air"]:
        lines.append(f'<path d="{outline(part["shape"])}" fill="{colours[part["kind"]]}"/>')
    for tube in parts["tubes"]:
        lines.append(f'<path d="{outline(tube["shape"])}" fill="{colours[tube["kind"]]}" stroke="{colours["panel"]}" '
                     'stroke-width="2" stroke-dasharray="5 4"/>')
    lines.append(f'<path d="{outline(parts["section"])}" fill="{colours["panel"]}" fill-rule="evenodd"/>')
    for driver in parts["drivers"]:
        for shape in driver.values():
            lines.append(f'<path d="{outline(shape)}" fill="{colours["driver"]}"/>')
    for path in parts["paths"]:
        way = "M" + "L".join(place(x, y) for x, y, _ in path["drawn"])
        lines.append(f'<path d="{way}" fill="none" stroke="{colours["ink"]}" stroke-width="3" '
                     'stroke-linejoin="round" stroke-dasharray="9 6" marker-end="url(#tip)"/>')
    lines.append(f'<g fill="{colours["ink"]}" text-anchor="middle">')
    for part in parts["air"]:
        if part["kind"] == "port":
            continue
        for point in part["at"]:
            x, y = place(*point).split()
            words = part["name"].split("\n")
            for number, word in enumerate(words):
                line = float(y) + 7 + 22 * (number - (len(words) - 1) / 2)
                lines.append(f'<text x="{x}" y="{line:.1f}">{word}</text>')
    lines.append("</g>")
    lines.append(f'<g fill="{colours["ink"]}">')
    named = [part["name"] for part in parts["air"] if part["kind"] != "port" and "name" in part]
    # Two ways that leave by the same port share its name.
    for by, (x, y, _) in dict.fromkeys((path["by"], path["drawn"][-1]) for path in parts["paths"]):
        if by in named:
            continue
        x, y = place(x, y).split()
        lines.append(f'<text x="{float(x) + 10:.1f}" y="{float(y) + 7:.1f}">{by}</text>')
    lines.append("</g>")
    lines.append("</svg>")

    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    for name in sys.argv[2:] or names():
        for suffix, colours in COLOURS.items():
            (out / f"{Path(name).stem}{suffix}.svg").write_text(draw(load(name), colours), encoding="utf-8")
