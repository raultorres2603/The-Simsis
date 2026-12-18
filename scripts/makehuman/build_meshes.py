"""TASK-062: fit MakeHuman assets to the two game bodies and dump raw skinned meshes.

Runs inside Blender with the MPFB extension (see scripts/makehuman/README.md):

    blender --background --python-exit-code 1 --python scripts/makehuman/build_meshes.py -- \
        <config.json> <library root> <output dir> <male|female>

Nothing here writes into the repository. For the body and for every catalog
item it writes `<id>.json` (metadata) and `<id>.bin` (float32/uint32 buffers)
that `pack.mjs` turns into GLB files on the game's own skeletons. The library
holds untrusted downloads: it is only read as mesh, material and image data.
"""

import array
import glob
import importlib
import json
import math
import os
import sys
import traceback

import bpy
from mathutils.bvhtree import BVHTree

CONFIG, LIBRARY, OUT, SEX = sys.argv[sys.argv.index("--") + 1 :][:4]
MPFB = "bl_ext.user_default.mpfb"
HumanService = importlib.import_module(MPFB + ".services.humanservice").HumanService
TargetService = importlib.import_module(MPFB + ".services.targetservice").TargetService

# The MakeHuman base mesh: vertices from here on are clothing helpers, not body.
BODY_VERTICES = 13380
MAX_INFLUENCES = 4

config = json.load(open(CONFIG, encoding="utf-8"))
out_dir = os.path.join(OUT, SEX)
os.makedirs(out_dir, exist_ok=True)


def find(folder, extension):
    matches = sorted(glob.glob(os.path.join(glob.escape(os.path.join(LIBRARY, folder)), "*." + extension)))
    if not matches:
        raise FileNotFoundError(f"{folder}: no .{extension}")
    return matches[0]


def bake(obj):
    """Applies morphs and drops masks so the object is plain skinned geometry."""
    bpy.context.view_layer.objects.active = obj
    for other in bpy.context.selected_objects:
        other.select_set(False)
    obj.select_set(True)
    if obj.data.shape_keys:
        bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
    for modifier in list(obj.modifiers):
        if modifier.type in ("MASK", "SUBSURF"):
            obj.modifiers.remove(modifier)


def mhclo_info(path):
    """Delete ranges and texture references from the text .mhclo/.mhmat files."""
    deleted, material, reading = [], None, False
    for line in open(path, encoding="utf-8", errors="replace"):
        words = line.split()
        if not words:
            continue
        if words[0] == "delete_verts":
            reading = True
            continue
        if words[0] == "material" and len(words) > 1:
            material = " ".join(words[1:])
        if reading:
            i = 0
            while i < len(words):
                if not words[i].isdigit():
                    break
                start = int(words[i])
                if i + 2 < len(words) and words[i + 1] == "-" and words[i + 2].isdigit():
                    deleted.extend(range(start, int(words[i + 2]) + 1))
                    i += 3
                else:
                    deleted.append(start)
                    i += 1
    info = {}
    folder = os.path.dirname(path)
    candidates = [os.path.join(folder, material)] if material else []
    candidates += sorted(glob.glob(os.path.join(glob.escape(folder), "*.mhmat")))
    for candidate in candidates:
        if not os.path.isfile(candidate):
            continue
        for line in open(candidate, encoding="utf-8", errors="replace"):
            words = line.split()
            if len(words) < 2:
                continue
            key = words[0]
            if key in ("diffuseTexture", "normalmapTexture", "transparencymapTexture"):
                texture = os.path.join(os.path.dirname(candidate), " ".join(words[1:]))
                if os.path.isfile(texture):
                    info[key] = os.path.realpath(texture)
            elif key in ("diffuseColor", "shininess", "opacity", "transparent", "metallic", "roughness"):
                info[key] = words[1:]
        break
    return [v for v in deleted if v < BODY_VERTICES], info


def dump(obj, name, extra, keep_faces=None, vertex_ids=False):
    """Writes one object: split vertices, normals, UVs and four bone weights."""
    mesh = obj.data
    mesh.calc_loop_triangles()
    normals = mesh.corner_normals
    uv_layer = mesh.uv_layers.active
    uvs = uv_layer.data if uv_layer else None
    groups = [g.name for g in obj.vertex_groups]
    bones = {b.name for b in rig.data.bones}
    joint_names = sorted(bones)
    joint_index = {n: i for i, n in enumerate(joint_names)}
    group_joint = [joint_index.get(n, -1) for n in groups]
    weights = []
    for vertex in mesh.vertices:
        pairs = sorted(
            ((g.weight, group_joint[g.group]) for g in vertex.groups if group_joint[g.group] >= 0 and g.weight > 0),
            reverse=True,
        )[:MAX_INFLUENCES]
        total = sum(w for w, _ in pairs)
        weights.append([(w / total, j) for w, j in pairs] if total > 0 else [])
    lookup, position, normal, uv, joints, weight, ids, index = {}, [], [], [], [], [], [], []
    material_index = []
    world = obj.matrix_world
    rotation = world.to_3x3()
    for triangle in mesh.loop_triangles:
        if keep_faces is not None and not keep_faces(triangle.vertices):
            continue
        for loop in triangle.loops:
            v = mesh.loops[loop].vertex_index
            n = rotation @ normals[loop].vector
            t = uvs[loop].uv if uvs else (0.0, 0.0)
            key = (v, round(n.x, 3), round(n.y, 3), round(n.z, 3), round(t[0], 5), round(t[1], 5))
            slot = lookup.get(key)
            if slot is None:
                slot = lookup[key] = len(ids)
                p = world @ mesh.vertices[v].co
                # Blender Z-up to glTF Y-up.
                position.extend((p.x, p.z, -p.y))
                normal.extend((n.x, n.z, -n.y))
                uv.extend((t[0], 1.0 - t[1]))
                pairs = weights[v] + [(0.0, 0)] * (MAX_INFLUENCES - len(weights[v]))
                weight.extend(w for w, _ in pairs)
                joints.extend(j for _, j in pairs)
                ids.append(v)
            index.append(slot)
        material_index.append(triangle.material_index)
    blob = b"".join(
        (
            array.array("f", position).tobytes(),
            array.array("f", normal).tobytes(),
            array.array("f", uv).tobytes(),
            array.array("f", weight).tobytes(),
            array.array("I", joints).tobytes(),
            array.array("I", ids).tobytes(),
            array.array("I", index).tobytes(),
        )
    )
    with open(os.path.join(out_dir, name + ".bin"), "wb") as handle:
        handle.write(blob)
    meta = {
        "id": name,
        "vertices": len(ids),
        "indices": len(index),
        "joints": joint_names,
        "unweighted": sum(1 for w in weights if not w),
        "materials": len(set(material_index)),
        **extra,
    }
    with open(os.path.join(out_dir, name + ".json"), "w", encoding="utf-8") as handle:
        json.dump(meta, handle)
    print("DUMPED", name, len(ids), len(index) // 3, flush=True)


for existing in list(bpy.data.objects):
    bpy.data.objects.remove(existing)

macro = TargetService.get_default_macro_info_dict()
macro.update(config["bodies"][SEX]["macro"])
body = HumanService.create_human(macro_detail_dict=macro)
for target in config["bodies"][SEX].get("targets", []):
    TargetService.load_target(body, os.path.join(LIBRARY, target["path"]), weight=target["weight"])
rig = HumanService.add_builtin_rig(body, "mixamo")

joints = {}
for bone in rig.data.bones:
    head = rig.matrix_world @ bone.head_local
    tail = rig.matrix_world @ bone.tail_local
    joints[bone.name] = {
        "head": [head.x, head.z, -head.y],
        "tail": [tail.x, tail.z, -tail.y],
        "parent": bone.parent.name if bone.parent else None,
    }

only = set(filter(None, os.environ.get("MH_ONLY", "").split(",")))
failed = {}
fitted = []
for item in config["items"]:
    if SEX not in item.get("bodies", ["male", "female"]) or (only and item["id"] not in only):
        continue
    if not only and os.path.isfile(os.path.join(out_dir, item["id"] + ".json")) and os.environ.get("MH_RESUME"):
        continue
    try:
        path = os.path.join(LIBRARY, item["mhclo"]) if item.get("mhclo") else find(item["folder"], "mhclo")
        deleted, info = mhclo_info(path)
        obj = HumanService.add_mhclo_asset(
            path, body, asset_type=item.get("type", "Clothes"), subdiv_levels=0, material_type="MAKESKIN"
        )
        fitted.append((item, obj, deleted, info))
    except Exception as error:  # one broken community asset must not stop the batch
        failed[item["id"]] = repr(error)
        traceback.print_exc()

bake(body)
for _, obj, _, _ in fitted:
    bake(obj)

graph = bpy.context.evaluated_depsgraph_get()
rig.data.pose_position = "REST"
bpy.context.view_layer.update()
vertex_normals = [v.normal.copy() for v in body.data.vertices]

if not only or "body" in only:
    dump(
        body,
        "body",
        {"rig": joints},
        keep_faces=lambda vertices: all(v < BODY_VERTICES for v in vertices),
    )

for item, obj, deleted, info in fitted:
    try:
        hidden = set(deleted)
        if item.get("hides", True) and item.get("type", "Clothes") == "Clothes":
            tree = BVHTree.FromObject(obj, graph)
            reach = item.get("hideReach", 0.05) * 1.0
            for v in range(BODY_VERTICES):
                if v in hidden:
                    continue
                n = vertex_normals[v]
                # A ray slightly inside the skin, outwards: covered skin meets the cloth.
                if tree.ray_cast(body.data.vertices[v].co - n * 0.006, n, reach)[0] is not None:
                    hidden.add(v)
        dump(obj, item["id"], {"hidden": sorted(hidden), "material": info})
    except Exception as error:
        failed[item["id"]] = repr(error)
        traceback.print_exc()

with open(os.path.join(out_dir, "_failed.json"), "w", encoding="utf-8") as handle:
    json.dump(failed, handle, indent=2)
print("FAILED", json.dumps(failed), flush=True)
