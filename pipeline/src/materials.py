import json
from array import array
from math import cos, sin, tau
from pathlib import Path
from typing import Literal, cast

import bpy
from bpy.types import (
    Image, Material, Mesh, Node, NodeSocket, NodeSocketColor, NodeSocketFloat, Object,
    ShaderNodeAmbientOcclusion, ShaderNodeGroup, ShaderNodeMath, ShaderNodeTexImage, ShaderNodeTexNoise, ShaderNodeTexVoronoi, ShaderNodeTree,
)

OUT = Path("out").resolve()
SCANS = Path("../assets/textures/polyhaven").resolve()
SCAN_MAPS = {"roads": "asphalt_pit_lane"}
SIZE = 1024
COLUMN = 512
Box = tuple[float, float, float, float, float, float, int]
PLASTER, CONCRETE, GLASS, PVC, WOOD, DOOR, METAL, ALUMINIUM, GRILLE, SILL, RIB_PLASTER, RIB_METAL = range(12)
PARTS: tuple[tuple[str, tuple[float, float, float], float, bool], ...] = (
    ("plaster", (0.78, 0.77, 0.74), 0.9, True),
    ("concrete", (0.5, 0.5, 0.48), 0.92, True),
    ("glass", (0.03, 0.035, 0.04), 0.1, False),
    ("pvc", (0.88, 0.88, 0.86), 0.4, False),
    ("wood", (0.22, 0.12, 0.06), 0.6, False),
    ("door", (0.25, 0.2, 0.16), 0.5, False),
    ("metal", (0.55, 0.57, 0.58), 0.55, True),
    ("aluminium", (0.18, 0.18, 0.19), 0.4, False),
    ("grille", (0.06, 0.06, 0.06), 0.7, False),
    ("sill", (0.7, 0.7, 0.7), 0.6, False),
    ("rib_plaster", (0.78, 0.77, 0.74), 0.9, False),
    ("rib_metal", (0.55, 0.57, 0.58), 0.55, False),
)


def shader_tree(material: Material) -> ShaderNodeTree:
    tree = material.node_tree
    assert isinstance(tree, ShaderNodeTree)
    return tree


def connect(tree: ShaderNodeTree, source: NodeSocket, node: Node, name: str) -> None:
    tree.links.new(source, node.inputs[name])


def data_space(image: Image) -> None:
    settings = image.colorspace_settings
    assert settings is not None
    setattr(settings, "name", "Non-Color")


def socket_in(node: Node, name: str | int) -> NodeSocket:
    return node.inputs[name]


def socket_out(node: Node, name: str | int) -> NodeSocket:
    return node.outputs[name]


def number(node: Node, socket: str | int, value: float) -> None:
    cast(NodeSocketFloat, socket_in(node, socket)).default_value = value


def load_image(path: Path, data: bool) -> Image:
    image = bpy.data.images.load(str(path))
    if data:
        data_space(image)
    image.pack()
    return image


def save(image: Image) -> None:
    image.filepath_raw = str(OUT / f"{image.name}.png")
    image.file_format = "PNG"
    image.save()


def pack_orm(name: str, rough: Image, ao: Image, width: int, height: int) -> None:
    pixels = array("f", rough.pixels[:])
    ao_pixels = ao.pixels[:]
    for i in range(0, len(pixels), 4):
        pixels[i] = ao_pixels[i]
        pixels[i + 2] = 0.0
        pixels[i + 3] = 1.0
    orm = bpy.data.images.new(f"{name}_orm", width, height, alpha=False)
    data_space(orm)
    orm.pixels[:] = pixels
    save(orm)


def torus(tree: ShaderNodeTree) -> tuple[NodeSocket, NodeSocket]:
    uv = tree.nodes.new("ShaderNodeTexCoord")
    separate = tree.nodes.new("ShaderNodeSeparateXYZ")
    connect(tree, socket_out(uv, "UV"), separate, "Vector")
    combine = tree.nodes.new("ShaderNodeCombineXYZ")
    w = socket_out(combine, 0)
    for coordinate, channel, operation in zip(
        ("X", "X", "Y", "Y"), ("X", "Y", "Z", "W"), ("COSINE", "SINE", "COSINE", "SINE"), strict=True
    ):
        angle = cast(ShaderNodeMath, tree.nodes.new("ShaderNodeMath"))
        angle.operation = "MULTIPLY"
        tree.links.new(socket_out(separate, coordinate), socket_in(angle, 0))
        number(angle, 1, tau)
        wave = cast(ShaderNodeMath, tree.nodes.new("ShaderNodeMath"))
        wave.operation = operation
        tree.links.new(socket_out(angle, 0), socket_in(wave, 0))
        if channel == "W":
            w = socket_out(wave, 0)
        else:
            connect(tree, socket_out(wave, 0), combine, channel)
    return socket_out(combine, 0), w


def torus_noise(tree: ShaderNodeTree, coords: tuple[NodeSocket, NodeSocket], scale: float, detail: float) -> Node:
    noise = cast(ShaderNodeTexNoise, tree.nodes.new("ShaderNodeTexNoise"))
    noise.noise_dimensions = "4D"
    number(noise, "Scale", scale)
    number(noise, "Detail", detail)
    connect(tree, coords[0], noise, "Vector")
    connect(tree, coords[1], noise, "W")
    return noise


def math(tree: ShaderNodeTree, operation: str, a: NodeSocket | float, b: NodeSocket | float,
         c: NodeSocket | float | None = None) -> NodeSocket:
    node = cast(ShaderNodeMath, tree.nodes.new("ShaderNodeMath"))
    setattr(node, "operation", operation)
    node.use_clamp = True
    for index, value in enumerate((a, b, c)):
        if isinstance(value, NodeSocket):
            tree.links.new(value, socket_in(node, index))
        elif value is not None:
            number(node, index, value)
    return socket_out(node, 0)


def band(tree: ShaderNodeTree, value: NodeSocket, low: float, high: float) -> NodeSocket:
    node = tree.nodes.new("ShaderNodeMapRange")
    setattr(node, "interpolation_type", "SMOOTHSTEP")
    tree.links.new(value, socket_in(node, "Value"))
    number(node, "From Min", low)
    number(node, "From Max", high)
    return socket_out(node, 0)


def mix(tree: ShaderNodeTree, factor: NodeSocket, a: NodeSocket | tuple[float, float, float],
        b: NodeSocket | tuple[float, float, float]) -> NodeSocket:
    node = tree.nodes.new("ShaderNodeMixRGB")
    tree.links.new(factor, node.inputs[0])
    for index, value in ((1, a), (2, b)):
        if isinstance(value, NodeSocket):
            tree.links.new(value, node.inputs[index])
        else:
            cast(NodeSocketColor, node.inputs[index]).default_value = (*value, 1.0)
    return socket_out(node, 0)


GRASS_SIZE = 2048


def bake_grass() -> None:
    material = bpy.data.materials.new("grass_bake")
    tree = shader_tree(material)
    tree.nodes.clear()
    output = tree.nodes.new("ShaderNodeOutputMaterial")
    shader = tree.nodes.new("ShaderNodeBsdfPrincipled")
    emission = tree.nodes.new("ShaderNodeEmission")
    coords = torus(tree)
    bare = band(tree, socket_out(torus_noise(tree, coords, 2.6, 4.0), "Fac"), 0.54, 0.66)
    litter_zone = band(tree, socket_out(torus_noise(tree, coords, 1.1, 3.0), "Fac"), 0.4, 0.62)
    dry = band(tree, socket_out(torus_noise(tree, coords, 3.5, 2.0), "Fac"), 0.5, 0.7)
    blades = socket_out(torus_noise(tree, coords, 70.0, 6.0), "Fac")
    grain = socket_out(torus_noise(tree, coords, 30.0, 4.0), "Fac")
    voronoi = cast(ShaderNodeTexVoronoi, tree.nodes.new("ShaderNodeTexVoronoi"))
    voronoi.voronoi_dimensions = "4D"
    number(voronoi, "Scale", 26.0)
    connect(tree, coords[0], voronoi, "Vector")
    connect(tree, coords[1], voronoi, "W")
    leaf_shape = band(tree, socket_out(voronoi, "Distance"), 0.42, 0.3)
    leaf_pick = band(tree, socket_out(voronoi, "Color"), 0.3, 0.4)
    leaf = math(tree, "MULTIPLY", math(tree, "MULTIPLY", leaf_shape, leaf_pick), litter_zone)
    green = mix(tree, blades, (0.025, 0.045, 0.012), (0.09, 0.13, 0.035))
    grass = mix(tree, math(tree, "MULTIPLY", dry, 0.7), green, (0.15, 0.13, 0.06))
    earth = mix(tree, grain, (0.06, 0.045, 0.03), (0.14, 0.105, 0.07))
    ground = mix(tree, bare, grass, earth)
    leaves = mix(tree, socket_out(voronoi, "Color"), (0.11, 0.07, 0.03), (0.3, 0.2, 0.07))
    albedo = mix(tree, leaf, ground, leaves)
    cover = math(tree, "SUBTRACT", 1.0, bare)
    height = math(tree, "MAXIMUM", math(tree, "MULTIPLY", math(tree, "MULTIPLY", blades, cover), 0.7), math(tree, "MULTIPLY", leaf, 0.6))
    bump = tree.nodes.new("ShaderNodeBump")
    number(bump, "Strength", 0.5)
    number(bump, "Distance", 0.004)
    connect(tree, height, bump, "Height")
    connect(tree, socket_out(bump, "Normal"), shader, "Normal")
    roughness = math(tree, "MULTIPLY_ADD", leaf, -0.15, math(tree, "MULTIPLY_ADD", bare, 0.08, 0.86))
    ao = math(tree, "MULTIPLY_ADD", height, 0.5, math(tree, "MULTIPLY_ADD", cover, -0.2, 0.9))

    bpy.ops.mesh.primitive_plane_add(size=1)
    plane = bpy.context.active_object
    assert plane is not None and isinstance(plane.data, Mesh)
    plane.data.materials.append(material)
    target = cast(ShaderNodeTexImage, tree.nodes.new("ShaderNodeTexImage"))
    tree.nodes.active = target

    def bake(channel: str, source: NodeSocket | None) -> Image:
        image = bpy.data.images.new(f"grass_{channel}", GRASS_SIZE, GRASS_SIZE, alpha=False)
        if channel != "albedo":
            data_space(image)
        target.image = image
        if source is None:
            connect(tree, socket_out(shader, 0), output, "Surface")
        else:
            connect(tree, source, emission, "Color")
            connect(tree, socket_out(emission, 0), output, "Surface")
        bpy.ops.object.bake(type="NORMAL" if source is None else "EMIT", margin=0)
        return image

    save(bake("albedo", albedo))
    save(bake("normal", None))
    pack_orm("grass", bake("rough", roughness), bake("ao", ao), GRASS_SIZE, GRASS_SIZE)
    bpy.data.objects.remove(plane, do_unlink=True)


def bake_images(name: str, color: tuple[float, float, float], roughness: float, scale: float) -> None:
    material = bpy.data.materials.new(name + "_bake")
    tree = shader_tree(material)
    tree.nodes.clear()
    output = tree.nodes.new("ShaderNodeOutputMaterial")
    shader = tree.nodes.new("ShaderNodeBsdfPrincipled")
    emission = tree.nodes.new("ShaderNodeEmission")
    noise = torus_noise(tree, torus(tree), scale, 2.0)
    tint = tree.nodes.new("ShaderNodeMixRGB")
    cast(NodeSocketColor, tint.inputs[1]).default_value = (*(c * 0.75 for c in color), 1.0)
    cast(NodeSocketColor, tint.inputs[2]).default_value = (*(c * 1.25 for c in color), 1.0)
    tree.links.new(socket_out(noise, "Fac"), tint.inputs[0])
    bump = tree.nodes.new("ShaderNodeBump")
    number(bump, "Strength", 0.35)
    number(bump, "Distance", 0.004)
    connect(tree, socket_out(noise, "Fac"), bump, "Height")
    connect(tree, socket_out(bump, "Normal"), shader, "Normal")

    bpy.ops.mesh.primitive_plane_add(size=1)
    plane = bpy.context.active_object
    assert plane is not None and isinstance(plane.data, Mesh)
    plane.data.materials.append(material)
    target = cast(ShaderNodeTexImage, tree.nodes.new("ShaderNodeTexImage"))
    tree.nodes.active = target

    def bake(channel: str, kind: Literal["EMIT", "NORMAL"], source: NodeSocket | None = None) -> Image:
        image = bpy.data.images.new(f"{name}_{channel}", SIZE, SIZE, alpha=False)
        if channel != "albedo":
            data_space(image)
        target.image = image
        if source is None:
            connect(tree, socket_out(shader, 0), output, "Surface")
        else:
            connect(tree, source, emission, "Color")
            connect(tree, socket_out(emission, 0), output, "Surface")
        bpy.ops.object.bake(type=kind, margin=0)
        return image

    save(bake("albedo", "EMIT", socket_out(tint, 0)))
    save(bake("normal", "NORMAL"))
    rough = tree.nodes.new("ShaderNodeMapRange")
    connect(tree, socket_out(noise, "Fac"), rough, "Value")
    number(rough, "To Min", roughness - 0.08)
    number(rough, "To Max", roughness + 0.08)
    rough_image = bake("rough", "EMIT", socket_out(rough, 0))
    ao = tree.nodes.new("ShaderNodeAmbientOcclusion")
    number(ao, "Distance", 0.008)
    bpy.data.objects.remove(plane, do_unlink=True)
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=192, y_subdivisions=192, size=1, calc_uvs=True)
    relief = bpy.context.active_object
    assert relief is not None and isinstance(relief.data, Mesh)
    relief.data.materials.append(material)
    for vertex in relief.data.vertices:
        x, y = vertex.co.x, vertex.co.y
        vertex.co.z = 0.003 * sin(tau * (19 * x + 7 * y)) * cos(tau * (11 * x - 13 * y))
    relief.data.update()
    ao_image = bake("ao", "EMIT", socket_out(ao, "AO"))
    pack_orm(name, rough_image, ao_image, SIZE, SIZE)
    bpy.data.objects.remove(relief, do_unlink=True)


def wall(x0: float, x1: float, y0: float, y1: float, material: int) -> list[Box]:
    boxes = [(0.0, 3.0, 0.0, y0, -0.3, 0.0, material), (0.0, 3.0, y1, 3.0, -0.3, 0.0, material),
             (0.0, x0, y0, y1, -0.3, 0.0, material), (x1, 3.0, y0, y1, -0.3, 0.0, material)]
    return [b for b in boxes if b[1] > b[0] and b[3] > b[2]]


def frame(x0: float, x1: float, y0: float, y1: float, width: float, material: int) -> list[Box]:
    return [(x0, x1, y0, y0 + width, -0.15, -0.09, material), (x0, x1, y1 - width, y1, -0.15, -0.09, material),
            (x0, x0 + width, y0, y1, -0.15, -0.09, material), (x1 - width, x1, y0, y1, -0.15, -0.09, material)]


def window(x0: float, x1: float, y0: float, y1: float, width: float, material: int, face: int) -> list[Box]:
    middle = (x0 + x1) / 2
    return [*wall(x0, x1, y0, y1, face), (x0, x1, y0, y1, -0.17, -0.15, GLASS), *frame(x0, x1, y0, y1, width, material),
            (middle - width / 2, middle + width / 2, y0, y1, -0.15, -0.09, material),
            (x0 - 0.05, x1 + 0.05, y0 - 0.05, y0, -0.15, 0.05, SILL)]


def door(x0: float, x1: float, height: float, face: int) -> list[Box]:
    return [*wall(x0, x1, 0.0, height, face), (x0, x1, 0.0, height, -0.17, -0.12, DOOR),
            (x0 + 0.12, x1 - 0.12, 1.0, height - 0.25, -0.12, -0.11, GLASS),
            ((x0 + x1) / 2 - 0.03, (x0 + x1) / 2 + 0.03, 0.0, height, -0.12, -0.1, DOOR)]


def ribs(material: int, rib: int, step: float, width: float, depth: float) -> list[Box]:
    count = int(2.7 / step) + 1
    return [(0.0, 3.0, 0.0, 3.0, -0.3, 0.0, material)] + [
        (0.15 + i * step, 0.15 + i * step + width, 0.0, 3.0, 0.0, depth, rib) for i in range(count)
        if 0.15 + i * step + width <= 2.86]


BLOC: tuple[list[Box], ...] = (
    window(0.75, 2.25, 0.9, 2.4, 0.07, PVC, PLASTER),
    window(0.75, 2.25, 0.9, 2.4, 0.09, WOOD, PLASTER) + [(0.75, 2.25, 1.95, 2.04, -0.15, -0.09, WOOD)],
    window(1.15, 1.85, 1.5, 2.7, 0.06, PVC, PLASTER),
    door(0.6, 2.0, 2.35, PLASTER) + [(2.0, 2.4, 0.0, 2.35, -0.17, -0.15, GLASS), *frame(2.0, 2.4, 0.0, 2.35, 0.05, ALUMINIUM)],
    [(0.0, 3.0, 0.0, 3.0, -0.3, 0.0, PLASTER)],
    [*wall(1.3, 1.7, 0.35, 0.6, CONCRETE), (1.3, 1.7, 0.35, 0.6, -0.2, -0.15, GRILLE)]
    + [(1.33 + i * 0.1, 1.37 + i * 0.1, 0.35, 0.6, -0.15, -0.1, ALUMINIUM) for i in range(4)],
    ribs(PLASTER, RIB_PLASTER, 0.25, 0.08, 0.03),
    [(0.0, 3.0, 0.0, 3.0, -0.12, -0.08, GLASS)] + [(x, x + 0.1, 0.0, 3.0, -0.08, 0.0, PVC) for x in (0.0, 0.95, 1.95, 2.9)]
    + [(0.0, 3.0, y, y + 0.08, -0.08, 0.0, PVC) for y in (0.0, 2.92)],
)

OTHER: tuple[list[Box], ...] = (
    ribs(METAL, RIB_METAL, 0.2, 0.06, 0.025),
    [*wall(0.1, 2.9, 1.1, 2.3, METAL), (0.1, 2.9, 1.1, 2.3, -0.17, -0.15, GLASS), *frame(0.1, 2.9, 1.1, 2.3, 0.05, ALUMINIUM)]
    + [(x, x + 0.06, 1.1, 2.3, -0.15, -0.09, ALUMINIUM) for x in (0.97, 1.97)],
    [*wall(0.15, 2.85, 0.2, 2.75, PLASTER), (0.15, 2.85, 0.2, 2.75, -0.17, -0.15, GLASS),
     *frame(0.15, 2.85, 0.2, 2.75, 0.06, ALUMINIUM), (1.47, 1.53, 0.2, 2.75, -0.15, -0.09, ALUMINIUM),
     (0.15, 2.85, 2.2, 2.26, -0.15, -0.09, ALUMINIUM)],
    window(0.9, 2.1, 0.9, 2.25, 0.06, PVC, PLASTER),
    door(1.0, 2.0, 2.2, PLASTER),
    [(0.0, 3.0, 0.0, 3.0, -0.3, 0.0, CONCRETE)],
    [(0.0, 3.0, 0.0, 3.0, -0.3, 0.0, PLASTER)],
    [(0.0, 3.0, 0.0, 3.0, -0.3, 0.0, PLASTER)],
)


class Part:
    def __init__(self, name: str, color: tuple[float, float, float], roughness: float, noisy: bool) -> None:
        self.material = bpy.data.materials.new("atlas_" + name)
        tree = shader_tree(self.material)
        tree.nodes.clear()
        self.tree = tree
        self.output = tree.nodes.new("ShaderNodeOutputMaterial")
        self.shader = tree.nodes.new("ShaderNodeBsdfPrincipled")
        self.emission = tree.nodes.new("ShaderNodeEmission")
        tint = tree.nodes.new("ShaderNodeMixRGB")
        cast(NodeSocketColor, tint.inputs[1]).default_value = (*(c * 0.93 for c in color), 1.0)
        cast(NodeSocketColor, tint.inputs[2]).default_value = (*(c * (1.05 if noisy else 0.93) for c in color), 1.0)
        noise = cast(ShaderNodeTexNoise, tree.nodes.new("ShaderNodeTexNoise"))
        number(noise, "Scale", 9.0)
        number(noise, "Detail", 4.0)
        tree.links.new(socket_out(noise, "Fac"), tint.inputs[0])
        self.albedo = socket_out(tint, 0)
        connect(tree, self.albedo, self.shader, "Base Color")
        rough = tree.nodes.new("ShaderNodeValue")
        cast(NodeSocketFloat, socket_out(rough, 0)).default_value = roughness
        self.roughness = socket_out(rough, 0)
        connect(tree, self.roughness, self.shader, "Roughness")
        if not noisy:
            bevel = tree.nodes.new("ShaderNodeBevel")
            number(bevel, "Radius", 0.02)
            connect(tree, socket_out(bevel, "Normal"), self.shader, "Normal")
        ao = cast(ShaderNodeAmbientOcclusion, tree.nodes.new("ShaderNodeAmbientOcclusion"))
        ao.only_local = True
        ao.samples = 32
        number(ao, "Distance", 0.25)
        self.ao = socket_out(ao, "AO")

    def mode(self, channel: str) -> None:
        if channel == "normal":
            connect(self.tree, socket_out(self.shader, 0), self.output, "Surface")
            return
        source = {"albedo": self.albedo, "rough": self.roughness, "ao": self.ao}[channel]
        connect(self.tree, source, self.emission, "Color")
        connect(self.tree, socket_out(self.emission, 0), self.output, "Surface")


def link(obj: Object) -> None:
    scene = bpy.context.scene
    assert scene is not None
    scene.collection.objects.link(obj)


def bake_atlas(name: str, columns: tuple[list[Box], ...]) -> None:
    parts = [Part(*p) for p in PARTS]
    vertices: list[tuple[float, float, float]] = []
    faces: list[tuple[int, int, int, int]] = []
    indices: list[int] = []
    for col, boxes in enumerate(columns):
        for x0, x1, y0, y1, z0, z1, material in boxes:
            base = len(vertices)
            x0, x1 = x0 + col * 3, x1 + col * 3
            vertices += [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
                         (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
            for a, b, c, d in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
                faces.append((base + a, base + b, base + c, base + d))
                indices.append(material)
    mesh = bpy.data.meshes.new(name + "_relief")
    mesh.from_pydata(vertices, [], faces)
    for part in parts:
        mesh.materials.append(part.material)
    for polygon, material in zip(mesh.polygons, indices, strict=True):
        polygon.material_index = material
    relief = bpy.data.objects.new(name + "_relief", mesh)
    link(relief)

    width = 3.0 * len(columns)
    plane_mesh = bpy.data.meshes.new(name + "_plane")
    plane_mesh.from_pydata([(0.0, 0.0, 0.0), (width, 0.0, 0.0), (width, 3.0, 0.0), (0.0, 3.0, 0.0)], [], [(0, 1, 2, 3)])
    layer = plane_mesh.uv_layers.new(name="UVMap")
    assert layer is not None
    for loop, uv in zip(layer.uv, ((0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)), strict=True):
        loop.vector = uv
    target_material = bpy.data.materials.new(name + "_target")
    tree = shader_tree(target_material)
    target = cast(ShaderNodeTexImage, tree.nodes.new("ShaderNodeTexImage"))
    tree.nodes.active = target
    plane_mesh.materials.append(target_material)
    plane = bpy.data.objects.new(name + "_plane", plane_mesh)
    link(plane)
    view_layer = bpy.context.view_layer
    assert view_layer is not None
    bpy.ops.object.select_all(action="DESELECT")
    relief.select_set(True)
    plane.select_set(True)
    view_layer.objects.active = plane

    def bake(channel: str) -> Image:
        image = bpy.data.images.new(f"{name}_{channel}", COLUMN * len(columns), COLUMN, alpha=False)
        if channel != "albedo":
            data_space(image)
        target.image = image
        for part in parts:
            part.mode(channel)
        bpy.ops.object.bake(type="NORMAL" if channel == "normal" else "EMIT", use_selected_to_active=True,
                            cage_extrusion=0.25, max_ray_distance=0.6, margin=0)
        return image

    save(bake("albedo"))
    save(bake("normal"))
    rough = bake("rough")
    ao = bake("ao")
    pack_orm(name, rough, ao, COLUMN * len(columns), COLUMN)
    bpy.data.objects.remove(relief, do_unlink=True)
    bpy.data.objects.remove(plane, do_unlink=True)


def map_paths(name: str) -> tuple[Path, Path, Path]:
    scan = SCAN_MAPS.get(name)
    if scan is None:
        return OUT / f"{name}_albedo.png", OUT / f"{name}_normal.png", OUT / f"{name}_orm.png"
    folder = SCANS / scan
    return folder / f"{scan}_diff_2k.jpg", folder / f"{scan}_nor_gl_2k.jpg", folder / f"{scan}_arm_2k.jpg"


def apply_maps(material: Material, name: str) -> None:
    albedo_path, normal_path, orm_path = map_paths(name)
    tree = shader_tree(material)
    tree.nodes.clear()
    output = tree.nodes.new("ShaderNodeOutputMaterial")
    shader = tree.nodes.new("ShaderNodeBsdfPrincipled")
    connect(tree, socket_out(shader, 0), output, "Surface")
    albedo = cast(ShaderNodeTexImage, tree.nodes.new("ShaderNodeTexImage"))
    albedo.image = load_image(albedo_path, False)
    connect(tree, socket_out(albedo, "Color"), shader, "Base Color")
    normal = cast(ShaderNodeTexImage, tree.nodes.new("ShaderNodeTexImage"))
    normal.image = load_image(normal_path, True)
    normal_map = tree.nodes.new("ShaderNodeNormalMap")
    connect(tree, socket_out(normal, "Color"), normal_map, "Color")
    connect(tree, socket_out(normal_map, 0), shader, "Normal")
    orm = cast(ShaderNodeTexImage, tree.nodes.new("ShaderNodeTexImage"))
    orm.image = load_image(orm_path, True)
    separate = tree.nodes.new("ShaderNodeSeparateColor")
    connect(tree, socket_out(orm, "Color"), separate, "Color")
    connect(tree, socket_out(separate, "Green"), shader, "Roughness")
    connect(tree, socket_out(separate, "Blue"), shader, "Metallic")
    settings = bpy.data.node_groups.get("glTF Material Output")
    if settings is None:
        settings = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
        interface = settings.interface
        assert interface is not None
        interface.new_socket(name="Occlusion", in_out="INPUT")
    assert isinstance(settings, ShaderNodeTree)
    group = cast(ShaderNodeGroup, tree.nodes.new("ShaderNodeGroup"))
    group.node_tree = settings
    connect(tree, socket_out(separate, "Red"), group, "Occlusion")


def main() -> None:
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    scene = bpy.context.scene
    assert scene is not None
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 4
    for name, color, roughness, scale in (
        ("road_markings", (0.72, 0.72, 0.69), 0.6, 7.0),
        ("footways", (0.36, 0.34, 0.31), 0.69, 21.0),
        ("curbs", (0.46, 0.44, 0.40), 0.73, 24.0),
        ("roofs", (0.1, 0.1, 0.1), 0.9, 25.0),
    ):
        bake_images(name, color, roughness, scale)
    bake_grass()
    scene.cycles.samples = 16
    bake_atlas("facade_bloc", BLOC)
    bake_atlas("facade_other", OTHER)
    bpy.ops.import_scene.gltf(filepath=str(OUT / "world.raw.glb"), import_pack_images=True)
    for name in ("roads", "road_markings", "footways", "curbs", "roofs", "facade_bloc", "facade_other", "grass"):
        material = bpy.data.materials.get(name)
        if material is not None:
            apply_maps(material, name)
    raw = (OUT / "world.raw.glb").read_bytes()
    length = int.from_bytes(raw[12:16], "little")
    gltf = cast(dict[str, list[dict[str, dict[str, list[float]]]]], json.loads(raw[20:20 + length]))
    scene["start"] = gltf["scenes"][0]["extras"]["start"]
    bpy.ops.export_scene.gltf(filepath=str(OUT / "world.baked.glb"), export_format="GLB", export_extras=True,
                              export_vertex_color="ACTIVE")


if __name__ == "__main__":
    main()
