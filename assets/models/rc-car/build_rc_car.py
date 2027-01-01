from __future__ import annotations

from array import array
from collections.abc import Sequence
from math import cos, pi, sin, tau
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import cast

import bmesh
import bpy
from bpy.types import Material, Node, NodeSocketColor, NodeSocketFloat, Object, Scene
from mathutils import Vector

OUT = Path(__file__).resolve().parent
REFERENCE = OUT.parents[2] / "local-docs/references/rc-car.png"
ORANGE, TYRE, TRIM, GLASS, METAL, BLUE, RED, LED = range(8)
X, Y, Z = range(3)
HUB_DROP = 142
BODY_LIFT = 30
SIDES = (-1, 1)
AXLES = (230, -190)
Point = tuple[float, float, float]
Pair = tuple[float, float]
Profile = Sequence[Pair]
PALETTE = (
    ("Tangerine enamel", 0xFD5900, 0.33, 0.18),
    ("Tyre rubber", 0x18171B, 0.57, 0.0),
    ("Graphite", 0x302F33, 0.43, 0.27),
    ("Smoke", 0x37353D, 0.34, 0.48),
    ("Machined aluminium", 0xD6DBE5, 0.27, 0.7),
    ("Anodised cobalt", 0x0080EA, 0.23, 0.56),
    ("Ruby lens", 0xB4040A, 0.22, 0.2),
    ("Ice white LED", 0xF5F7FF, 0.24, 0.13),
)


def material(name: str, rgb: int, roughness: float, metallic: float) -> Material:
    mat = bpy.data.materials.new(name)
    color = tuple(((rgb >> shift & 255) / 255) ** 2.2 for shift in (16, 8, 0))
    rgba = (color[0], color[1], color[2], 1.0)
    mat.diffuse_color = rgba
    mat.roughness = roughness
    mat.metallic = metallic
    tree = mat.node_tree
    assert tree is not None
    shader: Node = tree.nodes["Principled BSDF"]
    cast(NodeSocketColor, shader.inputs["Base Color"]).default_value = rgba
    cast(NodeSocketFloat, shader.inputs["Roughness"]).default_value = roughness
    cast(NodeSocketFloat, shader.inputs["Metallic"]).default_value = metallic
    return mat


def xyz(axis: int, d: float, u: float, v: float) -> Point:
    if axis == X:
        return d, u, v
    if axis == Y:
        return u, d, v
    return u, v, d


def corners(u: float, v: float, width: float, height: float, cut: float) -> list[Pair]:
    l, r = u - width / 2, u + width / 2
    b, t = v - height / 2, v + height / 2
    if not cut:
        return [(l, b), (r, b), (r, t), (l, t)]
    return [(l + cut, b), (r - cut, b), (r, b + cut), (r, t - cut),
            (r - cut, t), (l + cut, t), (l, t - cut), (l, b + cut)]


def inset(p: Profile, amount: float) -> list[Pair]:
    area = sum(x * p[i - 1][1] - y * p[i - 1][0] for i, (x, y) in enumerate(p))
    result: list[Pair] = []
    for i, pt in enumerate(p):
        a = (Vector(pt) - Vector(p[i - 1])).normalized()
        b = (Vector(p[(i + 1) % len(p)]) - Vector(pt)).normalized()
        d = amount * (-1 if area > 0 else 1) / max(0.25, 1 + a.dot(b))
        result.append((pt[0] - (a.y + b.y) * d, pt[1] + (a.x + b.x) * d))
    return result


class Model:
    def __init__(self) -> None:
        self.verts: list[Point] = []
        self.faces: list[tuple[int, ...]] = []
        self.colors: list[int] = []

    def loft(self, mat: int, rings: Sequence[Sequence[Point]], loop: bool = False, caps: bool = True) -> None:
        base = len(self.verts)
        n = len(rings[0])
        for ring in rings:
            assert len(ring) == n
            self.verts.extend(ring)
        count = len(self.faces)
        for i in range(len(rings) if loop else len(rings) - 1):
            a = base + i * n
            b = base + (i + 1) % len(rings) * n
            for j in range(n):
                k = (j + 1) % n
                self.faces.append((a + j, a + k, b + k, b + j))
        if not loop and caps:
            self.faces.extend((tuple(range(base, base + n)), tuple(range(len(self.verts) - n, len(self.verts)))))
        self.colors.extend([mat] * (len(self.faces) - count))

    def panel(self, mat: int, axis: int, start: float, end: float, p: Profile, bevel: float = 0) -> None:
        rings = [[xyz(axis, start, u, v) for u, v in p]]
        if bevel:
            d = bevel if end > start else -bevel
            rings.append([xyz(axis, end - d, u, v) for u, v in p])
            p = inset(p, bevel)
        rings.append([xyz(axis, end, u, v) for u, v in p])
        self.loft(mat, rings)

    def box(self, mat: int, pos: Point, size: Point, cut: float = 0, axis: int = Z, bevel: float = 0) -> None:
        u, v = ((Y, Z), (X, Z), (X, Y))[axis]
        self.panel(mat, axis, pos[axis] - size[axis] / 2, pos[axis] + size[axis] / 2,
                   corners(pos[u], pos[v], size[u], size[v], cut), bevel)

    def pipe(self, mat: int, path: Sequence[Point], radius: float, n: int = 8) -> None:
        rings: list[list[Point]] = []
        points = [Vector(p) for p in path]
        tangent = (points[1] - points[0]).normalized()
        side = tangent.orthogonal().normalized()
        for i, point in enumerate(points):
            a = (point - points[max(0, i - 1)]).normalized()
            b = (points[min(len(points) - 1, i + 1)] - point).normalized()
            direction = (a + b).normalized()
            side = tangent.rotation_difference(direction) @ side
            up = cast(Vector, direction.cross(side))
            tangent = direction
            ring: list[Point] = []
            for j in range(n):
                angle = tau * j / n
                v = point + radius * (side * cos(angle) + up * sin(angle))
                ring.append((v.x, v.y, v.z))
            rings.append(ring)
        self.loft(mat, rings)

    def finish(self, name: str, pos: Point, palette: Sequence[Material]) -> int:
        mesh = bpy.data.meshes.new(name)
        indices = sorted(set(self.colors))
        for index in indices:
            mesh.materials.append(palette[index])
        mesh.from_pydata([(x / 1000, y / 1000, z / 1000) for x, y, z in self.verts], [], self.faces)
        for poly, color in zip(mesh.polygons, self.colors, strict=True):
            poly.material_index = indices.index(color)
            poly.use_smooth = True
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        for edge in bm.edges:
            edge.smooth = edge.calc_face_angle(0.0) < 0.58
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        link(obj)
        obj.location = Vector(pos) / 1000
        count = len(mesh.loop_triangles)
        print(name, count, pos)
        return count


def link(obj: Object) -> None:
    collection = bpy.context.collection
    assert collection is not None
    collection.objects.link(obj)


def wheel(s: int) -> Model:
    m = Model()

    def turn(mat: int, path: Profile, n: int = 32) -> None:
        m.loft(mat, [[(r * cos(tau * i / n), s * y, r * sin(tau * i / n)) for i in range(n)]
                     for r, y in path], True)

    turn(TYRE, [(41, -38), (51, -45.8), (59, -43.2), (65, -37), (69, -28), (71, -4),
                (71, 4), (69, 28), (65, 37), (59, 43.2), (51, 45.8), (41, 38)], 40)
    turn(TRIM, [(30, -37), (43, -37), (44, 39), (31, 39)], 32)
    turn(ORANGE, [(31, 38), (44, 38), (44, 43), (42.5, 44.5), (32.5, 44.5), (31, 43)])
    turn(TYRE, [(12, 7), (32, 7), (32, 9), (12, 9)], 24)
    for i in range(14):
        for flank in SIDES:
            rings: list[list[Point]] = []
            for y, offset, radius, width in ((0.55, -11, 80, 14), (22, 5, 79.5, 16),
                                             (34, 11, 76, 17), (44.0, 12, 63, 15)):
                ring: list[Point] = []
                for along, r in ((-width / 2, radius - (8 if y > 40 else 14)), (-width / 2, radius - 1.5),
                                 (1.5 - width / 2, radius), (width / 2 - 1.5, radius),
                                 (width / 2, radius - 1.5), (width / 2, radius - (8 if y > 40 else 14))):
                    angle = (i + 0.3) * tau / 14 + (offset + along) / 80
                    ring.append((r * cos(angle), y * flank, r * sin(angle)))
                rings.append(ring)
            m.loft(TYRE, rings)
    for i in range(12):
        a = tau * i / 12
        x, z = 37.5 * cos(a), 37.5 * sin(a)
        m.pipe(METAL, [(x, s * 43, z), (x, s * 45.2, z)], 2.3, 6)
        m.pipe(TRIM, [(x, s * 44.5, z), (x, s * 45.3, z)], 1.1, 5)
        if i % 2:
            spoke = [(r * cos(a) - b * sin(a), r * sin(a) + b * cos(a))
                     for r, b in ((10, -5), (32, -4.5), (32, 4.5), (16, 3.5), (10, 5))]
            m.panel(TRIM, Y, s * 28, s * 39, spoke, 1.2)
    m.pipe(METAL, [(0, -s * 102, 0), (0, -s * 49, 0)], 9)
    m.pipe(TRIM, [(0, -s * 51, 0), (0, s * 41, 0)], 15, 20)
    m.pipe(TYRE, [(0, s * 40, 0), (0, s * 43, 0)], 12.5, 20)
    m.pipe(TRIM, [(0, s * 42, 0), (0, s * 45, 0)], 9, 16)
    m.pipe(TYRE, [(0, s * 44.8, 0), (0, s * 45.1, 0)], 8, 16)
    m.pipe(TRIM, [(0, s * 45, 0), (0, s * 45.6, 0)], 7, 16)
    return m


def shell(m: Model) -> None:
    outline = [(-218, 110), (-213, 147), (-204, 154), (-43, 154), (126, 149),
               (236, 140), (248, 132), (248, 110), (227, 110), (164, 117), (127, 83),
               (122, 78), (-79, 78), (-125, 117), (-190, 110)]
    m.panel(ORANGE, Y, -91, 91, outline)
    m.panel(TYRE, Y, -43, 43, [(-213, 118), (241, 118), (241, 90), (148, 87),
                                (139, 80), (-112, 80), (-213, 94)])
    for s in SIDES:
        def side(mat: int, p: Profile, y: float, thickness: float = 1, bevel: float = 0) -> None:
            m.panel(mat, Y, s * (y - thickness), s * y, p, bevel)

        side(ORANGE, outline, 96, 7, 3)
        side(TRIM, [(-83, 78), (124, 78), (134, 96), (-94, 96)], 99, 18, 2)
        side(TYRE, [(-66, 79), (109, 79), (102, 87), (-61, 87)], 99.3)
        side(TRIM, [(-126, 124), (48, 108), (66, 94), (-93, 94)], 96.6)
        side(TRIM, [(-59, 147), (29, 144), (44, 131), (94, 125), (116, 105),
                    (136, 101), (130, 96), (71, 103), (56, 117), (6, 123), (-9, 137), (-51, 140)], 96.7)
        side(TYRE, [(-41, 154), (-40, 154), (-37, 78), (-38, 78)], 97)
        side(TYRE, corners(-5, 139, 26, 7, 1.5), 99, 3)
        side(TRIM, corners(-5, 140, 24, 5, 1), 101, 3, 0.8)
        side(TYRE, [(124, 138), (150, 137), (133, 116), (122, 116), (120, 132)], 97.4, 2)
        for k in range(3):
            side(TRIM, [(124, 122 + k * 5), (130 + k * 4, 122 + k * 5),
                        (132 + k * 4, 124 + k * 5), (124, 124 + k * 5)], 98, 1)
        for x, sign, length in ((-190, 1, 5), (230, -1, -8)):
            def arch(mat: int, profile: Profile, width: float, depth: float, bevel: float) -> None:
                side(mat, [(x + sign * (d + max(0, d - 14) * 0.35), h + 5) for d, h in profile], width, depth, bevel)

            arch(ORANGE, [(-length, 115), (-length + 9, 141), (41, 140), (55, 136), (90, 91),
                          (89, 84), (77, 84), (44, 115)], 102, 22, 3)
            arch(TRIM, [(-length - 4, 109), (-length + 9, 135), (38, 135), (51, 130), (87, 91),
                        (87, 78), (71, 78), (44, 109), (36, 112)], 111, 32, 3)
            arch(TYRE, [(-length - 4, 106), (39, 109), (45, 106), (72, 76),
                        (77, 78), (44, 115), (-length, 113)], 109, 29, 1)
            arch(TRIM, [(21, 124), (22, 135), (37, 135), (36, 124)], 112, 3, 0.8)
        side(TYRE, [(219, 136), (248, 135), (248, 113), (231, 114)], 99, 6)
        side(LED, [(222, 134), (247, 133), (247, 117), (232, 117)], 99.5, 2)
        side(TRIM, [(227, 131), (246, 131), (246, 120), (233, 120)], 100, 1)
        side(METAL, corners(239, 125, 7, 7, 2), 100.5)
        side(TYRE, corners(-208, 126.5, 21, 31, 3), 97.5, 5)
        side(RED, corners(-208, 126.5, 18, 28, 3), 98, 6, 1.5)
        side(METAL, corners(-209, 126, 15, 3, 0.5), 98.4)
    m.loft(ORANGE, [[(x, y, z) for x, y in corners(cx, 0, length, width, cut)]
                    for z, cx, length, width, cut in ((145, 45, 178, 186, 9), (154, 44, 174, 182, 9),
                                                       (211, 16, 104, 151, 8), (217, 14, 96, 144, 9),
                                                       (220, 14, 87, 135, 9))])
    for s in SIDES:
        def pane(mat: int, p: Profile, lift: float) -> None:
            m.loft(mat, [[(x, s * (91 - (z - 154) * 15.5 / 57 + d), z) for x, z in p]
                         for d in (lift - 2, lift)])

        window = [(-26, 160), (109, 158), (111, 161), (61, 207), (56, 209), (-19, 209), (-22, 206)]
        pane(TYRE, window, 1)
        pane(GLASS, inset(window, 2.8), 1.6)
        pane(TYRE, [(-10, 160), (-7, 160), (-3, 208), (-6, 208)], 2.2)
        pane(TRIM, [(-6, 162), (-5, 180), (-2, 184), (6, 184), (9, 181),
                    (11, 168), (18, 167), (23, 162)], 2.1)
        pane(TYRE, [(71, 159), (83, 177), (88, 177), (102, 159)], 2.5)
        m.panel(TRIM, Y, 91 * s, 95 * s, [(78, 159), (86, 175), (91, 174), (103, 158)])
        m.pipe(TRIM, [(98, s * 88, 161), (98, s * 109, 164)], 5)
        m.panel(TRIM, X, 91, 105, corners(s * 106, 170, 26, 21, 3), 2)
        m.panel(GLASS, X, 92, 90, corners(s * 106, 170, 22, 17, 2), 0.8)
    for front in (True, False):
        def glass(mat: int, p: Profile, lift: float) -> None:
            def plane(h: float, d: float) -> float:
                return 131 - (h - 154) * 63 / 57 + d if front else -43 + (h - 154) * 7 / 57 - d

            m.loft(mat, [[(plane(z, offset), y, z) for y, z in p] for offset in (lift - 2, lift)])

        windscreen = [(-74, 157), (74, 157), (64, 207), (60, 209), (-60, 209), (-64, 207)]
        glass(TYRE, windscreen, 1)
        glass(GLASS, inset(windscreen, 3), 1.6)
        for s in SIDES:
            glass(TRIM, corners(39 * s, 170, 27, 21, 3), 2)
            glass(TRIM, corners(39 * s, 161, 41, 5, 2), 2.2)
        if front:
            glass(TRIM, corners(0, 203, 20, 5, 1), 2.2)
    for s in SIDES:
        m.pipe(ORANGE, [(-31, s * 90, 155), (-25, s * 76, 208), (-20, s * 75, 213),
                        (56, s * 75, 213), (63, s * 76, 210), (121, s * 91, 156)], 2.4)
    for y in (-45, -15, 15, 45):
        m.box(ORANGE, (15, y, 220.5), (71, 8, 3), 2, Z, 1.2)
    for y in (-32, 0, 32):
        m.box(ORANGE, (55, y, 220), (13, 14, 5), 2, Z, 1.3)
    hood = [(128, -60), (215, -47), (231, -41), (231, 41), (215, 47), (128, 60)]
    m.panel(ORANGE, Z, 137, 151, hood, 4)
    m.panel(TRIM, Z, 150, 156, [(140, -46), (221, -34), (221, 34), (140, 46)], 1.5)
    for s in SIDES:
        m.panel(TYRE, Z, 155, 157, [(156, s * 34), (213, s * 29), (213, s * 12), (156, s * 15)])
        m.panel(TRIM, Z, 156, 160, [(163, s * 32), (212, s * 28), (212, s * 15), (163, s * 18)], 1.3)
        m.loft(ORANGE, [[(x, s * y, z) for y, z in
                         [(41, 137), (53, h), (81, h - 2), (89, 139)]]
                        for x, h in ((132, 152), (214, 149), (240, 143))])
        m.panel(TYRE, Z, 139, 152, [(151, s * 83), (198, s * 82), (211, s * 62), (157, s * 66)], 1)
        for i in range(3):
            m.panel(TRIM, Z, 151, 154, [(157 + 14 * i, s * 81), (161 + 14 * i, s * 81),
                                        (169 + 14 * i, s * 66), (165 + 14 * i, s * 66)])


def bed(m: Model) -> None:
    m.box(TYRE, (-131, 0, 153), (170, 162, 5), 8)
    for i in range(-4, 5):
        m.box(TRIM, (-130, i * 15, 155), (148, 12.5, 4), 1, Z, 0.7)
    for s in SIDES:
        m.box(TRIM, (-130, s * 76, 158), (166, 14, 11), 4, Z, 2)
        m.box(TYRE, (-180, s * 52, 158), (22, 13, 3), 2)
        m.box(TRIM, (-180, s * 52, 160), (15, 8, 3), 1)
        m.pipe(TRIM, [(-164, s * 73, 158), (-148, s * 73, 178), (-142, s * 71, 184),
                      (-97, s * 56, 206), (-90, s * 54, 208), (-51, s * 53, 208)], 6, 10)
        m.pipe(TRIM, [(-109, s * 58, 157), (-104, s * 58, 201)], 5.5)
    m.box(TRIM, (-207, 0, 158), (15, 148, 12), 3, Z, 2)
    m.panel(TRIM, X, -57, -30, [(-52, 216), (-45, 229), (45, 229), (52, 216)], 2)
    for x, y, h in ((-106, 59, 183), (-56, 57, 198)):
        m.pipe(TRIM, [(x, -y, h), (x, y, h)], 5.5)
    m.pipe(TRIM, [(-65 + (h - 157) * 0.235, s * y, h) for s in SIDES for y, h in
                  ([(71, 157), (53, 218), (48, 223), (42, 224)] if s < 0 else
                   [(42, 224), (48, 223), (53, 218), (71, 157)])], 7, 12)
    m.panel(TRIM, X, -59, -30, [(-60, 216), (-53, 231), (53, 231), (60, 216)], 2)
    for s in SIDES:
        m.box(TRIM, (-45, s * 29, 227), (28, 21, 14), 3, Y, 1.3)


def fascia(m: Model) -> None:
    seam: list[Pair] = [(-96, 110), (-82, 110), (-57, 89), (57, 89), (82, 110), (96, 110)]
    m.panel(ORANGE, X, 227, 249, seam + [(96, 134), (87, 142.5), (-87, 142.5), (-96, 134)], 2)
    grille = [(-60, 117), (-51, 135), (51, 135), (60, 117), (50, 100), (-50, 100)]
    m.panel(TRIM, X, 248, 253, grille, 2.5)
    m.panel(TYRE, X, 252, 253.2, inset(grille, 4))
    for row in range(-2, 3):
        for col in range(-4, 5):
            y, z = 10.6 * col + (row % 2) * 5.3, 117.5 + 5.25 * row
            if abs(y) > 46 - 3 * abs(row):
                continue
            m.loft(TRIM, [[(x, y + w * cos(i * tau / 6), z + h * sin(i * tau / 6))
                           for i in range(6)] for x, w, h in
                          ((255, 6.12, 3.5), (255, 5.0, 2.7), (253, 5.0, 2.7))], caps=False)
    m.panel(ORANGE, X, -203, -220, seam + [(96, 146.5), (90, 152.5), (-90, 152.5), (-96, 146.5)], 2)
    m.panel(TRIM, X, -219, -222, corners(0, 135, 29, 11, 2), 1)
    m.box(TYRE, (-222.4, 0, 135), (1, 21, 4))
    m.box(TRIM, (-221.5, 0, 108), (2, 110, 7))
    for s in SIDES:
        lens = [(s * y, z) for y, z in ((50, 135), (90, 139), (88, 118), (60, 115))]
        for i, mat in enumerate((TYRE, LED, TRIM)):
            m.panel(mat, X, 248 + 2 * i, 251 + 2 * i, inset(lens, (0, 2.5, 5)[i]))
        for y, r in ((76, 5), (65, 3.5)):
            m.pipe(METAL, [(254, s * y, 127), (256, s * y, 127)], r, 10)
            m.pipe(LED, [(255, s * y, 127), (256.4, s * y, 127)], r * 0.6)
        for k, mat in enumerate((TYRE, METAL, LED)):
            m.panel(mat, X, 248 + k * 2, 251 + k * 2, corners(s * 62.5, 108, 16 - 4 * k, 12 - 4 * k, 1.5), 0.8)
        m.panel(TRIM, X, -219, -232, corners(s * 48, 81, 23, 13, 3), 2)
        m.panel(TYRE, X, -231, -232.5, corners(s * 48, 81, 17, 7, 2))
        m.box(TYRE, (-220, s * 75, 128), (1, 1, 43))
        for k, mat in enumerate((TYRE, RED, RED)):
            m.panel(mat, X, -219 - k * 2, -222 - k * 2, corners(s * 86, 126.5, 20 - 4 * k, 31 - 5 * k, 2), 1)
        m.box(METAL, (-226.4, s * 86, 126), (1, 11, 4))
        m.panel(TRIM, X, -219, -222, [(s * y, h) for y, h in
                                      ((42, 105), (56, 105), (67, 116), (75, 117), (75, 124), (59, 123))])
    bumper = seam + [(100, 107), (98, 102), (85, 102), (76, 98), (55, 71), (50, 68),
                     (-50, 68), (-55, 71), (-76, 98), (-85, 102), (-98, 102), (-100, 107)]
    for x, d, start in ((247, 1, 227), (-219, -1, -203)):
        m.panel(TRIM, X, start, x + d * 12, bumper, 1.5)
        m.panel(TYRE, X, x + d * 11, x + d * 13, [(-35, 88), (35, 88), (26, 76), (-26, 76)])
        if d > 0:
            for s in SIDES:
                m.panel(TYRE, X, x + 11, x + 13, [(s * y, z) for y, z in
                                                   ((46, 84), (60, 84), (53, 76), (46, 75))], 1)
    m.pipe(TRIM, [(258, -45, 70), (265, -41, 90), (267, -32, 103), (267, -28, 105),
                  (267, 28, 105), (267, 32, 103), (265, 41, 90), (258, 45, 70)], 6, 10)
    m.panel(TYRE, X, 236, 260, corners(0, 66, 70, 38, 5), 3)
    m.panel(TRIM, X, 259, 263, corners(0, 66, 66, 35, 3), 1.5)
    for s in SIDES:
        m.panel(TRIM, X, 253, 263, corners(42 * s, 78, 16, 25, 2), 1.5)
        m.pipe(TYRE, [(261, 42 * s, 82), (264, 42 * s, 82)], 3.2)
    for y in (-17, 0, 17):
        m.panel(TYRE, X, 262, 263.3, corners(y, 66, 10, 17, 1.5))


def suspension(m: Model) -> None:
    for s in SIDES:
        m.panel(TRIM, X, 283, 288, corners(15 * s, 7, 9, 47, 2), 1.5)
        m.panel(TYRE, X, 287, 290, corners(0, 10 * s + 6, 20, 6, 1))
    m.panel(TYRE, Y, -57, 57, [(-117, 122), (149, 122), (139, 34), (105, 26),
                               (84, 23), (-70, 23), (-98, 27), (-117, 32)])
    m.panel(TYRE, Y, -38, 38, [(-200, 122), (-116, 122), (-116, 31), (-190, 48)])
    m.panel(TYRE, Y, -24, 24, [(138, 122), (236, 122), (220, 49), (138, 33)])
    m.box(TRIM, (19, 0, 62), (177, 127, 87), 8, Y)
    for s in SIDES:
        for i in range(4):
            m.panel(TYRE, Y, s * 63, s * 65, corners(-44 + 42 * i, 64, 35, 52, 3), 1)
        m.panel(TRIM, Y, s * 64, s * 69, [(-30, 50), (64, 50), (54, 16), (-21, 16)], 2)
        m.panel(TYRE, Y, s * 68, s * 70, [(-10, 34), (44, 34), (41, 18), (-7, 18)])
    for x in AXLES:
        d = 1 if x > 0 else -1
        track = 43 if x > 0 else 62
        reach = 52 if x > 0 else 25
        m.box(TYRE, (x, 0, 16), (reach * 2, 62, 68), 7, X)
        m.panel(TRIM, X, x + d * (reach - 2), x + d * (reach + 4), corners(0, 6, 44, 36, 5), 3)
        m.box(TYRE, (x - d * 30, 0, 51), (81, 44 if x > 0 else 70, 38), 8, X)
        for s in SIDES:
            m.pipe(TRIM, [(x - d * 14, s * 35, 44), (x, s * (track - 4), -5)], 7)
            m.pipe(TRIM, [(x - d * 127, s * 56, 46), (x - d * 80, s * (track - 7), 32),
                          (x, s * (track - 7), 10)], 8)
            m.pipe(TYRE, [(x - d * 128, s * 57, 26), (x - d * 80, s * (track - 10), 14),
                          (x, s * (track - 10), -6)], 11)
            m.pipe(BLUE, [(x - d * 128, s * 66, 27), (x - d * 80, s * (track - 3), 15),
                          (x, s * (track - 3), -5)], 6)
            m.pipe(BLUE, [(x + d * (reach - 7), s * 24, 8), (x + d * (reach - 7), s * (track - 6), -6)], 6.5)
            for y, z in ((25, 8), (track - 6, -6)):
                for mat, end, r in ((BLUE, 26, 8), (METAL, 28, 5), (TRIM, 29, 2.5)):
                    m.pipe(mat, [(x + d * (reach - 7), s * y, z), (x + d * (reach + end - 25), s * y, z)], r)

            mount = x - d * (41 if x > 0 else 53)

            def shock(h: float, angle: float = 0, radius: float = 0) -> Point:
                center = x + 14 - h * 0.49 if x > 0 else x + 26 + h * 0.24
                return (center + radius * cos(angle),
                        s * (track - 12 + h * 0.035 + radius * sin(angle)), h * 1.18)

            for start, end, r, mat in ((0, 28, 8, BLUE), (25, 100, 6, METAL), (92, 119, 10, BLUE),
                                       (92, 97, 14, BLUE), (21, 25, 13, TRIM)):
                m.pipe(mat, [shock(start), shock(end)], r, 10)
            m.pipe(METAL, [shock(24 + i, tau * i / 11, 11.6) for i in range(74)], 2.15, 5)
            for mat, w, r in ((BLUE, 5, 8), (METAL, 6, 4), (TRIM, 7, 2)):
                m.pipe(mat, [(mount, s * (track - 12), 129), (mount, s * (track + w), 129)], r)
            m.pipe(TRIM, [(mount, s * (track - 8), 128), (mount, s * (track - 8), 139)], 10)


def studio(scene: Scene) -> Object:
    setattr(scene.render, "engine", "CYCLES")
    assert scene.cycles is not None and scene.view_settings is not None
    scene.cycles.samples = 24
    for name, *_ in PALETTE:
        mat = bpy.data.materials[name]
        tree = mat.node_tree
        assert tree is not None
        shader: Node = tree.nodes["Principled BSDF"]
        ao: Node = tree.nodes.new("ShaderNodeAmbientOcclusion")
        cast(NodeSocketColor, ao.inputs["Color"]).default_value = mat.diffuse_color
        cast(NodeSocketFloat, ao.inputs["Distance"]).default_value = 0.032
        tree.links.new(ao.outputs["Color"], shader.inputs["Base Color"])
    scene.cycles.max_bounces = 4
    scene.cycles.use_denoising = True
    assert bpy.context.preferences is not None
    prefs = bpy.context.preferences.addons["cycles"].preferences
    if any(t[0] == "OPTIX" for t in prefs.get_device_types(bpy.context)):
        prefs.compute_device_type = "OPTIX"
        prefs.refresh_devices()
        for device in prefs.devices:
            device.use = device.type == "OPTIX"
        if any(d.use for d in prefs.devices):
            scene.cycles.device = "GPU"
    scene.render.resolution_percentage = 100
    setattr(scene.view_settings, "view_transform", "Standard")
    world = scene.world
    assert world is not None and world.node_tree is not None
    tree = world.node_tree
    bg: Node = tree.nodes["Background"]
    rays: Node = tree.nodes.new("ShaderNodeLightPath")
    mix: Node = tree.nodes.new("ShaderNodeMixRGB")
    cast(NodeSocketColor, mix.inputs[1]).default_value = (0.155, 0.155, 0.175, 1)
    cast(NodeSocketColor, mix.inputs[2]).default_value = (0.73, 0.72, 0.76, 1)
    tree.links.new(rays.outputs["Is Camera Ray"], mix.inputs[0])
    tree.links.new(mix.outputs[0], bg.inputs["Color"])
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -0.222))
    plane = bpy.context.object
    assert plane is not None and isinstance(plane.data, bpy.types.Mesh)
    plane.visible_diffuse = False
    plane.visible_glossy = False
    floor = material("Studio", 0x343338, 1, 0)
    assert floor.node_tree is not None
    surface: Node = floor.node_tree.nodes["Principled BSDF"]
    cast(NodeSocketColor, surface.inputs["Emission Color"]).default_value = (0.64, 0.63, 0.67, 1)
    cast(NodeSocketFloat, surface.inputs["Emission Strength"]).default_value = 1
    plane.data.materials.append(floor)
    for pos, power, size in (((0.6, -0.55, 0.85), 19, 0.8), ((-0.8, -0.35, 0.55), 13, 0.6),
                             ((0.15, 0.55, 0.5), 9, 0.55), ((0.51, -0.75, 0.05), 4, 0.65),
                             ((0.8, 0.54, 0.035), 7, 0.55), ((-0.8, -0.52, 0.035), 4, 0.55)):
        light = bpy.data.lights.new("Softbox", "AREA")
        assert isinstance(light, bpy.types.AreaLight)
        light.energy = power
        light.shape = "DISK"
        light.size = size
        lamp = bpy.data.objects.new("Softbox", light)
        link(lamp)
        lamp.location = pos
        lamp.rotation_euler = (-Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    data = bpy.data.cameras.new("Orthographic")
    data.type = "ORTHO"
    cam = bpy.data.objects.new("Orthographic", data)
    link(cam)
    scene.camera = cam
    return cam


def compare(scene: Scene, tmp: Path) -> None:
    cam = studio(scene)
    assert isinstance(cam.data, bpy.types.Camera)
    width = 816
    scene.render.resolution_x = width
    ref = bpy.data.images.load(str(REFERENCE))
    src = array("f", ref.pixels[:])
    views = (
        ("TOP", 403, 0, (0, 0, 1), 0.73, (0.02, 0, 0), 666, 474),
        ("SIDE", 1092, 0, (0, -1, 0.017), 0.607, (0.02, 0, -0.055), 474, 474),
        ("FRONT", 403, 512, (1, 0, 0.033), 0.61, (0, 0, -0.059), 462, 462),
        ("BACK", 1092, 512, (-1, 0, 0.016), 0.61, (0, 0, -0.059), 462, 462),
    )
    total_height = sum(h + 512 - crop for *_, h, crop in views)
    dest = array("f", [0.0]) * (width * 2 * total_height * 4)
    remaining = total_height
    for name, cx, cy, direction, span, center, render_h, crop in views:
        scene.render.resolution_y = render_h
        cam.location = Vector(center) + Vector(direction) * 2
        cam.rotation_euler = (0, 0, -pi / 2) if name == "TOP" else (-Vector(direction)).to_track_quat("-Z", "Y").to_euler()
        cam.data.ortho_scale = span
        path = tmp / f"{name}.png"
        scene.render.filepath = str(path)
        bpy.ops.render.render(write_still=True)
        render = bpy.data.images.load(str(path))
        pixels = array("f", render.pixels[:])
        pad = (render_h - crop) // 2
        for h in range(render_h + 512 - crop):
            rh = h - 2 * pad if h >= render_h else min(crop - 1, max(0, h - pad))
            a = ((1023 - cy - rh) * 1536 + cx - 350) * 4
            line = src[a:a + 2800]
            if name == "TOP" and pad + crop <= h < render_h:
                fade = min(1.0, (h - pad - crop) / 18)
                line = array("f", (v * (1 - fade) + line[i % 4] * fade for i, v in enumerate(line)))
            line = line[:4] * 58 + line + line[-4:] * 58
            remaining -= 1
            b = remaining * width * 8
            c = (render_h - h - 1) * width * 4
            dest[b:b + width * 4] = line
            dest[b + width * 4:b + width * 8] = pixels[c:c + width * 4] if h < render_h else line
    comparison = bpy.data.images.new("Comparison", width * 2, total_height, alpha=False)
    comparison.pixels[:] = dest
    comparison.filepath_raw = str(OUT / "compare.png")
    comparison.file_format = "PNG"
    comparison.save()


def main() -> None:
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    scene = bpy.context.scene
    assert scene is not None
    palette = [material(*p) for p in PALETTE]
    body = Model()
    shell(body)
    bed(body)
    fascia(body)
    body.verts = [(x, y, z + BODY_LIFT) for x, y, z in body.verts]
    suspension(body)
    body.verts = [(x, y * 1.025, z * 0.93 - HUB_DROP) for x, y, z in body.verts]
    total = body.finish("body", (0, 0, 0), palette)
    for x, axle in zip(AXLES, ("F", "R"), strict=True):
        for s, side in ((1, "L"), (-1, "R")):
            total += wheel(s).finish(f"wheel_{axle}{side}", (x, s * 120, -HUB_DROP), palette)
    print("Total triangles", total, flush=True)
    prefs = bpy.context.preferences
    assert prefs is not None
    prefs.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "rc-car.blend"))
    bpy.ops.export_scene.gltf(filepath=str(OUT / "rc-car.glb"), export_format="GLB", export_yup=True)
    if REFERENCE.exists():
        with TemporaryDirectory() as tmp:
            compare(scene, Path(tmp))


main()
