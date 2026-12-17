#!/usr/bin/env python3
"""Restore the authored opacity omitted from the Remy FBX-to-GLB import.

Usage: python3 scripts/restore-remy-opacity.py source.fbx input.glb output.glb
Requires Pillow, like the other character asset preparation scripts.
"""

import io
import json
import struct
import sys
from pathlib import Path

from PIL import Image

PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"


def source_mask(fbx, filename):
    filename_offset = fbx.index(filename.encode("ascii"))
    texture_offset = fbx.index(PNG_SIGNATURE, filename_offset, filename_offset + 2048)
    with Image.open(io.BytesIO(fbx[texture_offset:])) as mask:
        return mask.getchannel("R")


def material_image_view(gltf, material_name):
    material = next(entry for entry in gltf["materials"] if entry["name"] == material_name)
    texture = gltf["textures"][material["pbrMetallicRoughness"]["baseColorTexture"]["index"]]
    image = gltf["images"][texture["extensions"]["EXT_texture_webp"]["source"]]
    return material, image["bufferView"]


def masked_webp(original, mask):
    with Image.open(io.BytesIO(original)) as image:
        rgba = image.convert("RGBA")
    if rgba.size != mask.size:
        mask = mask.resize(rgba.size, Image.Resampling.LANCZOS)
    rgba.putalpha(mask)
    output = io.BytesIO()
    rgba.save(output, "WEBP", quality=94, method=6, alpha_quality=100, exact=True)
    return output.getvalue()


def restore_opacity(fbx, original):
    magic, version, _ = struct.unpack_from("<4sII", original)
    if (magic, version) != (b"glTF", 2):
        raise ValueError("Expected a glTF 2 GLB")
    json_length, json_type = struct.unpack_from("<I4s", original, 12)
    binary_length, binary_type = struct.unpack_from("<I4s", original, 20 + json_length)
    end = 28 + json_length + binary_length
    if json_type != b"JSON" or binary_type != b"BIN\0" or end != len(original):
        raise ValueError("Expected one JSON chunk and one BIN chunk")
    gltf = json.loads(original[20:20 + json_length])
    binary = original[28 + json_length:end]
    if len(gltf["buffers"]) != 1:
        raise ValueError("Expected one embedded buffer")

    patches = {}
    for material_name, mask_file in (
        ("Hairmat", "Remy_Hair_Opacity.png"),
        ("Bodymat", "Remy_Body_Opacity.png"),
    ):
        material, index = material_image_view(gltf, material_name)
        view = gltf["bufferViews"][index]
        offset = view.get("byteOffset", 0)
        patches[index] = masked_webp(
            binary[offset:offset + view["byteLength"]],
            source_mask(fbx, mask_file),
        )
        if material_name == "Hairmat":
            material["alphaMode"] = "MASK"
            material["alphaCutoff"] = 0.47

    rebuilt = bytearray()
    last = 0
    views = sorted(enumerate(gltf["bufferViews"]), key=lambda item: item[1].get("byteOffset", 0))
    for index, view in views:
        offset, length = view.get("byteOffset", 0), view["byteLength"]
        if offset < last:
            raise ValueError("Unexpected overlapping buffer views")
        rebuilt.extend(binary[last:offset])
        rebuilt.extend(b"\0" * ((-len(rebuilt)) % 4))
        view["byteOffset"] = len(rebuilt)
        payload = patches.get(index, binary[offset:offset + length])
        view["byteLength"] = len(payload)
        rebuilt.extend(payload)
        last = offset + length
    rebuilt.extend(binary[last:])
    rebuilt.extend(b"\0" * ((-len(rebuilt)) % 4))
    gltf["buffers"][0]["byteLength"] = len(rebuilt)
    metadata = json.dumps(gltf, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    metadata += b" " * ((-len(metadata)) % 4)
    return (
        struct.pack("<4sII", b"glTF", 2, 28 + len(metadata) + len(rebuilt))
        + struct.pack("<I4s", len(metadata), b"JSON")
        + metadata
        + struct.pack("<I4s", len(rebuilt), b"BIN\0")
        + rebuilt
    )


if __name__ == "__main__":
    source, input_model, output_model = map(Path, sys.argv[1:])
    output_model.write_bytes(restore_opacity(source.read_bytes(), input_model.read_bytes()))
