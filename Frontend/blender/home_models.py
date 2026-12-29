"""Low-poly Maya models for the home world. Run inside Blender; exports GLB files to public/game/home.

Blender is Z-up and every model faces -Y, which becomes +Z (front) in three.js.
Set ROOT to the Frontend folder before executing.
"""
import math
import os
import random

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

random.seed(7)
OUT = os.path.join(ROOT, "public", "game", "home")

# Sampled from the textures of the game's own models (walls, floor, pillars, pots, calendar).
PALETTE = {
    "red": "#A96C48", "red_dark": "#69442E", "cream": "#BFAF93", "sand": "#A0A48A",
    "jade": "#2B8FA5", "jade_light": "#3BC5C4", "wood": "#68523A", "wood_dark": "#4E3A2C",
    "thatch": "#C3935B", "thatch_dark": "#906D50", "gold": "#F4D994", "stone": "#837668",
    "dark": "#231A13", "agave": "#45896A", "agave_dark": "#1D4A43", "clay": "#B4734E",
    "coin": "#CFA043", "coin_dark": "#7A5A24", "cacao": "#533023", "cloth": "#068F9A", "glow": "#FF8A1F",
}


def linear(value):
    return value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4


def material(name):
    key = "gm_" + name
    mat = bpy.data.materials.get(key) or bpy.data.materials.new(key)
    mat.use_nodes = True
    hex_color = PALETTE[name]
    color = [linear(int(hex_color[i:i + 2], 16) / 255) for i in (1, 3, 5)] + [1]
    shader = mat.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = color
    shader.inputs["Roughness"].default_value = 0.88
    if name == "glow":
        shader.inputs["Emission Color"].default_value = color
        shader.inputs["Emission Strength"].default_value = 2.5
    mat.diffuse_color = color
    return mat


parts = []


def add(bm, color, position=(0, 0, 0), rotation=(0, 0, 0), bevel=0.0, segments=2):
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=segments, profile=0.5, affect="EDGES")
    mesh = bpy.data.meshes.new("part")
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(material(color))
    obj = bpy.data.objects.new("part", mesh)
    obj.location = position
    obj.rotation_euler = rotation
    scene.collection.objects.link(obj)
    parts.append(obj)
    return obj


def box(color, size, position, rotation=(0, 0, 0), bevel=0.04, taper=1.0, segments=2):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        shrink = taper if v.co.z > 0 else 1.0
        v.co = Vector((v.co.x * size[0] * shrink, v.co.y * size[1] * shrink, v.co.z * size[2]))
    return add(bm, color, position, rotation, min(bevel, min(size) * 0.3), segments)


def cone(color, bottom, top, height, position, sides=8, rotation=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=sides, radius1=bottom, radius2=top, depth=height)
    return add(bm, color, position, rotation)


def ball(color, radius, position, scale=(1, 1, 1), detail=1):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=radius)
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    return add(bm, color, position)


TILE = 2.4  # meters covered by one repetition of a texture


def box_uvs(bm):
    """Projects each face along its main axis so the tileable textures keep a constant scale."""
    uv = bm.loops.layers.uv.verify()
    bm.normal_update()
    for face in bm.faces:
        normal = [abs(v) for v in face.normal]
        axis = normal.index(max(normal))
        for loop in face.loops:
            co = loop.vert.co
            u, v = ((co.y, co.z), (co.x, co.z), (co.x, co.y))[axis]
            loop[uv].uv = (u / TILE, v / TILE)


def finish(name, offset_x):
    """Join the parts into one object, export it and move it aside for the preview."""
    bpy.context.view_layer.update()
    bm = bmesh.new()
    mats = []
    for obj in parts:
        mat = obj.data.materials[0]
        if mat not in mats:
            mats.append(mat)
        mesh = obj.data
        mesh.transform(obj.matrix_world)
        for polygon in mesh.polygons:
            polygon.material_index = mats.index(mat)
            polygon.use_smooth = True
    for obj in parts:
        start = len(bm.faces)
        mat_index = mats.index(obj.data.materials[0])
        bm.from_mesh(obj.data)
        bm.faces.ensure_lookup_table()
        for face in bm.faces[start:]:
            face.material_index = mat_index
    box_uvs(bm)
    # Smooth bevels that catch the light, with crisp corners elsewhere
    for edge in bm.edges:
        edge.smooth = len(edge.link_faces) == 2 and edge.calc_face_angle(math.pi) < math.radians(40)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for mat in mats:
        mesh.materials.append(mat)
    for obj in parts:
        data = obj.data
        bpy.data.objects.remove(obj)
        bpy.data.meshes.remove(data)
    parts.clear()
    model = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(model)
    bpy.ops.object.select_all(action="DESELECT")
    model.select_set(True)
    bpy.context.view_layer.objects.active = model
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + ".glb"), use_selection=True,
                              export_format="GLB", export_yup=True, use_active_scene=True)
    model.location.x = offset_x
    return model


def torus(color, major, minor, position, rotation=(0, 0, 0), sides=14, ring=6):
    bm = bmesh.new()
    loops = []
    for i in range(sides):
        a = i * math.tau / sides
        loops.append([])
        for k in range(ring):
            b = k * math.tau / ring
            radius = major + minor * math.cos(b)
            loops[-1].append(bm.verts.new((radius * math.cos(a), radius * math.sin(a), minor * math.sin(b))))
    for i in range(sides):
        for k in range(ring):
            bm.faces.new((loops[i][k], loops[(i + 1) % sides][k], loops[(i + 1) % sides][(k + 1) % ring], loops[i][(k + 1) % ring]))
    return add(bm, color, position, rotation)


def spline(points, steps=3):
    """Catmull-Rom curve through the points."""
    pts = [points[0], *points, points[-1]]
    out = []
    for i in range(1, len(pts) - 2):
        p0, p1, p2, p3 = pts[i - 1:i + 3]
        for k in range(steps):
            t = k / steps
            out.append(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                              + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    out.append(points[-1])
    return out


def sweep(color, path, radii, side, joint=0, sides=8):
    """Octagonal or square bar along a flat curve; `side` is the normal of its plane. `joint` cuts it into stones."""
    bm = bmesh.new()
    corners = ((1, 0.5), (0.5, 1), (-0.5, 1), (-1, 0.5), (-1, -0.5), (-0.5, -1), (0.5, -1), (1, -0.5))
    if sides == 4:
        corners = ((1, 1), (-1, 1), (-1, -1), (1, -1))
    side = Vector(side)
    loops = []
    for i, point in enumerate(path):
        tangent = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        up = tangent.cross(side).normalized()
        radius = radii[i] * (0.74 if joint and i and i % joint == 0 else 1)
        loops.append([bm.verts.new(point + side * (radius * a) + up * (radius * b)) for a, b in corners])
    for first, second in zip(loops, loops[1:]):
        for k in range(sides):
            bm.faces.new((first[k], first[(k + 1) % sides], second[(k + 1) % sides], second[k]))
    bm.faces.new(loops[0])
    bm.faces.new(loops[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return add(bm, color)


def chaac_mask(x, y, z, s):
    """Rain god mask as Puuc builders assembled it: separate carved stones, round eyes in square
    frames, curled brows, ear ornaments, a row of teeth and the long hooked nose.
    y is the wall face it sits on; it is about 2.1 s wide, 1.35 s tall and 0.85 s deep."""
    face = (math.pi / 2, 0, 0)

    def at(dx, depth, dz):
        return (x + dx * s, y - depth * s, z + dz * s)

    def stone(color, width, height, dx, dz, depth=0.2):
        box(color, (width * s, depth * s, height * s), at(dx, depth / 2, dz), bevel=0.035 * s, segments=1)

    def curl(cx, cz, radius, direction, depth):
        steps = 16
        path = []
        for i in range(steps + 1):
            angle = math.pi / 2 + direction * i / steps * math.tau * 1.4
            reach = radius * (1 - 0.72 * i / steps)
            path.append(Vector(at(cx + math.cos(angle) * reach, depth, cz + math.sin(angle) * reach)))
        sweep("cream", path, [0.028 * s] * len(path), (0, 1, 0), sides=4)

    # Shadowed bed that shows through the joints
    stone("stone", 2.04, 1.34, 0, -0.05, depth=0.06)
    for side in (-1, 1):
        # Brow with its curl
        stone("sand", 0.64, 0.28, side * 0.45, 0.45, depth=0.27)
        curl(side * 0.45, 0.45, 0.12, side, 0.28)
        # Eye: square stone, raised rim, bulging eyeball with a drilled pupil
        eye = side * 0.45
        stone("sand", 0.62, 0.54, eye, 0.02, depth=0.17)
        torus("cream", 0.205 * s, 0.05 * s, at(eye, 0.19, 0.02), face)
        cone("cream", 0.165 * s, 0.12 * s, 0.16 * s, at(eye, 0.22, 0.02), sides=14, rotation=face)
        torus("sand", 0.072 * s, 0.018 * s, at(eye, 0.3, 0.02), face)
        cone("dark", 0.04 * s, 0.04 * s, 0.03 * s, at(eye, 0.3, 0.02), sides=12, rotation=face)
        # Ear ornament: square plug between a curl and a notched pendant
        ear = side * 0.9
        stone("cream", 0.25, 0.46, ear, 0.01, depth=0.25)
        box("dark", (0.09 * s, 0.03 * s, 0.09 * s), at(ear, 0.255, 0.01), bevel=0)
        for k in (-1, 1):
            box("sand", (0.19 * s, 0.05 * s, 0.035 * s), at(ear, 0.26, 0.01 + k * 0.08), bevel=0)
            box("sand", (0.035 * s, 0.05 * s, 0.125 * s), at(ear + k * 0.078, 0.26, 0.01), bevel=0)
        stone("sand", 0.25, 0.3, ear, 0.43, depth=0.19)
        curl(ear, 0.43, 0.09, -side, 0.2)
        stone("sand", 0.25, 0.24, ear, -0.37, depth=0.19)
        for k in (-1, 0, 1):
            stone("cream", 0.055, 0.16, ear + k * 0.075, -0.6, depth=0.14)
        # Fang curving out of the corner of the mouth
        fang = spline([Vector(at(side * a, d, h)) for a, d, h in ((0.56, 0.2, -0.4), (0.69, 0.27, -0.52), (0.72, 0.29, -0.66), (0.63, 0.3, -0.72))])
        sweep("cream", fang, [(0.065 - 0.05 * i / (len(fang) - 1)) * s for i in range(len(fang))], (0, 1, 0))
    # Upper lip in three stones, teeth and lower jaw
    for dx in (-0.45, 0, 0.45):
        stone("sand", 0.43, 0.18, dx, -0.34, depth=0.24)
        stone("sand", 0.38, 0.11, dx, -0.66, depth=0.16)
    for k in range(8):
        stone("cream", 0.115, 0.13, (k - 3.5) * 0.14, -0.49, depth=0.2)
    # Bridge of the nose and the ridged knob above it
    stone("sand", 0.24, 0.55, 0, 0.0, depth=0.21)
    across = (0, math.pi / 2, 0)
    cone("cream", 0.13 * s, 0.13 * s, 0.22 * s, at(0, 0.2, 0.47), sides=10, rotation=across)
    for k in (-1, 1):
        torus("sand", 0.125 * s, 0.025 * s, at(k * 0.085, 0.2, 0.47), across, sides=10)
    # The nose: out, down and curled back up into a hook
    trunk = spline([Vector(at(0, d, h)) for d, h in ((0.16, 0.22), (0.46, 0.27), (0.71, 0.09), (0.78, -0.2),
                                                     (0.7, -0.45), (0.5, -0.55), (0.34, -0.45), (0.33, -0.29), (0.47, -0.22))])
    last = len(trunk) - 1
    sweep("cream", trunk, [(0.135 - 0.075 * i / last) * s for i in range(last + 1)], (1, 0, 0), joint=7)


def greca(x0, x1, y, z, size, color="cream"):
    """Stepped fret band."""
    x = x0
    while x + size * 3 <= x1 + 0.01:
        for i, j in ((0, 0), (1, 0), (1, 1), (2, 1), (2, 2)):
            box(color, (size, 0.1, size), (x + i * size + size / 2, y, z + j * size), bevel=0.02)
        x += size * 3.6


def chacmool_head(x):
    """Turned to face the visitor: headband, heavy lids, nose, parted lips and square ear flares."""
    box("cream", (0.5, 0.48, 0.56), (x, -0.04, 1.28), bevel=0.17)
    # Headdress: band with plaques under a low crown
    box("jade", (0.58, 0.56, 0.13), (x, -0.04, 1.53), bevel=0.04)
    for k in range(5):
        box("gold" if k % 2 == 0 else "jade_light", (0.085, 0.05, 0.085), (x + (k - 2) * 0.105, -0.33, 1.53), bevel=0.015)
    box("red_dark", (0.42, 0.42, 0.12), (x, -0.02, 1.65), bevel=0.04, taper=0.7)
    for side in (-1, 1):
        eye = x + side * 0.115
        ball("cream", 0.07, (eye, -0.27, 1.36), scale=(1.25, 0.55, 0.65), detail=2)
        ball("dark", 0.028, (eye, -0.312, 1.355), scale=(1, 0.5, 1), detail=2)
        box("sand", (0.17, 0.07, 0.035), (eye, -0.29, 1.41), rotation=(0, side * -0.08, 0), bevel=0.012)
        box("sand", (0.14, 0.05, 0.022), (eye, -0.29, 1.315), bevel=0.008)
        # Ear flare
        box("sand", (0.11, 0.2, 0.26), (x + side * 0.3, -0.12, 1.27), bevel=0.03)
        torus("jade", 0.038, 0.016, (x + side * 0.3, -0.23, 1.27), (math.pi / 2, 0, 0), sides=10)
    box("cream", (0.1, 0.11, 0.17), (x, -0.3, 1.27), bevel=0.03, taper=0.5)
    box("cream", (0.14, 0.09, 0.055), (x, -0.3, 1.2), bevel=0.022)
    box("red_dark", (0.21, 0.05, 0.04), (x, -0.275, 1.128), bevel=0.014)
    box("dark", (0.15, 0.03, 0.022), (x, -0.29, 1.104), bevel=0.006)
    box("red_dark", (0.17, 0.05, 0.035), (x, -0.27, 1.077), bevel=0.012)


def chacmool():
    box("stone", (2.5, 1.2, 0.3), (0, 0, 0.15), bevel=0.08)
    box("cream", (0.9, 0.7, 0.42), (0.05, 0, 0.55), bevel=0.14)
    box("cream", (0.95, 0.66, 0.44), (-0.6, 0, 0.82), rotation=(0, 0.55, 0), bevel=0.16)
    for side in (-1, 1):
        box("cream", (0.3, 0.24, 0.75), (0.48, side * 0.2, 0.8), rotation=(0, 0.5, 0), bevel=0.08)
        box("cream", (0.26, 0.22, 0.65), (0.82, side * 0.2, 0.62), rotation=(0, -0.45, 0), bevel=0.07)
        box("stone", (0.45, 0.24, 0.16), (0.98, side * 0.2, 0.38), bevel=0.05)
        box("cream", (0.18, 0.18, 0.6), (-0.5, side * 0.42, 0.65), rotation=(0, -0.7, 0), bevel=0.05)
    chacmool_head(-1.05)
    cone("clay", 0.2, 0.32, 0.18, (0.02, 0, 0.845), sides=10)


def serpent():
    """Feathered serpent column: head on the ground, body as the shaft."""
    box("stone", (1.1, 1.7, 0.2), (0, -0.3, 0.1), bevel=0.05)
    box("jade", (0.95, 1.3, 0.34), (0, -0.55, 0.37), bevel=0.1)
    box("red_dark", (0.75, 1.05, 0.14), (0, -0.66, 0.6))
    box("jade", (1.05, 1.35, 0.4), (0, -0.5, 0.95), bevel=0.14)
    for side in (-1, 1):
        ball("gold", 0.16, (side * 0.45, -0.9, 1.08))
        box("jade_light", (0.3, 0.5, 0.14), (side * 0.38, -0.85, 1.24), bevel=0.05)
        cone("cream", 0.09, 0.0, 0.3, (side * 0.3, -1.1, 0.66), sides=4, rotation=(math.pi, 0, 0))
    box("red_dark", (0.3, 0.5, 0.08), (0, -1.3, 0.5), rotation=(-0.3, 0, 0))
    for k in range(6):
        z = 0.9 + k * 0.56
        box("jade" if k % 2 else "stone", (0.72, 0.72, 0.56), (0, 0.15, z), bevel=0.1)
        for side in (-1, 1):
            box("jade_light" if k % 2 else "gold", (0.14, 0.5, 0.34), (side * 0.43, 0.15, z), rotation=(0, side * 0.5, 0), bevel=0.04)
    box("cream", (1.2, 1.0, 0.24), (0, 0.15, 4.2), bevel=0.06)
    for k in range(3):
        cone("gold", 0.14 - k * 0.03, 0.14 - k * 0.03, 0.2, (0, 0.15, 4.42 + k * 0.2), sides=8)


def observatory():
    """Round tower with a domed top, after El Caracol."""
    box("stone", (11, 11, 0.8), (0, 0, 0.4), bevel=0.12, taper=0.95)
    box("cream", (8.6, 8.6, 0.8), (0, 0, 1.2), bevel=0.1, taper=0.95)
    for k in range(8):
        box("cream" if k % 2 else "sand", (2.6, 0.34, 0.2 * (k + 1)), (0, -6.9 + k * 0.33, 0.1 * (k + 1)), bevel=0.02)
    cone("red", 3.3, 3.1, 2.8, (0, 0, 3.0), sides=16)
    cone("cream", 3.55, 3.55, 0.35, (0, 0, 4.55), sides=16)
    cone("red_dark", 2.7, 2.6, 1.6, (0, 0, 5.5), sides=16)
    cone("cream", 2.95, 2.95, 0.25, (0, 0, 6.4), sides=16)
    ball("stone", 2.5, (0, 0, 6.45), scale=(1, 1, 0.65), detail=2)
    box("dark", (1.1, 0.4, 1.7), (0, -3.1, 2.45))
    for angle in (-1.2, 1.2, math.pi):
        box("dark", (0.6, 0.3, 0.6), (math.sin(angle) * 2.62, -math.cos(angle) * 2.62, 5.5), rotation=(0, 0, angle))
    for k in range(12):
        a = k * math.tau / 12
        box("jade", (0.3, 0.3, 0.3), (math.cos(a) * 3.45, math.sin(a) * 3.45, 4.55), rotation=(0, 0, a), bevel=0.06)


def pyramid():
    tiers, step = 7, 1.15
    for i in range(tiers):
        width = 22 - i * 2.2
        z = i * step
        box("red" if i % 2 == 0 else "red_dark", (width, width, step - 0.2), (0, 0, z + (step - 0.2) / 2), bevel=0.12, taper=0.95)
        box("cream", (width - 0.2, width - 0.2, 0.2), (0, 0, z + step - 0.1), bevel=0.05)
        for side in (-1, 1):
            count = int(width // 2.2)
            for k in range(count):
                x = -width / 2 + (k + 0.5) * width / count
                if abs(x) < 3.2:
                    continue
                box("sand", (0.7, 0.14, 0.45), (x, side * (width / 2 - 0.08), z + 0.42))
                box("sand", (0.14, 0.7, 0.45), (side * (width / 2 - 0.08), x, z + 0.42))
    top = tiers * step
    steps = 26
    front, back = -13.2, -3.7
    for i in range(steps):
        h = top * (i + 1) / steps
        y = front + (back - front) * i / steps
        depth = back - y
        box("cream" if i % 2 else "sand", (4.4, depth, top / steps), (0, y + depth / 2, h - top / steps / 2), bevel=0.02)
    slope = math.atan2(top, back - front)
    length = math.hypot(top, back - front)
    for side in (-1, 1):
        box("red_dark", (0.65, length, 0.5), (side * 2.55, (front + back) / 2, top / 2 + 0.2), rotation=(slope, 0, 0), bevel=0.1)
        # Serpent head at the foot of each balustrade
        x = side * 2.55
        box("jade", (1.0, 1.5, 0.75), (x, front - 0.4, 0.38), bevel=0.2)
        box("jade_light", (1.15, 0.6, 0.22), (x, front - 0.75, 0.86), bevel=0.08)
        for eye in (-1, 1):
            ball("gold", 0.14, (x + eye * 0.5, front - 0.75, 0.66))
        for tooth in (-0.3, 0, 0.3):
            cone("cream", 0.09, 0.0, 0.28, (x + tooth, front - 1.18, 0.2), sides=4, rotation=(math.pi, 0, 0))
    # Summit temple
    box("cream", (8, 8, 0.3), (0, 0, top + 0.15), bevel=0.08)
    box("red", (6.2, 5.4, 2.8), (0, 0.3, top + 1.7), bevel=0.14, taper=0.96)
    box("dark", (1.8, 0.3, 2.1), (0, -2.35, top + 1.35))
    for x in (-1.15, 1.15):
        box("cream", (0.35, 0.45, 2.3), (x, -2.4, top + 1.45))
    box("jade", (2.8, 0.45, 0.4), (0, -2.4, top + 2.75), bevel=0.08)
    box("cream", (6.9, 6.1, 0.35), (0, 0.3, top + 3.25), bevel=0.1)
    box("red_dark", (6.2, 5.4, 0.55), (0, 0.3, top + 3.7), bevel=0.1, taper=0.9)
    for k in range(7):
        x = -2.4 + k * 0.8
        box("cream", (0.45, 0.45, 0.9 - abs(k - 3) * 0.12), (x, 0.3, top + 4.4 - abs(k - 3) * 0.06), bevel=0.08, taper=0.7)
    ball("gold", 0.42, (0, 0.3, top + 5.2), scale=(1, 0.4, 1))
    greca(-2.9, -1.45, -2.43, top + 1.0, 0.14)
    greca(1.45, 2.9, -2.43, top + 1.0, 0.14)


def numerals(cx, front_y, z0, columns, rows, cell, color="sand"):
    """Panel of Maya numbers in bar and dot notation: a dot is one, a bar is five."""
    for i in range(columns):
        for j in range(rows):
            x = cx + (i - (columns - 1) / 2) * cell
            z = z0 + j * cell
            box(color, (cell * 0.84, 0.07, cell * 0.84), (x, front_y, z), bevel=0.03)
            bars, dots = divmod(random.randrange(1, 20), 5)
            line = cell * 0.17
            bottom = z - (bars + bool(dots) - 1) * line / 2
            for k in range(bars):
                box("dark", (cell * 0.62, 0.05, line * 0.6), (x, front_y - 0.05, bottom + k * line), bevel=0.006)
            for k in range(dots):
                cone("dark", cell * 0.07, cell * 0.07, 0.06, (x + (k - (dots - 1) / 2) * cell * 0.18, front_y - 0.05, bottom + bars * line),
                     sides=8, rotation=(math.pi / 2, 0, 0))


def stela():
    box("cream", (2.6, 1.5, 0.3), (0, 0, 0.15), bevel=0.08)
    box("sand", (2.0, 1.0, 0.3), (0, 0, 0.45), bevel=0.08)
    box("red", (1.5, 0.45, 2.9), (0, 0, 2.05), bevel=0.16, taper=0.93)
    numerals(0, -0.25, 1.05, 3, 4, 0.42)
    box("jade", (1.7, 0.55, 0.3), (0, 0, 3.55), bevel=0.1)
    cone("gold", 0.42, 0.42, 0.16, (0, -0.05, 4.05), sides=12, rotation=(math.pi / 2, 0, 0))
    ball("jade_light", 0.17, (0, -0.16, 4.05))
    for k in range(8):
        a = k * math.tau / 8
        box("jade", (0.14, 0.1, 0.34), (math.sin(a) * 0.55, -0.02, 4.05 + math.cos(a) * 0.55), rotation=(0, a, 0))


def date_stela():
    """Stela with a smooth front where the web page writes today's Long Count."""
    box("stone", (2.2, 1.1, 0.25), (0, 0, 0.12), bevel=0.06)
    box("sand", (1.9, 0.8, 0.22), (0, 0, 0.35), bevel=0.05)
    box("red", (1.7, 0.45, 2.75), (0, 0, 1.82), bevel=0.1)
    box("cream", (1.45, 0.12, 2.35), (0, -0.24, 1.82), bevel=0.02)
    box("jade", (1.95, 0.6, 0.24), (0, 0, 3.3), bevel=0.07)
    for k in range(3):
        box("red_dark", (1.5 - k * 0.45, 0.4, 0.18), (0, 0, 3.5 + k * 0.17), bevel=0.04)


def brazier():
    box("cream", (0.9, 0.9, 0.18), (0, 0, 0.09))
    box("red", (0.6, 0.6, 0.85), (0, 0, 0.6), bevel=0.08, taper=0.8)
    box("jade", (0.72, 0.72, 0.14), (0, 0, 1.08))
    cone("dark", 0.28, 0.5, 0.34, (0, 0, 1.32), sides=8)
    cone("clay", 0.52, 0.52, 0.07, (0, 0, 1.5), sides=8)


def thatch_roof(width, depth, z, height):
    for i in range(3):
        shrink = 1 - i * 0.3
        box("thatch" if i % 2 == 0 else "thatch_dark", (width * shrink, depth * shrink, height / 3), (0, 0, z + height / 3 * (i + 0.5)), bevel=0.08, taper=0.72)
    box("wood_dark", (width * 0.32, 0.18, 0.18), (0, 0, z + height + 0.05))
    for x in [-width / 2 + 0.25 + k * 0.42 for k in range(int((width - 0.3) / 0.42))]:
        for side in (-1, 1):
            cone("thatch_dark", 0.13, 0.0, 0.42, (x, side * depth / 2 * 0.95, z - 0.12), sides=4, rotation=(math.pi, 0, 0))


def vessel(x, y, z, size, color="clay"):
    ball(color, size, (x, y, z + size * 0.9), scale=(1, 1, 0.95), detail=2)
    cone(color, size * 0.42, size * 0.55, size * 0.5, (x, y, z + size * 1.9), sides=10)
    cone("jade", size * 1.02, size * 1.02, size * 0.16, (x, y, z + size * 0.95), sides=12)


def loose_pieces(obj):
    """The separate shells of a mesh, told apart by the points they share: (vertex indices, points)."""
    mesh = obj.data
    key = [tuple(round(c, 4) for c in vertex.co) for vertex in mesh.vertices]
    root = {k: k for k in key}

    def find(k):
        while root[k] != k:
            root[k] = k = root[root[k]]
        return k

    for polygon in mesh.polygons:
        first = find(key[polygon.vertices[0]])
        for index in polygon.vertices[1:]:
            root[find(key[index])] = first
    pieces = {}
    for index, k in enumerate(key):
        pieces.setdefault(find(k), []).append(index)
    return [(set(ids), np.array([obj.matrix_world @ mesh.vertices[i].co for i in ids]), len({key[i] for i in ids}))
            for ids in pieces.values()]


def keep_only(obj, indices):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.delete(bm, geom=[v for i, v in enumerate(bm.verts) if i not in indices], context="VERTS")
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.transform(obj.matrix_world)
    obj.parent = None
    obj.matrix_world = Matrix()


def middle(points):
    return (points.max(axis=0) + points.min(axis=0)) / 2


def great_coin():
    """One of the coins out of the game's own treasure chest, as it is, made large for the market."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, "public/game/kukulcan/cofre.glb"))
    imported = [obj for obj in bpy.data.objects if obj not in before]
    disc = next(obj for obj in imported if obj.name.startswith("Cofre"))
    seal = next(obj for obj in imported if obj.name.startswith("sello"))
    # A loose coin of the chest has 48 points; its maguey is a handful of leaves lying on one face.
    ids, points, _ = next(piece for piece in loose_pieces(disc) if piece[2] == 48)
    centre = middle(points)
    reach = np.linalg.norm(points - centre, axis=1).max()
    leaves = [piece for piece in loose_pieces(seal) if np.linalg.norm(middle(piece[1]) - centre) < reach]
    normal = Vector(np.linalg.eigh(np.cov((points - centre).T))[1][:, 0])
    out = Vector(np.mean([middle(leaf[1]) for leaf in leaves], axis=0) - centre)
    if out.dot(normal) < 0:
        normal.negate()
    # The leaves fan upwards from the foot of the plant, the long ones ending highest.
    up = normal * out.dot(normal) - out
    up.normalize()
    keep_only(disc, ids)
    keep_only(seal, set().union(*(leaf[0] for leaf in leaves)))
    # Stand it up facing -Y, centred, 1.9 m across.
    frame = Matrix(((-normal).cross(up), -normal, up))
    size = 0.95 / max(math.hypot((frame @ (Vector(p) - Vector(centre))).x, (frame @ (Vector(p) - Vector(centre))).z) for p in points)
    place = Matrix.Scale(size, 4) @ frame.to_4x4() @ Matrix.Translation(-Vector(centre))
    disc.data.transform(place)
    seal.data.transform(place)
    # The same maguey on the other face, for whoever walks behind it.
    back = seal.copy()
    back.data = seal.data.copy()
    back.data.transform(Matrix.Rotation(math.pi, 4, "Z"))
    scene.collection.objects.link(back)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in (disc, seal, back):
        obj.select_set(True)
    bpy.context.view_layer.objects.active = disc
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "moneda.glb"), use_selection=True,
                              export_format="GLB", export_yup=True, use_active_scene=True)
    print("COIN leaves", len(leaves))
    for obj in imported + [back]:
        bpy.data.objects.remove(obj)


def signpost():
    """Carved stela that carries a zone name; the lettering is drawn by the web page."""
    for x in (-1.45, 1.45):
        box("stone", (0.55, 0.6, 0.22), (x, 0, 0.11), bevel=0.05)
        box("red", (0.36, 0.4, 2.35), (x, 0, 1.35), bevel=0.07)
        box("jade", (0.46, 0.5, 0.14), (x, 0, 2.55), bevel=0.04)
        ball("gold", 0.14, (x, 0, 2.74))
    box("cream", (2.6, 0.24, 1.05), (0, 0, 1.75), bevel=0.05)
    box("red_dark", (2.75, 0.32, 0.18), (0, 0, 2.37), bevel=0.04)
    box("red_dark", (2.75, 0.32, 0.26), (0, 0, 1.1), bevel=0.04)
    greca(-1.25, 1.25, -0.18, 1.02, 0.065, "gold")


def portal():
    """Monumental gateway of the plaza; the web page carves the name on its lintel."""
    for side in (-1, 1):
        x = side * 7
        box("stone", (1.7, 1.7, 0.45), (x, 0, 0.22), bevel=0.08)
        box("red", (1.25, 1.25, 3.65), (x, 0, 2.27), bevel=0.1)
        for height in (1.25, 2.85, 3.9):
            box("jade", (1.4, 1.4, 0.2), (x, 0, height), bevel=0.04)
        greca(x - 0.55, x + 0.55, -0.66, 3.2, 0.12, "gold")
        box("red_dark", (0.95, 1.3, 0.4), (side * 6.05, 0, 4.0), bevel=0.06)
        ball("gold", 0.24, (side * 7.55, 0, 6.15))
    box("red_dark", (16, 1.25, 0.34), (0, 0, 4.27), bevel=0.07)
    box("cream", (15.4, 0.95, 1.1), (0, 0, 4.97), bevel=0.06)
    box("red_dark", (16.2, 1.35, 0.34), (0, 0, 5.69), bevel=0.07)
    for k in range(-15, 16):
        if abs(k) > 3:
            box("jade" if k % 2 else "gold", (0.24, 0.14, 0.24), (k * 0.5, -0.69, 5.69), bevel=0.03)
    for side in (-1, 1):
        greca(min(side * 5.3, side * 7.5), max(side * 5.3, side * 7.5), -0.5, 4.55, 0.2, "red")
    # Bronze mount for the logo, seen from the entrance only; from the plaza it is plain stone
    # that ends inside the lintel.
    face = (math.pi / 2, 0, 0)
    cone("coin_dark", 1.55, 1.55, 0.74, (0, -0.37, 5.45), sides=40, rotation=face)
    cone("coin", 1.45, 1.45, 0.79, (0, -0.395, 5.45), sides=40, rotation=face)
    cone("red_dark", 1.55, 1.55, 0.46, (0, 0.23, 5.45), sides=40, rotation=face)


def bottle_table():
    """Long table where the maguey house shows its bottles."""
    for x in (-2.7, 0, 2.7):
        box("wood_dark", (0.3, 0.7, 0.74), (x, 0, 0.37), bevel=0.05)
    box("wood", (6.2, 0.85, 0.16), (0, 0, 0.82), bevel=0.04)
    box("cloth", (6.0, 0.08, 0.22), (0, -0.44, 0.68), bevel=0.02)
    greca(-2.9, 2.9, -0.49, 0.62, 0.05, "gold")


def market():
    for index, x in enumerate((-4.6, 0, 4.6)):
        start = len(parts)
        for sx in (-1.6, 1.6):
            for sy in (-1.2, 1.2):
                cone("wood", 0.11, 0.09, 2.7, (sx, sy, 1.35), sides=6)
        thatch_roof(4.0, 3.2, 2.65, 1.3)
        box(("cloth", "red", "jade")[index], (3.5, 0.08, 0.42), (0, -1.55, 2.42))
        box("wood", (3.0, 1.0, 0.14), (0, -0.9, 0.95))
        for sx in (-1.3, 1.3):
            box("wood_dark", (0.14, 0.8, 0.9), (sx, -0.9, 0.45))
        for bx in (-0.95, 0, 0.95):
            cone("thatch_dark", 0.3, 0.4, 0.28, (bx, -0.9, 1.16), sides=10)
            for _ in range(14):
                position = (bx + random.uniform(-0.24, 0.24), -0.9 + random.uniform(-0.24, 0.24), 1.3 + random.uniform(0, 0.14))
                cone("coin" if random.random() < 0.7 else "coin_dark", 0.11, 0.11, 0.035, position, sides=10, rotation=(random.uniform(-0.5, 0.5), random.uniform(-0.5, 0.5), 0))
        vessel(1.1, 0.7, 0, 0.34)
        vessel(-1.1, 0.8, 0, 0.27, "sand")
        for obj in parts[start:]:
            obj.location.x += x
    # Pedestal of the great $MZCAL coin, which the web page floats over it
    box("cream", (1.4, 1.2, 0.5), (0, -3.0, 0.25), bevel=0.1)
    box("jade", (0.9, 0.8, 0.16), (0, -3.0, 0.58), bevel=0.04)


def palace():
    box("cream", (17, 6.4, 0.45), (0, 0, 0.22), bevel=0.1)
    box("sand", (7, 1.0, 0.22), (0, -3.6, 0.11), bevel=0.05)
    box("red", (16.2, 0.6, 3.6), (0, 2.6, 2.25), bevel=0.1)
    for x in (-8.0, 8.0):
        box("red", (0.6, 5.6, 3.6), (x, 0.1, 2.25), bevel=0.1)
    for k in range(8):
        x = -7.0 + k * 2.0
        numerals(x, 2.26, 2.6, 2, 2, 0.4)
    box("cream", (17, 6.2, 0.4), (0, 0, 4.1), bevel=0.1)
    box("red_dark", (16.6, 5.8, 0.9), (0, 0, 4.72), bevel=0.1, taper=0.97)
    for k in range(20):
        x = -7.6 + k * 0.8
        box("sand" if k % 2 else "jade", (0.42, 0.12, 0.42), (x, -2.9, 4.72), rotation=(0, math.pi / 4, 0))
    box("cream", (17, 6.2, 0.22), (0, 0, 5.27), bevel=0.05)
    for k in range(17):
        box("red", (0.55, 0.3, 0.7), (-7.6 + k * 0.95, -2.8, 5.7), bevel=0.06, taper=0.6)
    # The front has no columns, they hid the pieces. Corner piers carry three stacked masks each
    for x in (-7.95, 7.95):
        box("red", (1.7, 0.5, 3.6), (x, -2.6, 2.25), bevel=0.08)
        for k in range(3):
            chaac_mask(x, -2.85, 1.07 + k * 1.15, 0.85)
    greca(-7.9, 7.9, 2.24, 1.15, 0.22, "gold")
    # Seven pedestals, one per bottle
    for k in range(7):
        x = -6 + k * 2.0
        box("sand", (0.95, 0.95, 0.14), (x, -0.7, 0.52))
        box("red_dark", (0.66, 0.66, 0.7), (x, -0.7, 0.94), bevel=0.07, taper=0.85)
        box("jade", (0.82, 0.82, 0.12), (x, -0.7, 1.35))


def workshop():
    box("sand", (8.4, 6.4, 0.18), (0, 0, 0.09), bevel=0.06)
    for sx in (-3.7, 3.7):
        for sy in (-2.7, 2.7):
            cone("wood", 0.17, 0.14, 3.4, (sx, sy, 1.7), sides=7)
    thatch_roof(8.8, 6.6, 3.35, 2.0)
    box("jade", (4.2, 0.1, 0.5), (0, -3.1, 3.1))
    # Carving bench with the piece being forged
    box("wood", (2.4, 1.1, 0.18), (0, -0.6, 1.0))
    for sx in (-1.0, 1.0):
        box("wood_dark", (0.2, 0.9, 0.9), (sx, -0.6, 0.45))
    cone("gold", 0.36, 0.36, 0.12, (0, -0.6, 1.16), sides=14)
    ball("jade_light", 0.14, (0, -0.6, 1.3))
    box("stone", (0.12, 0.5, 0.1), (0.75, -0.55, 1.15), rotation=(0, 0, 0.5))
    box("wood_dark", (0.6, 0.1, 0.09), (-0.75, -0.7, 1.14), rotation=(0, 0, -0.4))
    # Kiln
    ball("clay", 1.15, (-2.4, 1.3, 0.55), scale=(1, 1, 1.15), detail=2)
    box("dark", (0.85, 0.3, 0.75), (-2.4, 0.2, 0.55), bevel=0.2)
    box("glow", (0.55, 0.1, 0.3), (-2.4, 0.04, 0.38), bevel=0.1)
    cone("clay", 0.32, 0.26, 0.9, (-2.4, 1.5, 2.0), sides=8)
    for z in (0.55, 1.5):
        box("wood", (2.6, 0.55, 0.1), (2.2, 2.3, z))
        for k in range(4):
            vessel(1.25 + k * 0.62, 2.3, z + 0.05, 0.19, ("clay", "sand", "red", "clay")[k])
    for sx in (0.95, 3.45):
        box("wood_dark", (0.12, 0.55, 1.6), (sx, 2.3, 0.8))


def maguey_house():
    box("sand", (7.4, 5.4, 0.3), (0, 0, 0.15), bevel=0.08)
    box("cream", (6.2, 4.2, 2.5), (0, 0.2, 1.55), bevel=0.35)
    box("red", (6.3, 4.3, 0.5), (0, 0.2, 0.55), bevel=0.2)
    box("dark", (1.4, 0.2, 1.9), (0, -1.92, 1.25))
    box("wood", (1.8, 0.3, 0.22), (0, -1.98, 2.3))
    for x in (-2.0, 2.0):
        box("dark", (0.8, 0.14, 0.65), (x, -1.92, 1.6))
        box("jade", (1.0, 0.2, 0.14), (x, -1.98, 2.02))
    start = len(parts)
    thatch_roof(7.6, 5.6, 2.75, 2.4)
    for obj in parts[start:]:
        obj.location.y += 0.2
    for x, size in ((-3.0, 0.45), (-2.25, 0.34), (2.4, 0.4), (3.1, 0.3)):
        vessel(x, -2.4, 0.3, size)
    # Stone pit oven with roasted agave hearts
    for k in range(12):
        a = k * math.tau / 12
        box("stone", (0.6, 0.45, 0.45), (5.6 + math.cos(a) * 1.35, -0.8 + math.sin(a) * 1.35, 0.22), rotation=(0, 0, a + math.pi / 2), bevel=0.12)
    cone("dark", 1.2, 1.2, 0.1, (5.6, -0.8, 0.08), sides=12)
    for x, y, z in ((5.2, -1.1, 0.4), (6.0, -0.9, 0.4), (5.6, -0.3, 0.4), (5.6, -0.8, 0.85)):
        ball("thatch_dark", 0.42, (x, y, z))
        for k in range(6):
            a = k * math.tau / 6
            cone("cacao", 0.08, 0.0, 0.3, (x + math.cos(a) * 0.3, y + math.sin(a) * 0.3, z + 0.28), sides=4, rotation=(math.sin(a) * -0.7, math.cos(a) * 0.7, 0))


def blade(angle, pitch, length, width, color):
    bm = bmesh.new()
    base = [bm.verts.new(p) for p in ((-width / 2, 0, 0), (0, 0, -width * 0.18), (width / 2, 0, 0), (0, 0, width * 0.12))]
    mid = [bm.verts.new(p) for p in ((-width * 0.62, length * 0.45, 0.06), (0, length * 0.45, -width * 0.16), (width * 0.62, length * 0.45, 0.06), (0, length * 0.45, 0.02))]
    tip = bm.verts.new((0, length, length * 0.16))
    for i in range(4):
        bm.faces.new((base[i], base[(i + 1) % 4], mid[(i + 1) % 4], mid[i]))
        bm.faces.new((mid[i], mid[(i + 1) % 4], tip))
    bm.faces.new(tuple(reversed(base)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    add(bm, color, (0, 0, 0.18), (pitch, 0, angle))


def maguey():
    for ring, (count, pitch, length, width) in enumerate(((9, 0.22, 1.5, 0.34), (8, 0.62, 1.4, 0.3), (6, 1.02, 1.2, 0.24))):
        for k in range(count):
            a = k * math.tau / count + ring * 0.35
            blade(a, pitch, length * random.uniform(0.86, 1.1), width, "agave" if (k + ring) % 3 else "agave_dark")
    cone("agave_dark", 0.2, 0.0, 1.0, (0, 0, 0.75), sides=5)


def arch():
    for side in (-1, 1):
        x = side * 3.1
        box("cream", (1.7, 1.7, 0.35), (x, 0, 0.17), bevel=0.08)
        box("red", (1.4, 1.4, 3.4), (x, 0, 2.0), bevel=0.12, taper=0.96)
        box("jade", (1.55, 1.55, 0.22), (x, 0, 3.6), bevel=0.05)
        numerals(x, -0.72, 1.3, 2, 3, 0.45)
        # Corbel vault: each course reaches further in
        for k in range(4):
            inner = 2.45 - k * 0.55
            width = 3.8 - inner
            box("red" if k % 2 == 0 else "red_dark", (width, 1.35, 0.45), (side * (inner + width / 2), 0, 3.93 + k * 0.45), bevel=0.05)
    box("cream", (8.0, 1.6, 0.35), (0, 0, 5.85), bevel=0.08)
    box("red_dark", (7.4, 1.2, 0.6), (0, 0, 6.3), bevel=0.08)
    for k in range(9):
        box("sand" if k % 2 else "jade", (0.34, 0.1, 0.34), (-3.0 + k * 0.75, -0.64, 6.3), rotation=(0, math.pi / 4, 0))
    for k in range(7):
        box("cream", (0.45, 0.6, 0.75 - abs(k - 3) * 0.1), (-2.4 + k * 0.8, 0, 6.95 - abs(k - 3) * 0.05), bevel=0.08, taper=0.65)


def small_temple(masks=False):
    for i in range(3):
        width = 10 - i * 2.0
        box("red" if i % 2 == 0 else "red_dark", (width, width, 0.85), (0, 0, i + 0.42), bevel=0.1, taper=0.95)
        box("cream", (width - 0.15, width - 0.15, 0.17), (0, 0, i + 0.92), bevel=0.04)
    for k in range(12):
        box("sand" if k % 2 else "cream", (2.6, 0.32, 0.25 * (k + 1)), (0, -6.0 + k * 0.3, 0.125 * (k + 1)), bevel=0.02)
    box("red", (4.4, 3.6, 2.4), (0, 0.5, 4.2), bevel=0.12, taper=0.96)
    box("dark", (1.3, 0.2, 1.8), (0, -1.3, 3.9))
    box("jade", (2.0, 0.35, 0.3), (0, -1.35, 4.95), bevel=0.06)
    box("cream", (5.0, 4.2, 0.3), (0, 0.5, 5.55), bevel=0.08)
    for k in range(5):
        box("red_dark", (0.5, 0.5, 0.8), (-1.6 + k * 0.8, 0.5, 6.1), bevel=0.08, taper=0.65)
    if masks:
        for x in (-1.65, 1.65):
            for z in (3.55, 4.47):
                chaac_mask(x, -1.3, z, 0.68)
    else:
        greca(-2.1, -0.8, -1.32, 3.4, 0.14)
        greca(0.8, 2.1, -1.32, 3.4, 0.14)


def masked_temple():
    small_temple(masks=True)


def platform_house():
    box("cream", (9, 7, 0.25), (0, 0, 0.12), bevel=0.06)
    box("sand", (8.4, 6.4, 0.75), (0, 0, 0.6), bevel=0.12, taper=0.95)
    for k in range(3):
        box("cream", (2.4, 0.4, 0.25 * (k + 1)), (0, -4.1 + k * 0.4, 0.125 * (k + 1)), bevel=0.02)
    box("red", (6.0, 3.8, 2.2), (0, 0.4, 2.05), bevel=0.2)
    box("cream", (6.1, 3.9, 0.45), (0, 0.4, 1.2), bevel=0.15)
    box("dark", (1.3, 0.2, 1.7), (0, -1.5, 1.85))
    for x in (-2.0, 2.0):
        box("jade", (0.9, 0.2, 0.7), (x, -1.52, 2.2))
    start = len(parts)
    thatch_roof(7.2, 5.0, 3.15, 1.9)
    for obj in parts[start:]:
        obj.location.y += 0.4
    vessel(-3.2, -2.2, 0.98, 0.34)
    vessel(3.2, -2.1, 0.98, 0.28, "sand")


def court_ring(x, z, outer=0.78, inner=0.27, half=0.17):
    """Goal ring as at the great courts: a thick carved disc standing out from the side wall,
    square to it, so the hole faces along the court. Two feathered serpents on each face."""
    bm = bmesh.new()
    profile = ((inner, -half), (outer - 0.06, -half), (outer, -half + 0.06), (outer, half - 0.06), (outer - 0.06, half), (inner, half))
    loops = []
    for i in range(24):
        a = i * math.tau / 24
        loops.append([bm.verts.new((x + r * math.cos(a), y, z + r * math.sin(a))) for r, y in profile])
    for i in range(24):
        for k in range(len(profile)):
            n = (k + 1) % len(profile)
            bm.faces.new((loops[i][k], loops[(i + 1) % 24][k], loops[(i + 1) % 24][n], loops[i][n]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    add(bm, "cream")
    for face in (-1, 1):
        torus("cream", inner + 0.05, 0.05, (x, face * half, z), rotation=(math.pi / 2, 0, 0))
        for start in (0.0, math.pi):
            path, radii = [], []
            for k in range(19):
                a = start + k / 18 * math.pi * 1.08
                r = 0.53 + 0.1 * math.sin(k / 18 * math.tau * 2)
                path.append(Vector((x + r * math.cos(a), face * (half + 0.015), z + r * math.sin(a))))
                radii.append(0.075 - 0.045 * k / 18)
            sweep("stone", path, radii, (0, 1, 0), joint=2, sides=4)
            head = path[0]
            box("stone", (0.2, 0.09, 0.2), (head.x, head.y, head.z), rotation=(0, -start, 0), bevel=0.04)
        for k in range(8):
            a = (k + 0.5) * math.tau / 8
            r = 0.67 if k % 2 else 0.41
            cone("cream", 0.055, 0.04, 0.08, (x + r * math.cos(a), face * (half + 0.02), z + r * math.sin(a)), sides=8, rotation=(math.pi / 2, 0, 0))


def ball_court():
    box("sand", (5.0, 17, 0.1), (0, 0, 0.05))
    for side in (-1, 1):
        box("red", (2.6, 14, 1.4), (side * 5.0, 0, 0.7), bevel=0.1)
        box("cream", (2.8, 14.2, 0.22), (side * 5.0, 0, 1.51), bevel=0.05)
        # Sloped playing bench
        box("cream", (2.0, 14, 0.18), (side * 3.0, 0, 0.55), rotation=(0, -side * 0.55, 0), bevel=0.02)
        box("red_dark", (1.6, 14, 2.0), (side * 5.5, 0, 2.6), bevel=0.1, taper=0.92)
        box("cream", (1.8, 14.2, 0.25), (side * 5.5, 0, 3.72), bevel=0.06)
        # One ring on each wall, each over its own half of the court.
        start = len(parts)
        court_ring(side * 3.92, 2.75)
        # Tenon that holds the ring in the wall
        box("stone", (0.28, 0.36, 0.55), (side * 4.73, 0, 2.75), bevel=0.06)
        for obj in parts[start:]:
            obj.location.y += side * 3.5
    cone("cream", 0.9, 0.9, 0.08, (0, 0, 0.13), sides=12)
    ball("dark", 0.28, (0.6, -1.2, 0.38), detail=2)


def wall():
    box("cream", (7.0, 0.8, 0.22), (0, 0, 0.11), bevel=0.05)
    box("red", (6.8, 0.55, 1.2), (0, 0, 0.82), bevel=0.08)
    box("cream", (7.0, 0.75, 0.2), (0, 0, 1.52), bevel=0.05)
    for k in range(7):
        box("jade" if k % 2 else "sand", (0.42, 0.62, 0.42), (-2.7 + k * 0.9, 0, 0.85), bevel=0.05)
    for k in range(6):
        box("red_dark", (0.5, 0.45, 0.42), (-2.5 + k, 0, 1.82), bevel=0.06, taper=0.6)
    for y in (-0.34, 0.34):
        greca(-3.3, 3.3, y, 1.22, 0.11, "gold")


def scatter(k, salt):
    """Repeatable pseudo-random number between 0 and 1."""
    return (math.sin(k * 127.1 + salt * 311.7) * 43758.5453) % 1.0


def courses(x0, x1, depth, height, salt):
    """Rough limestone blocks over both faces of a wall that runs along x."""
    k = 0
    for row in range(int((height - 0.4) / 0.55)):
        x = x0 + scatter(row, salt) * 0.3
        while x < x1 - 0.35:
            width = min(0.55 + scatter(k, salt + 1) * 0.75, x1 - x)
            for side in (-1, 1):
                k += 1
                box(("sand", "cream", "stone")[int(scatter(k, salt + 2) * 3)],
                    (width - 0.06, 0.16 + scatter(k, salt + 3) * 0.1, 0.49),
                    (x + width / 2, side * depth / 2, 0.66 + row * 0.55), bevel=0.07, segments=1)
            x += width


def coping(x0, x1, depth, height, salt):
    box("cream", (x1 - x0, depth + 0.3, 0.22), ((x0 + x1) / 2, 0, height + 0.11), bevel=0.05, segments=1)
    for k in range(int((x1 - x0) / 0.9)):
        # Some capstones have fallen
        if scatter(k, salt + 4) < 0.3:
            continue
        tall = 0.16 + scatter(k, salt + 5) * 0.34
        box("sand" if k % 2 else "stone", (0.72, depth * 0.8, tall), (x0 + 0.5 + k * 0.9, 0, height + 0.22 + tall / 2),
            bevel=0.08, segments=1)


def rampart():
    """Eight meters of the city wall."""
    box("stone", (8.0, 1.8, 0.4), (0, 0, 0.2), bevel=0.06, segments=1)
    box("sand", (8.0, 1.4, 3.0), (0, 0, 1.9), bevel=0.04, segments=1)
    courses(-4, 4, 1.42, 3.4, 1)
    coping(-4, 4, 1.6, 3.4, 1)


def wall_gate():
    """Narrow corbelled gate, closed long ago by its own fallen stones."""
    for side in (-1, 1):
        low, high = sorted((side * 1.3, side * 4.0))
        box("stone", (2.7, 2.2, 0.4), (side * 2.65, 0, 0.2), bevel=0.06, segments=1)
        box("sand", (2.7, 1.8, 3.6), (side * 2.65, 0, 2.2), bevel=0.06, segments=1)
        courses(low, high, 1.82, 3.9, 3 + side)
        # Each course of the vault reaches further in
        for k in range(3):
            inner = 1.3 - (k + 1) * 0.34
            box("cream" if k % 2 else "sand", (4.0 - inner, 1.8, 0.4), (side * (inner + (4.0 - inner) / 2), 0, 2.8 + k * 0.4),
                bevel=0.05, segments=1)
    box("stone", (0.9, 1.9, 0.35), (0, 0, 4.05), bevel=0.06, segments=1)
    coping(-4, 4, 2.0, 4.2, 7)
    for k in range(34):
        level = int(k / 8)
        size = 0.42 + scatter(k, 9) * 0.45
        box(("sand", "cream", "stone")[k % 3], (size, size * 0.9, size * 0.75),
            ((scatter(k, 11) - 0.5) * (2.5 - level * 0.45), (scatter(k, 12) - 0.5) * 1.3, 0.25 + level * 0.46),
            rotation=(scatter(k, 13) * 0.6, scatter(k, 14) * 0.6, scatter(k, 15) * 3), bevel=0.09, segments=1)


def watchtower():
    """Lookout room on the corner of the wall."""
    box("stone", (6.0, 6.0, 0.45), (0, 0, 0.22), bevel=0.08, segments=1)
    box("sand", (5.4, 5.4, 3.6), (0, 0, 2.25), bevel=0.14, segments=1, taper=0.95)
    for k in range(4):
        box("cream" if k % 2 else "stone", (5.55 - k * 0.05, 5.55 - k * 0.05, 0.14), (0, 0, 0.9 + k * 0.85), bevel=0.03, segments=1)
    box("cream", (5.7, 5.7, 0.25), (0, 0, 4.15), bevel=0.06, segments=1)
    box("sand", (3.4, 3.4, 2.0), (0, 0, 5.25), bevel=0.1, segments=1)
    for turn in range(4):
        angle = turn * math.pi / 2
        box("dark", (0.85, 0.16, 1.35), (math.sin(angle) * 1.68, -math.cos(angle) * 1.68, 5.05), rotation=(0, 0, angle))
    box("cream", (4.0, 4.0, 0.25), (0, 0, 6.35), bevel=0.06, segments=1)
    box("stone", (2.6, 2.6, 0.45), (0, 0, 6.68), bevel=0.1, segments=1, taper=0.8)


scene = bpy.data.scenes.get("gm_home") or bpy.data.scenes.new("gm_home")
bpy.context.window.scene = scene
for old in list(scene.collection.objects):
    bpy.data.objects.remove(old)
# Drop leftovers from earlier runs so exported names stay stable
for mesh in [m for m in bpy.data.meshes if not m.users and m.name.split(".")[0] in ("piramide", "palacio", "mercado", "taller", "casa_maguey", "estela", "brasero", "maguey", "arco", "templo_menor", "casa", "juego_pelota", "muro", "chacmool", "serpiente", "observatorio", "letrero", "portal", "mostrador", "estela_fecha", "templo_mascaras", "muralla", "puerta_muralla", "atalaya", "preview_ground")]:
    bpy.data.meshes.remove(mesh)

made = {}
for name, builder, offset in (
    ("piramide", pyramid, -30), ("palacio", palace, -6), ("mercado", market, 14), ("taller", workshop, 29),
    ("casa_maguey", maguey_house, 40), ("estela", stela, 51), ("brasero", brazier, 55), ("maguey", maguey, 58),
    ("arco", arch, 66), ("templo_menor", small_temple, 79), ("casa", platform_house, 91), ("juego_pelota", ball_court, 105), ("muro", wall, 117),
    ("chacmool", chacmool, 126), ("serpiente", serpent, 130), ("observatorio", observatory, 140), ("letrero", signpost, 150), ("portal", portal, 170), ("mostrador", bottle_table, 190), ("estela_fecha", date_stela, 198), ("templo_mascaras", masked_temple, 214), ("muralla", rampart, 232), ("puerta_muralla", wall_gate, 244), ("atalaya", watchtower, 256),
):
    builder()
    model = finish(name, offset)
    made[name] = {"size": [round(v, 2) for v in model.dimensions], "kb": os.path.getsize(os.path.join(OUT, name + ".glb")) // 1024, "tris": sum(len(p.vertices) - 2 for p in model.data.polygons)}
great_coin()

# Preview lighting and camera
sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
sun.data.energy = 3.2
sun.rotation_euler = (math.radians(50), 0, math.radians(-30))
scene.collection.objects.link(sun)
world = scene.world or bpy.data.worlds.new("gm_sky")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.35, 0.55, 0.7, 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.7
bm = bmesh.new()
bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=90)
mesh = bpy.data.meshes.new("preview_ground")
bm.to_mesh(mesh)
bm.free()
mesh.materials.append(material("sand"))
ground = bpy.data.objects.new("preview_ground", mesh)
ground.location.z = -0.02
scene.collection.objects.link(ground)
camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
scene.collection.objects.link(camera)
scene.camera = camera
camera.location = (44, -120, 52)
camera.rotation_euler = (Vector((44, 0, 2)) - camera.location).to_track_quat("-Z", "Y").to_euler()
camera.data.lens = 36
scene.render.resolution_x, scene.render.resolution_y = 1800, 800
for area in bpy.context.screen.areas:
    if area.type == "VIEW_3D":
        area.spaces.active.shading.type = "MATERIAL"
        area.spaces.active.region_3d.view_perspective = "CAMERA"
result = made
