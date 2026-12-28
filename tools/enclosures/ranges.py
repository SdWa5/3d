"""Draws how loud every type plays as `<type>-range.svg`, and what all of them reach as `enclosure-ranges.svg`.

    python ranges.py PAGE_FOLDER

The folder holds the page, whose order the bars follow. Every graph also comes for light pages, as `<name>-light.svg`.
`response.py` calculates the levels.
"""

import math
import sys
from pathlib import Path

from overview import in_order
from response import FREQUENCIES, level_of, reach
from shapes import COLOURS, load, spans

WIDTH, RIGHT = 520, 500
BLUE = "#257de0"
GRID = {"": "#3a3a46", "-light": "#c4c4d0"}
LOWEST, LOUDEST = 80, 110
# The box that most readers know stands in the graph of every other one.
KNOWN = "bass-reflex"


def across(hz, left):
    """Where a frequency stands between the left and the right end of a graph."""
    return left + (RIGHT - left) * math.log(hz / FREQUENCIES[0]) / math.log(FREQUENCIES[-1] / FREQUENCIES[0])


def text(x, y, words, anchor="start"):
    return f'<text x="{x:.1f}" y="{y:g}" text-anchor="{anchor}">{words}</text>'


def axis(left, low, ink, marks):
    """The frequencies below a graph."""
    parts = [f'<path d="M{left} {low}H{RIGHT}" stroke="{ink}"/>']
    for hz in marks:
        parts.append(f'<path d="M{across(hz, left):.1f} {low}v6" stroke="{ink}"/>')
        parts.append(text(across(hz, left), low + 24, hz, "middle"))
    parts.append(text(across(245, left), low + 24, "Hz", "middle"))

    return parts


def svg(height, title, suffix, parts):
    colours = COLOURS[suffix]

    return "\n".join([
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{WIDTH}" height="{height}" viewBox="0 0 {WIDTH} {height}" '
        f'font-family="Arial, Liberation Sans, sans-serif" font-size="16" fill="{colours["ink"]}">',
        f"<title>{title}</title>",
        f'<rect width="{WIDTH}" height="{height}" fill="{colours["ground"]}"/>',
        *parts,
        "</svg>",
        "",
    ])


def curve(name, levels, suffix):
    """The level of one type, with its range shaded."""
    left, top, low = 46, 40, 276
    ink, title = COLOURS[suffix]["ink"], load(name)["name"]
    found = reach(levels[name])
    start, end = across(found.low, left), across(found.high or FREQUENCIES[-1], left)

    def line(level, colour, width, opacity=1):
        points = (f"{across(hz, left):.1f} {low - (low - top) * (dB - LOWEST) / (LOUDEST - LOWEST):.1f}"
                  for hz, dB in zip(FREQUENCIES, level, strict=True))

        return (f'<path d="M{"L".join(points)}" clip-path="url(#plot)" fill="none" stroke="{colour}" '
                f'stroke-width="{width}" stroke-opacity="{opacity}" stroke-linejoin="round"/>')

    parts = [
        f'<clipPath id="plot"><path d="M{left} {top}H{RIGHT}V{low}H{left}Z"/></clipPath>',
        f'<rect x="{start:.1f}" y="{top}" width="{end - start:.1f}" height="{low - top}" fill="{BLUE}" '
        'fill-opacity="0.2"/>',
        text(left - 8, 22, "dB", "end"),
        f'<path d="M{left} 17h24" stroke="{BLUE}" stroke-width="3"/>',
        text(left + 32, 22, title),
    ]
    for level in range(LOWEST, LOUDEST + 1, 10):
        y = low - (low - top) * (level - LOWEST) / (LOUDEST - LOWEST)
        if level > LOWEST:
            parts.append(f'<path d="M{left} {y:.1f}H{RIGHT}" stroke="{GRID[suffix]}"/>')
        parts.append(text(left - 8, round(y + 5.5, 1), level, "end"))
    parts += axis(left, low, ink, (20, 30, 40, 50, 70, 100, 150, 200, 300))
    if name != KNOWN:
        parts.append(f'<path d="M{RIGHT - 114} 17h24" stroke="{ink}" stroke-width="2" stroke-opacity="0.5"/>')
        parts.append(text(RIGHT, 22, load(KNOWN)["name"], "end"))
        parts.append(line(levels[KNOWN], ink, 2, 0.5))
    parts.append(line(levels[name], BLUE, 3))
    parts.append(text((start + end) / 2, low - 12, found, "middle"))

    return svg(310, f"{title}, level at 1 m, {found}", suffix, parts)


def bars(order, levels, suffix):
    """From where to where every type plays, how loud on average and how large its box is."""
    left, top, row = 20, 40, 44
    low = top + row * len(order)
    ink, ground = COLOURS[suffix]["ink"], COLOURS[suffix]["ground"]
    marks = (20, 30, 50, 100, 200, 300)
    parts = [f'<path d="M{across(hz, left):.1f} {top}V{low}" stroke="{GRID[suffix]}"/>' for hz in marks]
    # The letters keep the lines behind them away.
    parts.append(f'<g stroke="{ground}" stroke-width="6" paint-order="stroke">')
    columns = (374, 436, RIGHT)
    parts += [text(x, 24, words, "end") for x, words in zip(columns, ("Range", "Level", "Size"), strict=True)]
    for index, name in enumerate(order):
        data, found = load(name), reach(levels[name])
        litres = data["depth"] * math.prod(spans(data)) / 1e6
        y = top + row * index + 18
        parts.append(text(left, y, data["name"]))
        parts += [text(x, y, words, "end") for x, words in
                  zip(columns, (found, f"{found.level:.0f} dB", f"{round(litres, -1):.0f} l"), strict=True)]
    parts.append("</g>")
    for index, name in enumerate(order):
        found, y = reach(levels[name]), top + row * index + 26
        start, end = across(found.low, left), across(found.high or FREQUENCIES[-1], left)
        # A range that goes on beyond the graph ends in a tip.
        shape = (f"M{start:.1f} {y}H{end:.1f}v8H{start:.1f}Z" if found.high
                 else f"M{start:.1f} {y}H{end + 2:.1f}l8 4l-8 4H{start:.1f}Z")
        parts.append(f'<path d="{shape}" fill="{BLUE}"/>')
    parts += axis(left, low, ink, marks)

    return svg(low + 34, "Range, mean level and size of every type", suffix, parts)


def graphs(folder):
    """Every graph of the page as its file name and its content."""
    order = in_order(folder)
    levels = {name: level_of(name) for name in order}
    for suffix in COLOURS:
        yield f"enclosure-ranges{suffix}.svg", bars(order, levels, suffix)
        for name in order:
            yield f"{name}-range{suffix}.svg", curve(name, levels, suffix)


if __name__ == "__main__":
    page = Path(sys.argv[1])
    for file, content in graphs(page):
        (page / file).write_text(content, encoding="utf-8")
