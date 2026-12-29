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
FREQUENCIES = [1000 * 20 ** (step / 200) for step in range(201)]
MARKS = {1000: "1k", 2000: "2k", 5000: "5k", 10000: "10k", 20000: "20 kHz"}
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


def across(hz):
    return LEFT + (RIGHT - LEFT) * math.log(hz / FREQUENCIES[0]) / math.log(FREQUENCIES[-1] / FREQUENCIES[0])


def height(decibels):
    return LOW - (LOW - TOP) * (decibels - QUIETEST) / (LOUDEST - QUIETEST)


def curve(parts, load, colour, width=3, opacity=1):
    points = (f"{across(hz):.1f} {height(level(parts, load, hz)):.1f}" for hz in FREQUENCIES)

    return (f'<path d="M{"L".join(points)}" clip-path="url(#plot)" fill="none" stroke="{colour}" '
            f'stroke-width="{width}" stroke-opacity="{opacity}" stroke-linejoin="round"/>')


def graph(page, suffix):
    """Both ways, and HF also without its L-pad, because that one meets MF where the crossover parts them."""
    rows, loads, middle = read(page)
    (low_pass,), (high_pass, pad) = rows["MF"], rows["HF"]
    ink, ground = COLOURS[suffix]["ink"], COLOURS[suffix]["ground"]
    speaker = re.search(r"^# (.+)$", page, re.MULTILINE)[1]
    said = f"Voltage at the drivers, calculated with {loads['MF']} Ω for MF and {loads['HF']} Ω for HF."

    parts = [
        f'<clipPath id="plot"><path d="M{LEFT} {TOP}H{RIGHT}V{LOW}H{LEFT}Z"/></clipPath>',
        text(LEFT - 8, 22, "dB", "end"),
        key(LEFT, 22, BLUE, "MF"),
        key(LEFT + 86, 22, ORANGE, "HF"),
        key(LEFT + 172, 22, ORANGE, "HF without its L-pad", 2, 0.5),
    ]
    for decibels in range(QUIETEST, LOUDEST, 10):
        if decibels > QUIETEST:
            parts.append(f'<path d="M{LEFT} {height(decibels):.1f}H{RIGHT}" stroke="{GRID[suffix]}"/>')
        parts.append(text(LEFT - 8, round(height(decibels) + 5.5, 1), str(decibels).replace("-", "−"), "end"))
    parts.append(f'<path d="M{LEFT} {LOW}H{RIGHT}" stroke="{ink}"/>')
    for hz, words in MARKS.items():
        parts.append(f'<path d="M{across(hz):.1f} {LOW}v6" stroke="{ink}"/>')
        parts.append(text(across(hz), LOW + 24, words, "middle"))
    parts += [
        f'<path d="M{across(middle):.1f} {TOP}V{LOW}" stroke="{ink}" stroke-dasharray="4 4"/>',
        curve(high_pass, loads["HF"], ORANGE, 2, 0.5),
        curve(high_pass + pad, loads["HF"], ORANGE),
        curve(low_pass, loads["MF"], BLUE),
        f'<g stroke="{ground}" stroke-width="6" paint-order="stroke">',
        text(across(middle), LOW - 12, f"{middle / 1000:g} kHz", "middle"),
        "</g>",
        text(LEFT, LOW + 52, said),
        text(LEFT, LOW + 72, "The impedance of real drivers changes with frequency."),
    ]

    return svg(LOW + 84, f"What the crossover of the {speaker} leaves for its drivers", suffix, parts)


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    for ending in COLOURS:
        drawn = graph((folder / "README.md").read_text(encoding="utf-8"), ending)
        (folder / f"crossover{ending}.svg").write_text(drawn, encoding="utf-8")
