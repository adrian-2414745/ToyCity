import ast
import random
import sys
from array import array
from collections.abc import Callable
from math import atan2, cos, pi, radians, sin, sqrt
from pathlib import Path
from typing import cast

import addon_utils
import bpy
from bpy.types import FloatColorAttribute, Image, SunLight, Material, Mesh, NodeSocket, NodeSocketColor, Object, ShaderNodeMath, ShaderNodeTexImage, ShaderNodeTexNoise, ShaderNodeTree
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from materials import OUT, band, connect, data_space, link, math, mix, number, save, shader_tree, socket_in, socket_out

ADDON = "bl_ext.user_default.sapling_tree_gen"
LEAF_SIZE = 1024
BARK_SIZE = 512
Color = tuple[float, float, float]
Point = tuple[float, float]

SPECIES: tuple[tuple[str, str, Color], ...] = (
    ("linden", "acer", (0.035, 0.1, 0.01)),
    ("locust", "quaking_aspen", (0.06, 0.13, 0.012)),
    ("heaven", "acer", (0.045, 0.11, 0.012)),
    ("poplar", "lombardy_poplar", (0.03, 0.085, 0.012)),
)

COMMON: dict[str, object] = {
    "barkTexture": "", "leafTexture": "", "leafMaterial": False, "leafShape": "rect", "showLeaves": True, "bevel": True,
    "bevelRes": 1, "levels": 3, "rootFlare": 1.2,
}

PARAMS: dict[str, tuple[dict[str, object], dict[str, object]]] = {
    "linden": (
        {"curveRes": (3, 2, 1, 1), "shape": "1", "scale": 12.0, "ratio": 0.018, "segSplits": (0.4, 0.2, 0.0, 0.0), "branches": (0, 14, 8, 0),
         "leaves": 24, "leafScale": 1.0, "seed": 3},
        {"curveRes": (3, 2, 1, 1), "shape": "4", "scale": 11.0, "ratio": 0.018, "segSplits": (0.6, 0.2, 0.0, 0.0), "branches": (0, 12, 9, 0),
         "leaves": 24, "leafScale": 1.0, "seed": 11},
    ),
    "locust": (
        {"curveRes": (4, 2, 1, 1), "scale": 12.0, "baseSize": 0.3, "length": (1.0, 0.45, 0.45, 0.45), "branches": (0, 24, 9, 0), "leaves": 30,
         "leafScale": 1.4, "curveV": (50.0, 60.0, 75.0, 0.0), "seed": 5},
        {"curveRes": (4, 2, 1, 1), "scale": 11.0, "baseSize": 0.25, "length": (1.0, 0.5, 0.45, 0.45), "branches": (0, 20, 10, 0), "leaves": 30,
         "leafScale": 1.4, "curveV": (70.0, 60.0, 75.0, 0.0), "seed": 17},
    ),
    "heaven": (
        {"curveRes": (3, 2, 1, 1), "shape": "2", "scale": 10.0, "ratio": 0.02, "ratioPower": 1.6, "segSplits": (0.8, 0.3, 0.0, 0.0),
         "branches": (0, 8, 10, 0), "leaves": 30, "leafScale": 1.5, "baseSize": 0.25, "seed": 7},
        {"curveRes": (3, 2, 1, 1), "shape": "2", "scale": 9.0, "ratio": 0.02, "ratioPower": 1.6, "segSplits": (1.0, 0.3, 0.0, 0.0),
         "branches": (0, 7, 10, 0), "leaves": 34, "leafScale": 1.5, "baseSize": 0.3, "seed": 23},
    ),
    "poplar": (
        {"curveRes": (3, 2, 1, 1), "scale": 20.0, "branches": (0, 36, 6, 0), "leaves": 10, "leafScale": 1.0, "seed": 2},
        {"curveRes": (3, 2, 1, 1), "scale": 18.0, "shape": "4", "branches": (0, 28, 7, 0), "leaves": 10, "leafScale": 1.0,
         "downAngle": (0.0, 45.0, 30.0, 30.0), "seed": 13},
    ),
}


def scene() -> bpy.types.Scene:
    current = bpy.context.scene
    assert current is not None
    return current


def remove(obj: Object) -> None:
    bpy.data.objects.remove(obj, do_unlink=True)


def outline(kind: str, steps: int = 10) -> list[Point]:
    if kind == "heart":
        points: list[Point] = []
        for k in range(steps * 2):
            a = 2 * pi * k / (steps * 2)
            x = 16 * sin(a) ** 3
            y = 13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a)
            points.append((x / 34, (5 - y) / 22))
        return points

    def width(t: float) -> float:
        if kind == "oval":
            return 0.25 * sin(pi * t) ** 0.8
        if kind == "lance":
            return 0.16 * sin(pi * t ** 0.75) ** 0.9
        return 0.5 * (t / 0.3 if t < 0.3 else (1 - t) / 0.7) ** 0.85

    right = [(width(k / steps), k / steps) for k in range(steps + 1)]
    return right + [(-x, y) for x, y in reversed(right[1:-1])]


class Card:
    def __init__(self) -> None:
        self.vertices: list[tuple[float, float, float]] = []
        self.faces: list[list[int]] = []
        self.colors: list[Color] = []
        self.z = 0.0

    def polygon(self, points: list[Point], color: Color) -> None:
        base = len(self.vertices)
        self.z += 0.0001
        self.vertices += [(x, y, self.z) for x, y in points]
        self.faces.append(list(range(base, base + len(points))))
        self.colors.append(color)

    def stem(self, a: Point, b: Point, width: float, color: Color) -> None:
        dx, dy = b[0] - a[0], b[1] - a[1]
        length = sqrt(dx * dx + dy * dy) or 1.0
        nx, ny = -dy / length * width / 2, dx / length * width / 2
        self.polygon([(a[0] + nx, a[1] + ny), (a[0] - nx, a[1] - ny), (b[0] - nx, b[1] - ny), (b[0] + nx, b[1] + ny)], color)

    def leaf(self, kind: str, base: Point, angle: float, size: float, color: Color, rng: random.Random) -> None:
        c, s = cos(angle), sin(angle)
        shade = rng.uniform(0.7, 1.3)
        tone = (color[0] * shade * rng.uniform(0.85, 1.2), color[1] * shade, color[2] * shade * rng.uniform(0.8, 1.2))
        points = [(base[0] + (x * c - y * s) * size, base[1] + (x * s + y * c) * size) for x, y in outline(kind)]
        self.polygon(points, tone)
        tip = (base[0] - s * size * 0.85, base[1] + c * size * 0.85)
        self.stem(base, tip, size * 0.03, (tone[0] * 1.5, tone[1] * 1.4, tone[2] * 1.2))

    def compound(self, kind: str, base: Point, angle: float, length: float, pairs: int, size: float, spread: float,
                 color: Color, rng: random.Random) -> None:
        c, s = cos(angle), sin(angle)
        end = (base[0] - s * length, base[1] + c * length)
        self.stem(base, end, 0.008, (0.09, 0.1, 0.03))
        for k in range(pairs):
            t = 0.15 + 0.85 * k / max(1, pairs - 1)
            at = (base[0] - s * length * t, base[1] + c * length * t)
            for side in (-1, 1):
                self.leaf(kind, at, angle + side * radians(spread + rng.uniform(-10, 10)), size * rng.uniform(0.85, 1.1), color, rng)
        self.leaf(kind, end, angle + radians(rng.uniform(-8, 8)), size, color, rng)

    def twig(self, kind: str, count: int, size: float, color: Color, rng: random.Random) -> None:
        base, end = (0.5, 0.02), (0.5 + rng.uniform(-0.08, 0.08), 0.75)
        self.stem(base, end, 0.014, (0.12, 0.1, 0.06))
        for k in range(count):
            t = 0.2 + 0.8 * k / max(1, count - 1)
            at = (base[0] + (end[0] - base[0]) * t, base[1] + (end[1] - base[1]) * t)
            side = 1 if k % 2 == 0 else -1
            self.leaf(kind, at, side * radians(rng.uniform(40, 80)), size * rng.uniform(0.85, 1.15), color, rng)
        self.leaf(kind, end, radians(rng.uniform(-10, 10)), size, color, rng)


def leaf_card(name: str, color: Color) -> Card:
    rng = random.Random(name)
    card = Card()
    if name == "locust":
        for angle in (-40.0, 0.0, 40.0):
            card.compound("oval", (0.5, 0.04), radians(angle + rng.uniform(-6, 6)), rng.uniform(0.5, 0.62), 6, 0.11, 65, color, rng)
    elif name == "heaven":
        for angle, length in ((-28.0, 0.82), (22.0, 0.9), (-2.0, 0.6)):
            card.compound("lance", (0.5, 0.03), radians(angle), length, 8, 0.15, 72, color, rng)
    elif name == "poplar":
        card.twig("deltoid", 14, 0.17, color, rng)
        for angle in (-55.0, 50.0):
            card.stem((0.5, 0.3), (0.5 - sin(radians(angle)) * 0.35, 0.3 + cos(radians(angle)) * 0.35), 0.01, (0.12, 0.1, 0.06))
            for k in range(4):
                t = 0.3 + 0.2 * k
                at = (0.5 - sin(radians(angle)) * 0.35 * t, 0.3 + cos(radians(angle)) * 0.35 * t)
                card.leaf("deltoid", at, radians(angle + (50 if k % 2 == 0 else -50)), 0.15, color, rng)
    else:
        card.twig("heart", 8, 0.32, color, rng)
    return card


def emission_material(name: str) -> Material:
    material = bpy.data.materials.new(name)
    tree = shader_tree(material)
    tree.nodes.clear()
    output = tree.nodes.new("ShaderNodeOutputMaterial")
    emission = tree.nodes.new("ShaderNodeEmission")
    attribute = tree.nodes.new("ShaderNodeAttribute")
    setattr(attribute, "attribute_name", "Col")
    connect(tree, socket_out(attribute, "Color"), emission, "Color")
    connect(tree, socket_out(emission, 0), output, "Surface")
    return material


def render_leaves() -> None:
    material = emission_material("leaf_card")
    objects: list[Object] = []
    for index, (name, _, color) in enumerate(SPECIES):
        card = leaf_card(name, color)
        ox, oy = index % 2, index // 2
        mesh = bpy.data.meshes.new(f"card_{name}")
        mesh.from_pydata([(x * 0.96 + 0.02 + ox, y * 0.96 + 0.02 + oy, z) for x, y, z in card.vertices], [], card.faces)
        attribute = cast(FloatColorAttribute, mesh.color_attributes.new("Col", "FLOAT_COLOR", "CORNER"))
        for polygon, tone in zip(mesh.polygons, card.colors, strict=True):
            for loop in polygon.loop_indices:
                attribute.data[loop].color = (*tone, 1.0)
        mesh.materials.append(material)
        obj = bpy.data.objects.new(f"card_{name}", mesh)
        link(obj)
        objects.append(obj)
    camera_data = bpy.data.cameras.new("leaf_camera")
    camera_data.type = "ORTHO"
    camera_data.ortho_scale = 2.0
    camera = bpy.data.objects.new("leaf_camera", camera_data)
    camera.location = (1.0, 1.0, 5.0)
    link(camera)
    current = scene()
    current.camera = camera
    current.render.resolution_x = LEAF_SIZE
    current.render.resolution_y = LEAF_SIZE
    current.render.film_transparent = True
    current.render.image_settings.color_mode = "RGBA"
    current.render.image_settings.file_format = "PNG"
    setattr(current.view_settings, "view_transform", "Standard")
    current.render.filepath = str(OUT / "trees_leaves_albedo.png")
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(str(OUT / "trees_leaves_albedo.png"))
    pixels = array("f", image.pixels[:])
    half = LEAF_SIZE // 2
    for cell in range(4):
        x0, y0 = (cell % 2) * half, (cell // 2) * half
        total = [0.0, 0.0, 0.0, 0.0]
        for y in range(y0, y0 + half):
            for x in range(x0, x0 + half):
                i = (y * LEAF_SIZE + x) * 4
                if pixels[i + 3] > 0.5:
                    for c in range(3):
                        total[c] += pixels[i + c]
                    total[3] += 1
        fill = [total[c] / max(1.0, total[3]) for c in range(3)]
        for y in range(y0, y0 + half):
            for x in range(x0, x0 + half):
                i = (y * LEAF_SIZE + x) * 4
                if pixels[i + 3] < 0.5:
                    pixels[i:i + 3] = array("f", fill)
                    pixels[i + 3] = 0.0
    image.pixels[:] = pixels
    save(image)
    bpy.data.images.remove(image)
    for obj in objects:
        remove(obj)
    remove(camera)
    current.render.film_transparent = False


def unclamped(tree: ShaderNodeTree, operation: str, a: NodeSocket, b: float) -> NodeSocket:
    node = cast(ShaderNodeMath, tree.nodes.new("ShaderNodeMath"))
    setattr(node, "operation", operation)
    tree.links.new(a, socket_in(node, 0))
    number(node, 1, b)
    return socket_out(node, 0)


def stretched_noise(tree: ShaderNodeTree, around: float, along: float, detail: float, distortion: float = 0.0) -> NodeSocket:
    uv = tree.nodes.new("ShaderNodeUVMap")
    setattr(uv, "uv_map", "local")
    separate = tree.nodes.new("ShaderNodeSeparateXYZ")
    connect(tree, socket_out(uv, "UV"), separate, "Vector")
    combine = tree.nodes.new("ShaderNodeCombineXYZ")
    w: NodeSocket | None = None
    for coordinate, channel, operation, radius in (
        ("X", "X", "COSINE", around), ("X", "Y", "SINE", around), ("Y", "Z", "COSINE", along), ("Y", "W", "SINE", along),
    ):
        angle = unclamped(tree, "MULTIPLY", socket_out(separate, coordinate), 2 * pi)
        scaled = unclamped(tree, "MULTIPLY", unclamped(tree, operation, angle, 0.0), radius)
        if channel == "W":
            w = scaled
        else:
            connect(tree, scaled, combine, channel)
    noise = cast(ShaderNodeTexNoise, tree.nodes.new("ShaderNodeTexNoise"))
    noise.noise_dimensions = "4D"
    number(noise, "Scale", 1.0)
    number(noise, "Detail", detail)
    number(noise, "Distortion", distortion)
    connect(tree, socket_out(combine, 0), noise, "Vector")
    assert w is not None
    connect(tree, w, noise, "W")
    return socket_out(noise, "Fac")


BARK: dict[str, tuple[Color, Color, float, float, float]] = {
    "linden": ((0.07, 0.06, 0.05), (0.2, 0.18, 0.15), 3.0, 0.6, 0.55),
    "locust": ((0.05, 0.04, 0.03), (0.2, 0.17, 0.13), 4.5, 0.5, 0.85),
    "heaven": ((0.14, 0.13, 0.115), (0.3, 0.29, 0.26), 2.0, 0.8, 0.25),
    "poplar": ((0.05, 0.05, 0.045), (0.22, 0.21, 0.19), 5.0, 0.6, 0.8),
}


def bark_material(name: str) -> tuple[Material, dict[str, NodeSocket], NodeSocket, NodeSocket]:
    dark, light, around, along, depth = BARK[name]
    material = bpy.data.materials.new(f"bark_{name}_bake")
    tree = shader_tree(material)
    tree.nodes.clear()
    output = tree.nodes.new("ShaderNodeOutputMaterial")
    shader = tree.nodes.new("ShaderNodeBsdfPrincipled")
    emission = tree.nodes.new("ShaderNodeEmission")
    ridges = stretched_noise(tree, around * 2.0, along * 2.0, 6.0, 1.5)
    furrow = band(tree, ridges, 0.42, 0.62)
    grain = stretched_noise(tree, around * 12.0, along * 6.0, 4.0)
    patches = stretched_noise(tree, 1.5, 1.0, 2.0)
    base = mix(tree, grain, dark, light)
    albedo = mix(tree, math(tree, "MULTIPLY", math(tree, "SUBTRACT", 1.0, furrow), depth), base, (dark[0] * 0.5, dark[1] * 0.5, dark[2] * 0.5))
    albedo = mix(tree, math(tree, "MULTIPLY", patches, 0.35), albedo, (light[0] * 1.2, light[1] * 1.15, light[2] * 1.05))
    height = math(tree, "MULTIPLY_ADD", furrow, depth, math(tree, "MULTIPLY", grain, 0.15))
    bump = tree.nodes.new("ShaderNodeBump")
    number(bump, "Strength", 0.8)
    number(bump, "Distance", 0.02)
    connect(tree, height, bump, "Height")
    connect(tree, socket_out(bump, "Normal"), shader, "Normal")
    return material, {"output": socket_in(output, "Surface"), "emission": socket_in(emission, "Color")}, albedo, socket_out(shader, 0)


def bake_bark(name: str) -> None:
    mesh = bpy.data.meshes.new("bark_plane")
    mesh.from_pydata([(0.0, 0.0, 0.0), (1.0, 0.0, 0.0), (1.0, 1.0, 0.0), (0.0, 1.0, 0.0)], [], [(0, 1, 2, 3)])
    local = mesh.uv_layers.new(name="local")
    assert local is not None
    for corner, data in zip(((0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)), local.uv, strict=True):
        data.vector = corner
    material, sockets, albedo, bsdf = bark_material(name)
    mesh.materials.append(material)
    plane = bpy.data.objects.new("bark_plane", mesh)
    link(plane)
    view_layer = bpy.context.view_layer
    assert view_layer is not None
    bpy.ops.object.select_all(action="DESELECT")
    plane.select_set(True)
    view_layer.objects.active = plane
    tree = shader_tree(material)
    target = cast(ShaderNodeTexImage, tree.nodes.new("ShaderNodeTexImage"))
    tree.nodes.active = target
    emission = next(n for n in tree.nodes if n.type == "EMISSION")

    def bake(channel: str) -> Image:
        image = bpy.data.images.new(f"bark_{name}_{channel}", BARK_SIZE, BARK_SIZE, alpha=False)
        if channel != "albedo":
            data_space(image)
        target.image = image
        if channel == "normal":
            tree.links.new(bsdf, sockets["output"])
        else:
            tree.links.new(albedo, sockets["emission"])
            tree.links.new(socket_out(emission, 0), sockets["output"])
        bpy.ops.object.bake(type="NORMAL" if channel == "normal" else "EMIT", margin=0)
        return image

    save(bake("albedo"))
    save(bake("normal"))
    remove(plane)


def textured(name: str, albedo: str, normal: str | None, roughness: float, alpha: bool) -> Material:
    material = bpy.data.materials.new(name)
    tree = shader_tree(material)
    tree.nodes.clear()
    output = tree.nodes.new("ShaderNodeOutputMaterial")
    shader = tree.nodes.new("ShaderNodeBsdfPrincipled")
    connect(tree, socket_out(shader, 0), output, "Surface")
    number(shader, "Roughness", roughness)
    color = cast(ShaderNodeTexImage, tree.nodes.new("ShaderNodeTexImage"))
    color.image = bpy.data.images.load(str(OUT / f"{albedo}.png"))
    color.image.pack()
    connect(tree, socket_out(color, "Color"), shader, "Base Color")
    if alpha:
        connect(tree, socket_out(color, "Alpha"), shader, "Alpha")
    if normal is not None:
        image = bpy.data.images.load(str(OUT / f"{normal}.png"))
        data_space(image)
        image.pack()
        node = cast(ShaderNodeTexImage, tree.nodes.new("ShaderNodeTexImage"))
        node.image = image
        normal_map = tree.nodes.new("ShaderNodeNormalMap")
        connect(tree, socket_out(node, "Color"), normal_map, "Color")
        connect(tree, socket_out(normal_map, 0), shader, "Normal")
    return material


def load_preset(name: str) -> dict[str, object]:
    path = Path(bpy.utils.user_resource("EXTENSIONS")) / "user_default" / "sapling_tree_gen" / "presets" / f"{name}.py"
    text = path.read_text(encoding="utf-8")
    return cast(dict[str, object], ast.literal_eval(text[text.index("{"):]))


def triangles(mesh: Mesh) -> int:
    mesh.calc_loop_triangles()
    return len(mesh.loop_triangles)


def tuck_branches(mesh: Mesh) -> int:
    count = len(mesh.vertices)
    parent = list(range(count))

    def find(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for edge in mesh.edges:
        a, b = find(edge.vertices[0]), find(edge.vertices[1])
        if a != b:
            parent[a] = b
    along = [float("inf")] * count
    uv = mesh.uv_layers[0].uv
    for loop in mesh.loops:
        along[loop.vertex_index] = min(along[loop.vertex_index], uv[loop.index].vector[1])
    groups: dict[int, list[int]] = {}
    for i in range(count):
        groups.setdefault(find(i), []).append(i)
    points = [v.co.copy() for v in mesh.vertices]
    polygons = [list(polygon.vertices) for polygon in mesh.polygons]
    owner = [find(polygon[0]) for polygon in polygons]
    tree = BVHTree.FromPolygons([(p.x, p.y, p.z) for p in points], polygons)
    lowest = min(p.z for p in points)
    tucked = 0
    for root, members in groups.items():
        if min(points[i].z for i in members) <= lowest + 0.01:
            continue
        levels = sorted({round(along[i], 4) for i in members})
        if len(levels) < 2:
            continue
        ring = [i for i in members if round(along[i], 4) == levels[0]]
        centre = sum((points[i] for i in ring), Vector((0.0, 0.0, 0.0))) / len(ring)
        radius = sum((points[i] - centre).length for i in ring) / len(ring)
        hits = [hit for hit in tree.find_nearest_range(centre, radius * 4 + 0.05) if owner[hit[2]] != root]
        if not hits:
            continue
        location, normal, index, _ = min(hits, key=lambda hit: hit[3])
        corners = [points[i] for i in polygons[index]]
        side = min((corners[k] - corners[k - 1]).length for k in range(len(corners)))
        target = location - normal * side
        scale = min(1.0, side * 0.9 / max(radius, 1e-4))
        for i in ring:
            mesh.vertices[i].co = target + (points[i] - centre) * scale
        tucked += 1
    return tucked


def build_tree(index: int, variant: int, bark: Material, leaves_material: Material) -> Object:
    name, preset, _ = SPECIES[index]
    params = load_preset(preset)
    params.update(COMMON)
    params.update(PARAMS[name][variant])
    add = cast(Callable[..., set[str]], getattr(bpy.ops.curve, "tree_add"))
    add(**params, do_update=True)
    depsgraph = bpy.context.evaluated_depsgraph_get()
    source_tree = bpy.data.objects["tree"]
    source_leaves = bpy.data.objects["leaves"]
    trunk_mesh = bpy.data.meshes.new_from_object(source_tree.evaluated_get(depsgraph))
    leaf_mesh = bpy.data.meshes.new_from_object(source_leaves.evaluated_get(depsgraph))
    for obj in [o for o in bpy.data.objects if o.name.startswith(("tree", "leaves"))]:
        remove(obj)

    tucked = tuck_branches(trunk_mesh)
    trunk_uv = trunk_mesh.uv_layers[0]
    leaf_uv = leaf_mesh.uv_layers[0]
    leaf_uv.name = trunk_uv.name
    ox, oy = index % 2, index // 2
    for data in leaf_uv.uv:
        u, v = data.vector
        data.vector = ((ox + 0.02 + u * 0.96) / 2, (oy + 0.02 + v * 0.96) / 2)
    trunk_mesh.materials.clear()
    trunk_mesh.materials.append(bark)
    leaf_mesh.materials.clear()
    leaf_mesh.materials.append(leaves_material)

    points = [v.co for v in leaf_mesh.vertices]
    centre = sum(points, Vector((0.0, 0.0, 0.0))) / max(1, len(points))
    centre.z = (max(p.z for p in points) + min(p.z for p in points)) / 2
    normals: list[tuple[float, float, float]] = []
    for p in points:
        n = Vector((p.x - centre.x, p.y - centre.y, (p.z - centre.z) * 0.6 + 0.3))
        n.normalize()
        normals.append((n.x, n.y, n.z))
    leaf_mesh.normals_split_custom_set_from_vertices(normals)

    radial = sorted(sqrt(p.x * p.x + p.y * p.y) for p in points)
    bottom = min(v.co.z for v in trunk_mesh.vertices)
    low = [v.co for v in trunk_mesh.vertices if v.co.z < bottom + 0.01]
    cx = sum(p.x for p in low) / max(1, len(low))
    cy = sum(p.y for p in low) / max(1, len(low))
    trunk = sum(sqrt((p.x - cx) ** 2 + (p.y - cy) ** 2) for p in low) / max(1, len(low))

    label = f"{name}_{'ab'[variant]}"
    trunk_object = bpy.data.objects.new(label, trunk_mesh)
    leaf_object = bpy.data.objects.new(f"{label}_leaves", leaf_mesh)
    link(trunk_object)
    link(leaf_object)
    bark_triangles, leaf_triangles = triangles(trunk_mesh), triangles(leaf_mesh)
    view_layer = bpy.context.view_layer
    assert view_layer is not None
    bpy.ops.object.select_all(action="DESELECT")
    trunk_object.select_set(True)
    leaf_object.select_set(True)
    view_layer.objects.active = trunk_object
    bpy.ops.object.join()
    trunk_object["height"] = round(max(max(p.z for p in points), max(v.co.z for v in trunk_mesh.vertices)), 2)
    trunk_object["crown"] = round(radial[int(len(radial) * 0.9)] if radial else 1.0, 2)
    trunk_object["trunk"] = [round(cx, 3), round(-cy, 3), round(max(trunk, 0.08), 3)]
    print(f"tree {label}: bark {bark_triangles}, leaves {leaf_triangles}, total {bark_triangles + leaf_triangles} triangles, "
          f"{tucked} branch bases tucked, height {trunk_object['height']} m, crown {trunk_object['crown']} m, trunk r {round(trunk, 3)} m")
    return trunk_object


def preview(objects: list[Object]) -> None:
    for i, obj in enumerate(objects):
        obj.location = (i * 16.0, 0.0, 0.0)
    bpy.ops.mesh.primitive_plane_add(size=400, location=(50.0, 0.0, 0.0))
    sun_data = cast(SunLight, bpy.data.lights.new("sun", "SUN"))
    sun_data.energy = 4.0
    sun = bpy.data.objects.new("sun", sun_data)
    sun.rotation_euler = (radians(50), 0.0, radians(30))
    link(sun)
    world = bpy.data.worlds.new("sky")
    world.use_nodes = True
    background = next(n for n in shader_tree_of(world).nodes if n.type == "BACKGROUND")
    cast(NodeSocketColor, background.inputs[0]).default_value = (0.5, 0.65, 0.85, 1.0)
    number(background, 1, 1.0)
    current = scene()
    current.world = world
    camera_data = bpy.data.cameras.new("preview_camera")
    camera_data.lens = 16
    camera = bpy.data.objects.new("preview_camera", camera_data)
    camera.location = (56.0, -70.0, 1.5)
    direction = Vector((56.0, 0.0, 8.0)) - camera.location
    camera.rotation_euler = (pi / 2 + atan2(direction.z, Vector((direction.x, direction.y)).length), 0.0, 0.0)
    link(camera)
    current.camera = camera
    current.render.resolution_x = 2000
    current.render.resolution_y = 700
    setattr(current.cycles, "samples", 32)
    current.render.image_settings.color_mode = "RGB"
    current.render.filepath = str(OUT / "trees_preview.png")
    bpy.ops.render.render(write_still=True)


def shader_tree_of(world: bpy.types.World) -> ShaderNodeTree:
    tree = world.node_tree
    assert isinstance(tree, ShaderNodeTree)
    return tree


def main() -> None:
    cast(Callable[..., None], getattr(addon_utils, "enable"))(ADDON, default_set=True)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    current = scene()
    setattr(current.render, "engine", "CYCLES")
    setattr(current.cycles, "samples", 8)
    render_leaves()
    barks: list[Material] = []
    for name, _, _ in SPECIES:
        bake_bark(name)
        barks.append(textured(f"bark_{name}", f"bark_{name}_albedo", f"bark_{name}_normal", 0.9, False))
    leaves = textured("tree_leaves", "trees_leaves_albedo", None, 0.7, True)
    objects = [build_tree(index, variant, barks[index], leaves) for index in range(len(SPECIES)) for variant in range(2)]
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(OUT / "trees.raw.glb"), export_format="GLB", use_selection=True, export_extras=True)
    if "preview" in sys.argv:
        preview(objects)


if __name__ == "__main__":
    main()
