"""Tileable PBR textures (colour, normal, roughness) for the home world. Run inside Blender.

Colour maps are light and nearly neutral: each material tints them with its palette colour.
Set ROOT to the Frontend folder before executing.
"""
import os

import bpy
import numpy as np

SIZE = 512
OUT = os.path.join(ROOT, "public", "game", "home", "tex")
rng = np.random.default_rng(11)


def noise(cells_x, cells_y=None):
    """Periodic smooth noise in 0..1 with about that many features across the tile."""
    cells_y = cells_y or cells_x
    fx = np.fft.fftfreq(SIZE, 1 / SIZE)
    fy = fx[:, None]
    falloff = np.exp(-((fx / cells_x) ** 2 + (fy / cells_y) ** 2))
    field = np.fft.ifft2(np.fft.fft2(rng.random((SIZE, SIZE)) - 0.5) * falloff).real
    return np.clip(field / (field.std() * 4) + 0.5, 0, 1)


y, x = np.mgrid[0:SIZE, 0:SIZE] / SIZE


def blocks(rows, columns, joint):
    """Masonry: distance to the joints (0 in the joint, 1 on the block) and a tone per block."""
    row = np.floor(y * rows).astype(int)
    shifted = x * columns + 0.5 * (row % 2) + (noise(6) - 0.5) * 0.08
    column = np.floor(shifted).astype(int) % columns
    wobble = (noise(14) - 0.5) * 0.05
    dx = np.minimum(shifted % 1, 1 - shifted % 1) / columns
    dy = np.minimum((y * rows) % 1, 1 - (y * rows) % 1) / rows
    edge = np.clip((np.minimum(dx, dy) + wobble * 0.2) / joint, 0, 1)
    return edge, rng.random((rows, columns))[row % rows, column]


def save(name, pixels, data=False):
    image = bpy.data.images.new(name, SIZE, SIZE, alpha=True, is_data=data)
    rgba = np.ones((SIZE, SIZE, 4), np.float32)
    rgba[..., :3] = np.clip(pixels, 0, 1)
    image.pixels.foreach_set(rgba.ravel())
    image.filepath_raw = os.path.join(OUT, name + ".webp")
    image.file_format = "WEBP"
    image.save(quality=88)
    bpy.data.images.remove(image)


def surface(name, color, height, rough, depth):
    color = np.asarray(color)
    if color.ndim == 2:
        color = np.repeat(color[..., None], 3, 2)
    save(name + "_color", color)
    gx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * depth
    gy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * depth
    normal = np.dstack((-gx, -gy, np.ones_like(height)))
    normal /= np.linalg.norm(normal, axis=2, keepdims=True)
    save(name + "_normal", normal * 0.5 + 0.5, data=True)
    save(name + "_rough", np.repeat(np.clip(rough, 0, 1)[..., None], 3, 2), data=True)


def tinted(value, warm):
    """Adds the warm/cool variation a painted texture has."""
    return np.dstack((value * (1 + warm * 0.07), value, value * (1 - warm * 0.09)))


# Carved stone blocks with chipped edges, stains and pits
edge, tone = blocks(5, 3, 0.022)
grain, stains, pits = noise(90), noise(5), np.clip((noise(45) - 0.72) * 5, 0, 1)
worn = np.clip(1 - np.abs(edge - 0.85) * 4, 0, 1) * noise(30)
value = (0.82 + (tone - 0.5) * 0.22 + (grain - 0.5) * 0.14 + (stains - 0.5) * 0.26 - pits * 0.22 + worn * 0.16)
value = value * (0.5 + 0.5 * np.clip(edge * 1.6, 0, 1))
surface("masonry", tinted(value, noise(4) - 0.5), np.sqrt(edge) + (grain - 0.5) * 0.25 - pits * 0.4 + tone * 0.15,
        0.82 + (grain - 0.5) * 0.3, 5.0)

# Painted stucco, peeling in patches
peel = np.clip((noise(7) - 0.66) * 9, 0, 1)
grain, stains = noise(120), noise(4)
value = 0.87 + (stains - 0.5) * 0.14 + (grain - 0.5) * 0.09 - peel * 0.07
surface("stucco", tinted(value, noise(3) - 0.5), -peel * 0.3 + grain * 0.18 + noise(16) * 0.35, 0.74 + peel * 0.2, 3.0)

# Wood planks
planks = 4
plank = np.floor(x * planks).astype(int)
gap = np.clip(np.minimum((x * planks) % 1, 1 - (x * planks) % 1) / 0.06, 0, 1)
fiber = noise(70, 4)
rings = 0.5 + 0.5 * np.sin((x * 46 + noise(8, 3) * 9) * np.pi)
value = 0.82 + (fiber - 0.5) * 0.4 - rings ** 6 * 0.2 + (rng.random(planks)[plank] - 0.5) * 0.2
value = value * (0.45 + 0.55 * gap)
surface("wood", tinted(value, noise(3) - 0.3), gap + fiber * 0.4 - rings ** 6 * 0.2, 0.62 + (fiber - 0.5) * 0.3, 3.5)

# Palm thatch in layers
straw = noise(110, 8)
layer = (y * 5 + noise(24, 4) * 0.35) % 1
value = 0.62 + straw * 0.42 + layer * 0.24 - np.clip((0.14 - layer) * 6, 0, 1) * 0.35
surface("thatch", tinted(value, noise(5) - 0.3), straw * 0.8 + layer * 0.7, 0.9 + (straw - 0.5) * 0.1, 5.0)

# Worn metal, as on the chest and the coins
scratches = np.clip((noise(100, 6) - 0.68) * 6, 0, 1)
patina = np.clip((noise(6) - 0.55) * 4, 0, 1)
value = 0.86 + (noise(40) - 0.5) * 0.18 - patina * 0.26 + scratches * 0.14
surface("metal", tinted(value, 0.4 - patina), noise(24) * 0.35 - scratches * 0.15, 0.34 + patina * 0.4 - scratches * 0.12, 2.0)

# Leaves and agave blades
veins = np.clip(1 - np.abs(((x * 9 + noise(5) * 0.6) % 1) - 0.5) * 9, 0, 1)
value = 0.8 + (noise(30) - 0.5) * 0.28 + veins * 0.14 + (noise(5) - 0.5) * 0.2
surface("leaf", tinted(value, noise(4) - 0.5), veins * 0.5 + noise(50) * 0.25, 0.6 + noise(20) * 0.15, 3.0)

# Tree bark
ridge = noise(36, 5)
value = 0.55 + ridge * 0.6 + (noise(90) - 0.5) * 0.14
surface("bark", tinted(value, noise(4) - 0.5), ridge + noise(70) * 0.2, 0.9 + ridge * 0.05, 6.0)

# Packed earth with pebbles
pebble = np.clip((noise(38) - 0.66) * 6, 0, 1)
value = 0.84 + (noise(6) - 0.5) * 0.22 + (noise(120) - 0.5) * 0.18 + pebble * 0.14
surface("ground", tinted(value, noise(4) - 0.5), pebble * 0.7 + noise(90) * 0.25, 0.92 + (noise(30) - 0.5) * 0.1, 3.0)

result = sorted(os.listdir(OUT))
