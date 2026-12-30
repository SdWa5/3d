"""Draws the circuit diagram of a passive crossover from the table of parts on the speaker's page.

    python circuit.py PAGE_FOLDER

The table names the parts of each branch from the input to the driver, as crossover.py reads them. The minus wire runs
through the middle, with MF above it and HF below. The diagram is `circuit.svg`, and `circuit-light.svg` for light
pages.
"""

import re
import sys
from pathlib import Path

from crossover import read
from ranges import BLUE, ORANGE, svg, text
from shapes import COLOURS

START, SERIES, ACROSS = 50, 88, 24
FIRST, LAST = 438, 490
TOP, MINUS, BOTTOM = 64, 164, 264
# Every symbol lies along the x axis, 44 long, with its middle at 0.
REACH = 22
SYMBOLS = {
    "mH": f"M-{REACH} 0" + "a5.5 5.5 0 0 1 11 0" * 4,
    "µF": f"M-{REACH} 0H-4M-4 -13V13M4 -13V13M4 0H{REACH}",
    "Ω": f"M-{REACH} 0H-18V-8H18V8H-18V0M18 0H{REACH}",
}


def symbol(unit, x, y, turned=False):
    return f'<path d="{SYMBOLS[unit]}" transform="translate({x} {y}){" rotate(90)" * turned}"/>'


def dot(x, y):
    return f'<circle cx="{x}" cy="{y}" r="4" stroke="none"/>'


def driver(x, rail, reverse):
    """A loudspeaker between the wire of its branch and the minus wire, and a plus where its plus terminal is."""
    middle = (rail + MINUS) / 2
    above = (rail < MINUS) != reverse

    return "".join([
        f'<path d="M{x} {min(rail, MINUS)}V{middle - 14:g}M{x} {middle + 14:g}V{max(rail, MINUS)}'
        f'M{x - 7} {middle - 14:g}h14v28h-14zM{x + 7} {middle - 14:g}l13 -12v52l-13 -12"/>',
        f'<g fill="currentColor" stroke="none">{text(x - 14, middle + (-20 if above else 32), "+", "middle")}</g>',
    ])


def branch(rows, rail, colour, drivers, reverse):
    """The parts between the input and the drivers, and where those of the last row stand."""
    x, wires, drawn, joints, words, places = START, [], [], [], [], []
    outside = rail - 24 if rail < MINUS else rail + 36
    for row in rows:
        for value, unit, place in row:
            places.append(x)
            if place == "in series":
                middle = x + SERIES // 2
                wires.append(f"M{x} {rail}H{middle - REACH}M{middle + REACH} {rail}H{x + SERIES}")
                drawn.append(symbol(unit, middle, rail))
                words.append(text(middle, outside, f"{value} {unit}", "middle"))
                x += SERIES
            else:
                x += ACROSS // 2
                middle = (rail + MINUS) // 2
                low, high = sorted((rail, MINUS))
                wires.append(f"M{x - ACROSS // 2} {rail}h{ACROSS}")
                wires.append(f"M{x} {low}V{middle - REACH}M{x} {middle + REACH}V{high}")
                drawn += [symbol(unit, x, middle, turned=True), dot(x, rail)]
                joints.append(dot(x, MINUS))
                words.append(text(x + 15, middle + 6, f"{value} {unit}"))
                x += ACROSS // 2
    wires.append(f"M{x} {rail}H{max(drivers)}")
    drawn += [dot(place, rail) for place in drivers if place < max(drivers)]
    joints += [dot(place, MINUS) for place in drivers if place < LAST]

    return "".join([
        f'<g fill="none" stroke="{colour}" stroke-width="2.5"><path d="{"".join(wires)}"/>',
        "".join(part for part in drawn if part.startswith("<path")), "</g>",
        f'<g fill="{colour}">{"".join(part for part in drawn if part.startswith("<circle"))}</g>',
        f'<g fill="currentColor">{"".join(joints)}</g>',
        *words,
        '<g fill="none" stroke="currentColor" stroke-width="2.5">',
        *(driver(place, rail, reverse) for place in drivers), "</g>",
    ]), places


def circuit(page, suffix):
    rows, _, _ = read(page)
    ink = COLOURS[suffix]["ink"]
    speaker = re.search(r"^# (.+)$", page, re.MULTILINE)[1]
    reverse = "HF drivers are connected with reversed polarity" in page
    upper, _ = branch(rows["MF"], TOP, BLUE, [FIRST], reverse=False)
    lower, places = branch(rows["HF"], BOTTOM, ORANGE, [FIRST, LAST], reverse)
    pad = places[len(rows["HF"][0])]

    return svg(364, f"Circuit diagram of the crossover of the {speaker}", suffix, [
        f'<g color="{ink}">',
        f'<path d="M{START} {MINUS}H{LAST}" stroke="{ink}" stroke-width="2.5"/>',
        f'<path d="M6 36H{START}V292H6Z" fill="none" stroke="{ink}" stroke-width="2"/>',
        f'<text transform="translate(23 {MINUS}) rotate(-90)" text-anchor="middle">MF and HF channel</text>',
        *(text(START - 11, y + 6, sign, "middle") for y, sign in ((TOP, "+"), (MINUS, "−"), (BOTTOM, "+"))),
        f'<path d="M{pad + 4} 178H416V312H{pad + 4}Z" fill="none" stroke="{ink}" stroke-opacity="0.6" '
        'stroke-dasharray="4 4"/>',
        upper,
        lower,
        text((pad + 420) / 2, 330, "L-pad", "middle"),
        text(FIRST, TOP - 24, "MF", "middle"),
        text((FIRST + LAST) / 2, BOTTOM + 36, "2 × HF", "middle"),
        text(6, 354, "+ marks the plus terminal of a driver. " + "The HF drivers are reversed." * reverse),
        "</g>",
    ])


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    for ending in COLOURS:
        drawing = circuit((folder / "README.md").read_text(encoding="utf-8"), ending)
        (folder / f"circuit{ending}.svg").write_text(drawing, encoding="utf-8")
