import json
from array import array
from math import cos, sin, tau
from pathlib import Path
from typing import Literal, cast

import bpy
from bpy.types import (
    Image, Material, Mesh, Node, NodeSocket, NodeSocketColor, NodeSocketFloat,
    ShaderNodeGroup, ShaderNodeMath, ShaderNodeTexImage, ShaderNodeTexNoise, ShaderNodeTree,
)

OUT = Path("out").resolve()
SIZE = 1024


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


def load_image(name: str, data: bool) -> Image:
    image = bpy.data.images.load(str(OUT / f"{name}.png"))
    if data:
        data_space(image)
    image.pack()
    return image


def bake_images(name: str, color: tuple[float, float, float], roughness: float, scale: float) -> None:
    material = bpy.data.materials.new(name + "_bake")
    tree = shader_tree(material)
    tree.nodes.clear()
    output = tree.nodes.new("ShaderNodeOutputMaterial")
    shader = tree.nodes.new("ShaderNodeBsdfPrincipled")
    emission = tree.nodes.new("ShaderNodeEmission")
    uv = tree.nodes.new("ShaderNodeTexCoord")
    separate = tree.nodes.new("ShaderNodeSeparateXYZ")
    connect(tree, socket_out(uv, "UV"), separate, "Vector")
    noise = cast(ShaderNodeTexNoise, tree.nodes.new("ShaderNodeTexNoise"))
    noise.noise_dimensions = "4D"
    number(noise, "Scale", scale)
    number(noise, "Detail", 2.0)
    torus = tree.nodes.new("ShaderNodeCombineXYZ")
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
        connect(tree, socket_out(wave, 0), noise if channel == "W" else torus, channel)
    connect(tree, socket_out(torus, 0), noise, "Vector")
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

    def save(image: Image) -> None:
        image.filepath_raw = str(OUT / f"{image.name}.png")
        image.file_format = "PNG"
        image.save()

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
    rough_pixels = array("f", rough_image.pixels[:])
    ao_pixels = ao_image.pixels[:]
    count = len(rough_pixels)
    for i in range(0, count, 4):
        rough_pixels[i] = ao_pixels[i]
        rough_pixels[i + 2] = 0.0
        rough_pixels[i + 3] = 1.0
    orm = bpy.data.images.new(f"{name}_orm", SIZE, SIZE, alpha=False)
    data_space(orm)
    orm.pixels[:] = rough_pixels
    save(orm)
    bpy.data.objects.remove(relief, do_unlink=True)


def apply_maps(material: Material, name: str) -> None:
    tree = shader_tree(material)
    tree.nodes.clear()
    output = tree.nodes.new("ShaderNodeOutputMaterial")
    shader = tree.nodes.new("ShaderNodeBsdfPrincipled")
    connect(tree, socket_out(shader, 0), output, "Surface")
    albedo = cast(ShaderNodeTexImage, tree.nodes.new("ShaderNodeTexImage"))
    albedo.image = load_image(f"{name}_albedo", False)
    connect(tree, socket_out(albedo, "Color"), shader, "Base Color")
    normal = cast(ShaderNodeTexImage, tree.nodes.new("ShaderNodeTexImage"))
    normal.image = load_image(f"{name}_normal", True)
    normal_map = tree.nodes.new("ShaderNodeNormalMap")
    connect(tree, socket_out(normal, "Color"), normal_map, "Color")
    connect(tree, socket_out(normal_map, 0), shader, "Normal")
    orm = cast(ShaderNodeTexImage, tree.nodes.new("ShaderNodeTexImage"))
    orm.image = load_image(f"{name}_orm", True)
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
        ("roads", (0.075, 0.073, 0.07), 0.82, 29.0),
        ("footways", (0.36, 0.34, 0.31), 0.69, 21.0),
        ("curbs", (0.46, 0.44, 0.40), 0.73, 24.0),
    ):
        bake_images(name, color, roughness, scale)
    bpy.ops.import_scene.gltf(filepath=str(OUT / "world.raw.glb"), import_pack_images=True)
    for name in ("roads", "footways", "curbs"):
        material = bpy.data.materials.get(name)
        if material is not None:
            apply_maps(material, name)
    raw = (OUT / "world.raw.glb").read_bytes()
    length = int.from_bytes(raw[12:16], "little")
    gltf = cast(dict[str, list[dict[str, dict[str, list[float]]]]], json.loads(raw[20:20 + length]))
    scene["start"] = gltf["scenes"][0]["extras"]["start"]
    bpy.ops.export_scene.gltf(filepath=str(OUT / "world.baked.glb"), export_format="GLB", export_extras=True)


main()
