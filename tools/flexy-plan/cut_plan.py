"""Draws the Flexy's cut plan: every blank of parts.json on sheets of plywood, one upright SVG per sheet.

One unit of a drawing is one millimetre, so test_cut_plan.py reads the blanks back out of it. Every cut runs from edge
to edge, as a panel saw makes it. A drawing is black on white and 440 px wide, so two stand side by side on a page and
one fills a phone.
"""

import pathlib
import sys

import parts

STOCK = (1250, 2500)
TRIM = 10  # cut off around a sheet, because its edges are seldom straight
KERF = 4  # what the blade takes
TEXT = 36  # 11 px on a phone


def layout(data):
    """The sheets, each a list of (part, x, y, width, height) in millimetres."""
    import rectpack

    pieces = [part for part in parts.blanks(data) for _ in range(part["qty"])]
    packer = rectpack.newPacker(bin_algo=rectpack.PackingBin.Global, pack_algo=rectpack.GuillotineBafSas)
    for index, part in enumerate(pieces):
        packer.add_rect(*(side + KERF for side in part["blank"]), rid=index)
    # Along the sheet first, which leaves the rest in one piece at its end
    packer.add_bin(*(side - 2 * TRIM + KERF for side in reversed(STOCK)), count=len(pieces))
    packer.pack()
    sheets = [[] for _ in packer]
    for sheet, along, across, length, width, index in packer.rect_list():
        sheets[sheet].append((pieces[index], across + TRIM, along + TRIM, width - KERF, length - KERF))
    return sheets


def label(part, x, y, width, height):
    """Number, name and size, upright where only that fits, and the number alone on the smallest blank."""
    name, size = f"{part['sheet']} {part['en']}", f"{part['blank'][0]} × {part['blank'][1]}"
    line = f"{part['sheet']} · {size}"
    characters = 0.56 * TEXT
    if height > 3 * TEXT and len(name) * characters <= width:
        lines, turn = [(-0.24, name), (0.96, size)], ""
    elif len(line) * characters <= width:
        lines, turn = [(0.36, line)], ""
    elif len(line) * characters <= height:
        lines, turn = [(0.36, line)], " rotate(-90)"
    else:
        lines, turn = [(0.36, part["sheet"])], ""
    texts = "".join(f'<text y="{down * TEXT:g}">{content}</text>' for down, content in lines)
    return f'<g transform="translate({x + width / 2:g} {y + height / 2:g}){turn}">{texts}</g>'


def svg(sheet):
    width, height = STOCK
    lines = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="440" height="{440 * height // width}"'
        f' viewBox="0 0 {width} {height}" font-family="Arial, Liberation Sans, sans-serif" font-size="{TEXT}"'
        ' text-anchor="middle">',
        f'<rect width="{width}" height="{height}" fill="#fff" stroke="#000" stroke-width="8"/>',
    ]
    for part, x, y, across, along in sheet:
        fill = "#fff" if part.get("optional") else "#ddd"
        lines.append(
            f'<rect class="part-{part["sheet"]}" x="{x}" y="{y}" width="{across}" height="{along}" fill="{fill}"'
            f' stroke="#000" stroke-width="3"/>{label(part, x, y, across, along)}'
        )
    return "\n".join([*lines, "</svg>"]) + "\n"


if __name__ == "__main__":
    out = pathlib.Path(sys.argv[1])
    for number, sheet in enumerate(layout(parts.load()), start=1):
        (out / f"cut-plan-{number}.svg").write_text(svg(sheet), encoding="utf-8")
        print(f"cut-plan-{number}.svg, {len(sheet)} blanks")
