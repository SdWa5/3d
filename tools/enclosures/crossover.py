"""Draws the voltage that a passive crossover leaves for its drivers, calculated from the parts on the speaker's page.

    python crossover.py PAGE_FOLDER

The table of the page names the parts of each branch from the input to the driver, and the resistance they are meant
for. The graph is `crossover.svg`, and `crossover-light.svg` for light pages.
"""

import math
import re
import sys
from pathlib import Path

from ranges import BLUE, GRID, ORANGE, key, svg, text
from shapes import COLOURS

LEFT, RIGHT, TOP, LOW = 46, 492, 40, 276
FREQUENCIES = [20 * 1000 ** (step / 300) for step in range(301)]
MARKS = {20: "20", 50: "50", 100: "100", 200: "200", 500: "500", 1000: "1k", 2000: "2k", 5000: "5k",
         20000: "20 kHz"}
# The part around the crossover again, larger, below the whole.
ZOOM = {2000: "2k", 3000: "3k", 5000: "5k", 10000: "10k", 20000: "20 kHz"}
QUIETEST, LOUDEST = -30, 5


def read(page):
    """The parts of every row by its way, the resistance of each way in ohms, and where the two part in hertz."""
    rows, loads = {}, {}
    for way, meant, parts in re.findall(r"^\| (MF|HF), (.+?) \| (.+?) \|$", page, re.MULTILINE):
        rows.setdefault(way, []).append(re.findall(r"([\d.]+) (mH|µF|Ω) (in series|across)", parts))
        if ohms := re.search(r"for (\d+) Ω", meant):
            loads[way] = int(ohms[1])

    return rows, loads, 1000 * float(re.search(r"crossover at ([\d.]+) kHz", page)[1])


def level(parts, load, hz):
    """How much of the amplifier's voltage reaches the driver, in decibels."""
    left, ohms = 1, load
    for value, unit, place in reversed(parts):
        turning = 2j * math.pi * hz * float(value)
        part = {"mH": turning / 1e3, "µF": 1e6 / turning, "Ω": float(value)}[unit]
        if place == "across":
            ohms = ohms * part / (ohms + part)
        else:
            left *= ohms / (ohms + part)
            ohms += part

    return 20 * math.log10(abs(left))


def across(hz, marks=MARKS):
    lowest, highest = min(marks), max(marks)

    return LEFT + (RIGHT - LEFT) * math.log(hz / lowest) / math.log(highest / lowest)


def height(decibels):
    return LOW - (LOW - TOP) * (decibels - QUIETEST) / (LOUDEST - QUIETEST)


def curve(parts, load, colour, marks):
    points = (f"{across(hz, marks):.1f} {height(level(parts, load, hz)):.1f}"
              for hz in FREQUENCIES if hz > 0.999 * min(marks))

    return (f'<path d="M{"L".join(points)}" clip-path="url(#plot)" fill="none" stroke="{colour}" '
            'stroke-width="3" stroke-linejoin="round"/>')


def plot(rows, loads, middle, suffix, marks):
    """Both ways between the lowest and the highest of the marks."""
    ink, ground = COLOURS[suffix]["ink"], COLOURS[suffix]["ground"]
    parts = []
    for decibels in range(QUIETEST, LOUDEST, 10):
        if decibels > QUIETEST:
            parts.append(f'<path d="M{LEFT} {height(decibels):.1f}H{RIGHT}" stroke="{GRID[suffix]}"/>')
        parts.append(text(LEFT - 8, round(height(decibels) + 5.5, 1), str(decibels).replace("-", "−"), "end"))
    parts.append(f'<path d="M{LEFT} {LOW}H{RIGHT}" stroke="{ink}"/>')
    for hz, words in marks.items():
        parts.append(f'<path d="M{across(hz, marks):.1f} {LOW}v6" stroke="{ink}"/>')
        parts.append(text(round(across(hz, marks), 1), LOW + 24, words, "middle"))

    return [
        *parts,
        f'<path d="M{across(middle, marks):.1f} {TOP}V{LOW}" stroke="{ink}" stroke-dasharray="4 4"/>',
        curve(rows["HF"][0], loads["HF"], ORANGE, marks),
        curve(rows["MF"][0], loads["MF"], BLUE, marks),
        f'<g stroke="{ground}" stroke-width="6" paint-order="stroke">',
        text(round(across(middle, marks), 1), LOW - 12, f"{middle / 1000:g} kHz", "middle"),
        "</g>",
    ]


def graph(page, suffix):
    """Both ways, which meet where the crossover parts them, over all notes and once more around that place."""
    rows, loads, middle = read(page)
    ink = COLOURS[suffix]["ink"]
    speaker = re.search(r"^# (.+)$", page, re.MULTILINE)[1]
    said = f"Voltage at the drivers, calculated with {loads['MF']} Ω for MF and {loads['HF']} Ω for HF."
    # The second graph lies this much lower, with room for the notes of the first one.
    down = LOW + 34

    parts = [
        f'<clipPath id="plot"><path d="M{LEFT} {TOP}H{RIGHT}V{LOW}H{LEFT}Z"/></clipPath>',
        text(LEFT - 8, 22, "dB", "end"),
        key(LEFT, 22, BLUE, "MF"),
        key(LEFT + 86, 22, ORANGE, "HF"),
        *plot(rows, loads, middle, suffix, MARKS),
        *(f'<path d="M{across(hz):.1f} {LOW + 32}L{across(hz, ZOOM):.1f} {down + TOP}" stroke="{ink}" '
          'stroke-dasharray="2 4"/>' for hz in (min(ZOOM), max(ZOOM))),
        f'<g transform="translate(0 {down})">',
        *plot(rows, loads, middle, suffix, ZOOM),
        "</g>",
        text(LEFT, down + LOW + 52, said),
        text(LEFT, down + LOW + 72, "The impedance of real drivers changes with frequency."),
    ]

    return svg(down + LOW + 84, f"What the crossover of the {speaker} leaves for its drivers", suffix, parts)


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    for ending in COLOURS:
        drawn = graph((folder / "README.md").read_text(encoding="utf-8"), ending)
        (folder / f"crossover{ending}.svg").write_text(drawn, encoding="utf-8")
