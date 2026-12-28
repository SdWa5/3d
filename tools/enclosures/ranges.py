"""Draws how loud every type gets as `<type>-range.svg`, and all of them below each other as `enclosure-ranges.svg`.

    python ranges.py PAGE_FOLDER

The folder holds the page, whose order the rows follow. Every graph also comes for light pages, as `<name>-light.svg`.
`response.py` calculates the levels.
"""

import math
import sys
from pathlib import Path

import numpy as np
from overview import in_order
from response import AIR_SPEED, BOXES, DRIVER, FREQUENCIES, LOUD, levels_of, ranges, reach
from shapes import COLOURS, load, spans

WIDTH, RIGHT = 520, 500
BLUE, ORANGE = "#257de0", "#f47230"
GRID = {"": "#3a3a46", "-light": "#c4c4d0"}
MARKS = (15, 20, 30, 40, 50, 70, 100, 150, 200)
# The levels at the lower and the upper edge of a graph, and the one at which a box appears in the overview.
LOWEST, LOUDEST, FAINT = 100, 155, 120
# The box that most readers know stands in the graph of every other one.
KNOWN = "bass-reflex"
CLOSED = "three quarters of the port closed"
# What every graph shows and assumes, so that it can stand without its page.
SAID = (
    "Loudest level at 1 m, calculated. At 10 m it is 20 dB lower.",
    f"Assumed: {BOXES} boxes in a row on the ground, the same 18″ driver",
    f"in all, at most {DRIVER.power} W, {1000 * DRIVER.travel:g} mm of travel and {AIR_SPEED} m/s in the port",
)


def across(hz, left):
    """Where a frequency stands between the left and the right end of a graph."""
    return left + (RIGHT - left) * math.log(hz / FREQUENCIES[0]) / math.log(FREQUENCIES[-1] / FREQUENCIES[0])


def text(x, y, words, anchor="start"):
    return f'<text x="{x:.1f}" y="{y:g}" text-anchor="{anchor}">{words}</text>'


def key(x, y, colour, words, width=3, opacity=1):
    """A line of a graph and its name."""
    return (f'<path d="M{x} {y - 5}h24" stroke="{colour}" stroke-width="{width}" stroke-opacity="{opacity}"/>'
            + text(x + 32, y, words))


def curve(level, left, height, colour, width, clip, opacity=1):
    """A level over all frequencies. `height` tells where a number of decibels stands."""
    points = (f"{across(hz, left):.1f} {height(dB):.1f}" for hz, dB in zip(FREQUENCIES, level, strict=True))

    return (f'<path d="M{"L".join(points)}" clip-path="url(#{clip})" fill="none" stroke="{colour}" '
            f'stroke-width="{width}" stroke-opacity="{opacity}" stroke-linejoin="round"/>')


def area(level, one, left, height, opacity):
    """What lies below a level within a range, down to the lower edge of its row."""
    low, high = one.low, one.high or FREQUENCIES[-1]
    first, last = np.searchsorted(FREQUENCIES, (low, high))
    notes = [low, *FREQUENCIES[first:last], high]
    heights = np.interp(np.log(notes), np.log(FREQUENCIES), level)
    points = (f"{across(hz, left):.1f} {height(dB):.1f}" for hz, dB in zip(notes, heights, strict=True))

    return (f'<path d="M{across(low, left):.1f} {height(FAINT)}L{"L".join(points)}'
            f'L{across(high, left):.1f} {height(FAINT)}Z" fill="{BLUE}" fill-opacity="{opacity}"/>')


def axis(left, low, ink):
    """The frequencies below a graph."""
    parts = [f'<path d="M{left} {low}H{RIGHT}" stroke="{ink}"/>', text(left, low + 24, "Hz", "middle")]
    for hz in MARKS:
        parts.append(f'<path d="M{across(hz, left):.1f} {low}v6" stroke="{ink}"/>')
        parts.append(text(across(hz, left), low + 24, hz, "middle"))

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


def graph(name, levels, suffix):
    """How loud one type gets, with the range shaded in which it is loud."""
    drawn, *closed = levels[name]
    left, top = 46, 62 if closed else 40
    low = top + 236
    ink, ground = COLOURS[suffix]["ink"], COLOURS[suffix]["ground"]
    title, found = load(name)["name"], reach(drawn)
    start, end = across(found.low, left), across(found.high or FREQUENCIES[-1], left)

    def height(level):
        return low - (low - top) * (level - LOWEST) / (LOUDEST - LOWEST)

    parts = [
        f'<clipPath id="plot"><path d="M{left} {top}H{RIGHT}V{low}H{left}Z"/></clipPath>',
        f'<rect x="{start:.1f}" y="{top}" width="{end - start:.1f}" height="{low - top}" fill="{BLUE}" '
        'fill-opacity="0.2"/>',
        text(left - 8, 22, "dB", "end"),
        key(left, 22, BLUE, title),
    ]
    for level in range(LOWEST, LOUDEST + 1, 10):
        if level > LOWEST:
            parts.append(f'<path d="M{left} {height(level):.1f}H{RIGHT}" stroke="{GRID[suffix]}"/>')
        parts.append(text(left - 8, round(height(level) + 5.5, 1), level, "end"))
    parts += axis(left, low, ink)
    parts += [text(left, low + 52 + 20 * index, words) for index, words in enumerate(SAID)]
    behind = np.searchsorted(FREQUENCIES, found.high or math.inf)
    if drawn[behind:].max(initial=0) > LOUD:
        deepest = behind + np.argmin(drawn[behind:])
        parts.append(f'<g stroke="{ground}" stroke-width="6" paint-order="stroke">')
        parts.append(text(across(FREQUENCIES[deepest], left), round(height(drawn[deepest]) + 20, 1), "gap", "middle"))
        parts.append("</g>")
    if name != KNOWN:
        parts.append(key(RIGHT - 114, 22, ink, load(KNOWN)["name"], 2, 0.5))
        parts.append(curve(levels[KNOWN][0], left, height, ink, 2, "plot", 0.5))
    if closed:
        parts.append(key(left, 44, ORANGE, CLOSED, 2))
        parts.append(curve(closed[0], left, height, ORANGE, 2, "plot"))
    parts.append(curve(drawn, left, height, BLUE, 3, "plot"))
    parts.append(text((start + end) / 2, low - 12, f"over {LOUD} dB {found}", "middle"))

    return svg(low + 102, f"{title}, loudest level at 1 m, over {LOUD} dB {found}", suffix, parts)


def overview(order, levels, suffix):
    """How loud every type gets at every note, as one area per type above a common axis."""
    left, top, row = 20, 164, 57
    low = top + row * len(order)
    ink, ground = COLOURS[suffix]["ink"], COLOURS[suffix]["ground"]
    parts = [text(left, 24 + 20 * index, words) for index, words in enumerate(SAID)]
    parts += [f'<path d="M{across(hz, left):.1f} {top}V{low}" stroke="{GRID[suffix]}"/>' for hz in MARKS]
    for x, opacity, words in ((left, 1, f"over {LOUD} dB, up to the first gap"), (left + 280, 0.4, f"over {FAINT} dB")):
        parts.append(f'<path d="M{x} 84h24v12h-24Z" fill="{BLUE}" fill-opacity="{opacity}"/>')
        parts.append(text(x + 32, 96, words))
    parts.append(key(left, 120, ORANGE, CLOSED, 2))
    parts.append(f'<path d="M{left + 308} 105h8m-4 0v20m-4 0h8" stroke="{ink}" fill="none"/>')
    parts.append(text(left + 324, 120, "height of 20 dB"))
    parts += [text(430, 152, f"over {LOUD} dB", "end"), text(RIGHT, 152, "per box", "end")]
    # The letters keep the lines behind them away.
    parts.append(f'<g stroke="{ground}" stroke-width="6" paint-order="stroke">')
    for index, name in enumerate(order):
        data, y = load(name), top + row * index + 14
        litres = data["depth"] * math.prod(spans(data)) / 1e6
        parts.append(text(left, y, data["name"]))
        parts.append(text(430, y, reach(levels[name][0]), "end"))
        parts.append(text(RIGHT, y, f"{round(litres, -1):.0f} l", "end"))
    parts.append("</g>")
    for index, name in enumerate(order):
        base = top + row * (index + 1) - 5
        drawn, *closed = levels[name]

        def height(level, base=base):
            return base - (level - FAINT)

        parts.append(f'<clipPath id="row-{index}"><path d="M{left} {base - 34}H{RIGHT}V{base}H{left}Z"/></clipPath>')
        parts.append(f'<path d="M{left} {base}H{RIGHT}" stroke="{GRID[suffix]}"/>')
        parts += [area(drawn, one, left, height, 0.4) for one in ranges(drawn, FAINT)]
        parts.append(area(drawn, reach(drawn), left, height, 1))
        parts += [curve(level, left, height, ORANGE, 2, f"row-{index}") for level in closed]
    parts += axis(left, low, ink)

    title = f"How loud {BOXES} boxes of every type get from 12 to 200 Hz, and the size of one"

    return svg(low + 34, title, suffix, parts)


def graphs(folder):
    """Every graph of the page as its file name and its content."""
    order = in_order(folder)
    levels = {name: levels_of(name) for name in order}
    for suffix in COLOURS:
        yield f"enclosure-ranges{suffix}.svg", overview(order, levels, suffix)
        for name in order:
            yield f"{name}-range{suffix}.svg", graph(name, levels, suffix)


if __name__ == "__main__":
    page = Path(sys.argv[1])
    for file, content in graphs(page):
        (page / file).write_text(content, encoding="utf-8")
