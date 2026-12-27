"""Write the tile of textured paint that `blender/lib/materials.py` lays over a cabinet: a normal map of 80 mm of paint.

Usage: python3 -I tools/paint-tile.py blender/lib/textured-paint.jpg

Round bumps ca. 2.5 mm apart and up to 0.35 mm high. Both are estimates, because nobody has measured the paint yet. The
bumps wrap round the edges, so the tile repeats without a seam. Needs numpy and Pillow.
"""

import sys

import numpy as np
from PIL import Image

TILE_M = 0.08
PIXELS = 256
GRAIN_M = 0.0025
HEIGHT_M = 0.00035

random = np.random.default_rng(7)
count = int((TILE_M / GRAIN_M) ** 2)
centres = random.random((count, 2))
tops = 0.5 + 0.5 * random.random(count)
radius = 0.75 * GRAIN_M / TILE_M

axis = (np.arange(PIXELS) + 0.5) / PIXELS
height = np.zeros((PIXELS, PIXELS))
for (x, y), top in zip(centres, tops, strict=True):
    across = np.abs(axis - x)
    up = np.abs(axis - y)
    across = np.minimum(across, 1 - across)
    up = np.minimum(up, 1 - up)
    square = across[None, :] ** 2 + up[:, None] ** 2
    height = np.maximum(height, top * np.sqrt(np.clip(1 - square / radius ** 2, 0, None)))
height *= HEIGHT_M

step = TILE_M / PIXELS
slope_x = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / (2 * step)
slope_y = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) / (2 * step)
normal = np.dstack([-slope_x, -slope_y, np.ones_like(height)])
normal /= np.linalg.norm(normal, axis=2, keepdims=True)

# An image starts with its top row, the tile with its lowest.
levels = np.round((normal[::-1] * 0.5 + 0.5) * 255).astype(np.uint8)
Image.fromarray(levels).save(sys.argv[1], quality=80)
