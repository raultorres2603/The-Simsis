"""TASK-089: face shapes, teeth, tongue and eye centres for the two shipped bodies.

Runs inside Blender with the MPFB extension (see scripts/makehuman/README.md):

    blender --background --python-exit-code 1 --python scripts/makehuman/build_face.py -- \
        <config.json> <library root> <output dir> <male|female>

The body is built again from the same settings as in `build_meshes.py`, so its vertices are those of the
shipped file. Every shape of `face.json` is loaded on it, the eyelashes, eyebrows, teeth and tongue are
fitted to the changed body, and the movement of each vertex is written to `<sex>/face.json` for
`upgrade-bodies.mjs`. Nothing here writes into the repository.
"""

import glob
import importlib
import json
import os
import sys

import bpy

CONFIG, LIBRARY, OUT, SEX = sys.argv[sys.argv.index("--") + 1 :][:4]
MPFB = "bl_ext.user_default.mpfb"
HumanService = importlib.import_module(MPFB + ".services.humanservice").HumanService
TargetService = importlib.import_module(MPFB + ".services.targetservice").TargetService
ClothesService = importlib.import_module(MPFB + ".services.clothesservice").ClothesService
Mhclo = importlib.import_module(MPFB + ".entities.clothes.mhclo").Mhclo

BODY_VERTICES = 13380
# Metres. Smaller movements cannot be seen and would only make the file bigger.
STILL = 0.00002

here = os.path.dirname(os.path.abspath(__file__))
config = json.load(open(CONFIG, encoding="utf-8"))
face = json.load(open(os.path.join(here, "face.json"), encoding="utf-8"))
items = {item["id"]: item for item in config["items"]}

for existing in list(bpy.data.objects):
    bpy.data.objects.remove(existing)

macro = TargetService.get_default_macro_info_dict()
macro.update(config["bodies"][SEX]["macro"])
body = HumanService.create_human(macro_detail_dict=macro)
for target in config["bodies"][SEX].get("targets", []):
    TargetService.load_target(body, os.path.join(LIBRARY, target["path"]), weight=target["weight"])
rig = HumanService.add_builtin_rig(body, "mixamo")



def mhclo_of(source):
    folder = os.path.join(LIBRARY, items[source]["folder"] if source in items else source)
    return sorted(glob.glob(os.path.join(glob.escape(folder), "*.mhclo")))[0]


parts = {}
for name, source in face["parts"].items():
    path = mhclo_of(source)
    kind = {"Teeth": "Teeth", "Tongue": "Tongue", "Eyes": "Eyes"}.get(name, "Clothes")
    parts[name] = (path, HumanService.add_mhclo_asset(path, body, asset_type=kind, subdiv_levels=0))


def shape_of(obj):
    """Vertices of an object as it is now, in glTF axes and metres."""
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    hidden = [m for m in obj.modifiers if m.show_viewport]
    for modifier in hidden:
        modifier.show_viewport = False
    mesh = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    points = [obj.matrix_world @ v.co for v in mesh.vertices]
    for modifier in hidden:
        modifier.show_viewport = True
    del graph
    return [(p.x, p.z, -p.y) for p in points]


def refit():
    for path, obj in parts.values():
        mhclo = Mhclo()
        mhclo.load(path)
        mhclo.clothes = obj
        ClothesService.fit_clothes_to_human(obj, body, mhclo, set_parent=False)


def everything():
    refit()
    shapes = {name: shape_of(obj) for name, (_, obj) in parts.items()}
    shapes["Body"] = shape_of(body)[:BODY_VERTICES]
    return shapes


def movement(before, after):
    moved = {}
    for name, points in after.items():
        rows = []
        for i, (a, b) in enumerate(zip(before[name], points)):
            delta = [b[k] - a[k] for k in range(3)]
            if max(map(abs, delta)) > STILL:
                rows.append([i, *(round(d, 6) for d in delta)])
        if rows:
            moved[name] = rows
    return moved


neutral = everything()
result = {"neutral": {}, "faces": {}, "uvs": {}, "shapes": {}, "eyes": {}}
for name in ("Teeth", "Tongue"):
    mesh = parts[name][1].data
    mesh.calc_loop_triangles()
    uv = mesh.uv_layers.active.data
    result["faces"][name] = [list(t.vertices) for t in mesh.loop_triangles]
    result["uvs"][name] = [[[round(c, 5) for c in uv[loop].uv] for loop in t.loops] for t in mesh.loop_triangles]
for name, points in neutral.items():
    result["neutral"][name] = [[round(c, 6) for c in p] for p in points]
for side, sign in (("Left", 1), ("Right", -1)):
    ball = [p for p in neutral["Eyes"] if p[0] * sign > 0]
    low, high = ([f(p[k] for p in ball) for k in range(3)] for f in (min, max))
    result["eyes"][side] = {"center": [(a + b) / 2 for a, b in zip(low, high)], "size": [b - a for a, b in zip(low, high)]}

for shape in face["shapes"]:
    loaded = []
    for target in shape["targets"]:
        root = LIBRARY if not target["path"].startswith("mpfb:") else os.path.join(
            os.path.dirname(importlib.import_module(MPFB).__file__), "data", "targets")
        path = os.path.join(root, target["path"].removeprefix("mpfb:"))
        TargetService.load_target(body, path, weight=target.get("weight", 1.0), name="face-" + str(len(loaded)))
        loaded.append("face-" + str(len(loaded)))
    result["shapes"][shape["name"]] = movement(neutral, everything())
    for key in loaded:
        body.shape_key_remove(body.data.shape_keys.key_blocks[key])
    print("SHAPE", SEX, shape["name"], {k: len(v) for k, v in result["shapes"][shape["name"]].items()}, flush=True)

os.makedirs(os.path.join(OUT, SEX), exist_ok=True)
with open(os.path.join(OUT, SEX, "face.json"), "w", encoding="utf-8") as handle:
    json.dump(result, handle)
print("WROTE", SEX)
