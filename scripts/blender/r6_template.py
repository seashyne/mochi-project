"""Clothing template UV layout for the Mochi R6 body.

Mirrored from mochi/src/engine/avatar/clothingTemplate.ts so creator-painted
shirts and pants line up with the exported Blender body. Kept in a sibling
module so the generator stays under the repository's 300-line ceiling.
"""

# Engine (x, y-up, z-front) maps to Blender (x, -y-front, z-up).
SIZES = {
    'head': (0.55, 0.55, 0.55), 'torso': (0.85, 0.5, 0.95),
    'leftArm': (0.35, 0.35, 0.85), 'rightArm': (0.35, 0.35, 0.85),
    'leftLeg': (0.38, 0.38, 0.9), 'rightLeg': (0.38, 0.38, 0.9)
}

GAP, GROUP_GAP = 0.06, 0.26
ROWS = {
    'shirt': [
        [('torso', 0), GAP, ('torso', 4), GAP, ('torso', 1), GAP, ('torso', 5)],
        [('leftArm', 1), GAP, ('leftArm', 4), GAP, ('leftArm', 0), GAP, ('leftArm', 5), GROUP_GAP,
         ('rightArm', 0), GAP, ('rightArm', 4), GAP, ('rightArm', 1), GAP, ('rightArm', 5)],
        [('leftArm', 2), GAP, ('leftArm', 3), GAP, ('rightArm', 2), GAP, ('rightArm', 3), GROUP_GAP,
         ('torso', 2), GAP, ('torso', 3)]
    ],
    'pants': [
        [('leftLeg', 1), GAP, ('leftLeg', 4), GAP, ('leftLeg', 0), GAP, ('leftLeg', 5), GROUP_GAP,
         ('rightLeg', 0), GAP, ('rightLeg', 4), GAP, ('rightLeg', 1), GAP, ('rightLeg', 5)],
        [('leftLeg', 2), GAP, ('leftLeg', 3), GAP, ('rightLeg', 2), GAP, ('rightLeg', 3)]
    ]
}


def face_size(part, face):
    w, d, h = SIZES[part]
    return (d, h) if face < 2 else ((w, d) if face < 4 else (w, h))


def build_layout():
    """Returns {(slot, part, face): (u0, v0, u1, v1)} in unit UV space."""
    regions = {}
    for slot, rows in ROWS.items():
        widths = [sum(item if isinstance(item, float) else face_size(item[0], item[1])[0] for item in row) for row in rows]
        heights = [max(face_size(item[0], item[1])[1] for item in row if isinstance(item, tuple)) for row in rows]
        scale = min(1 / max(widths), 1 / (sum(heights) + GAP * (len(rows) - 1)))
        ox = (1 - max(widths) * scale) / 2
        oy = (1 - (sum(heights) + GAP * (len(rows) - 1)) * scale) / 2
        y = oy
        for row, row_w, row_h in zip(rows, widths, heights):
            x = ox + (max(widths) - row_w) * scale / 2
            for item in row:
                if isinstance(item, float):
                    x += item * scale
                    continue
                part, face = item
                fw, fh = face_size(part, face)
                v1 = 1 - y
                regions[(slot, part, face)] = (x, v1 - fh * scale, x + fw * scale, v1)
                x += fw * scale
            y += (row_h + GAP) * scale
    return regions


def face_from_normal(normal):
    """Engine face order: +x, -x, +y(up), -y, +z(front), -z."""
    x, y, z = abs(normal.x), abs(normal.y), abs(normal.z)
    if x >= y and x >= z:
        return 0 if normal.x > 0 else 1
    if z >= y:
        return 2 if normal.z > 0 else 3
    return 4 if normal.y < 0 else 5  # Blender -Y is the engine front (+Z)


def face_uv(face, x, y, z, w, d, h):
    """Face-local (u, v), upright and unmirrored when viewed from outside."""
    if face == 0:
        return (y / d + 0.5, z / h + 0.5)
    if face == 1:
        return (0.5 - y / d, z / h + 0.5)
    if face == 4:
        return (x / w + 0.5, z / h + 0.5)
    if face == 5:
        return (0.5 - x / w, z / h + 0.5)
    if face == 2:
        return (x / w + 0.5, y / d + 0.5)
    return (x / w + 0.5, 0.5 - y / d)


def apply_template_uv(ob, part, regions):
    """Bake the numbered clothing template into the cube before bevelling."""
    if part not in ('torso', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'):
        return
    slot = 'shirt' if part in ('torso', 'leftArm', 'rightArm') else 'pants'
    w, d, h = SIZES[part]
    uv = ob.data.uv_layers.active.data
    for poly in ob.data.polygons:
        face = face_from_normal(poly.normal)
        u0, v0, u1, v1 = regions[(slot, part, face)]
        for index in poly.loop_indices:
            x, y, z = ob.data.vertices[ob.data.loops[index].vertex_index].co
            fu, fv = face_uv(face, x, y, z, w, d, h)
            uv[index].uv = (u0 + fu * (u1 - u0), v0 + fv * (v1 - v0))
