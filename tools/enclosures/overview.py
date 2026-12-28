"""Puts every type with its name on one picture, dark and light, in the order of the page.

    python overview.py PAGE_FOLDER

The folder holds the page and the pictures of its types. ImageMagick does the work.
"""

import re
import subprocess
import sys
from pathlib import Path

from shapes import COLOURS, load

COLUMNS, WIDTH, HEIGHT, NAME, GAP = 3, 640, 480, 76, 12


def in_order(folder):
    """The types as the page shows them, read off its pictures in 3D."""
    return re.findall(r"\]\(([a-z-]+)-cutaway\.webp\)", (folder / "README.md").read_text(encoding="utf-8"))


def main(folder):
    types = in_order(folder)
    size = COLUMNS * (WIDTH + GAP) - GAP, -(-len(types) // COLUMNS) * (NAME + HEIGHT + GAP) - GAP
    for suffix, colours in COLOURS.items():
        sheet = [
            "convert", "-size", "{}x{}".format(*size), f"xc:{colours['ground']}",
            "-font", "Liberation-Sans-Bold", "-pointsize", "58", "-fill", colours["ink"],
        ]
        for index, name in enumerate(types):
            left, top = index % COLUMNS * (WIDTH + GAP), index // COLUMNS * (NAME + HEIGHT + GAP) + NAME
            sheet += [
                "(", folder / f"{name}-cutaway{suffix}.webp", "-resize", f"{WIDTH}x{HEIGHT}", ")",
                "-geometry", f"+{left}+{top}", "-composite",
                "-annotate", f"+{left + 2}+{top - 18}", load(name)["name"],
            ]
        sheet += ["-quality", "95", "-define", "webp:method=6", folder / f"enclosure-types{suffix}.webp"]
        subprocess.run(sheet, check=True)


if __name__ == "__main__":
    main(Path(sys.argv[1]))
