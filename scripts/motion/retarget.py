"""TASK-089: moves chosen Kimodo takes and Mixamo files onto the game's skeleton, cleans them and cuts the clips.

    blender --background --python-exit-code 1 --python scripts/motion/retarget.py -- \\
        MOTIONS_JSON CANDIDATES MIXAMO_FOLDER RIG_JSON OUT_JSON

`RIG_JSON` is written by `pack-locomotion.mjs --rig`. Each entry of `clips` in the spec names a take
and a window. The root's path is taken out of the clip, so the game stays in charge of where a
character is, but it is kept next to it: distance, heading and which foot is down, frame by frame.
"""

import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

SPEC, CANDIDATES, MIXAMO_FILES, RIG, OUT = sys.argv[sys.argv.index("--") + 1 :][:5]
FPS = 30
# Blender is Z-up, the game Y-up.
TO_GAME = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0)))
SOURCE = {
    "Hips": "Hips",
    "Spine": "Spine1",
    "Spine1": "Spine2",
    "Spine2": "Chest",
    "Neck": "Neck2",
    "Head": "Head",
}
# Mixamo's joints are the game's own.
AIM = {}
for side in ("Left", "Right"):
    for bone in ("Shoulder", "Arm", "ForeArm", "Hand", "Foot", "ToeBase"):
        SOURCE[side + bone] = side + bone
    SOURCE[side + "UpLeg"] = side + "Leg"
    SOURCE[side + "Leg"] = side + "Shin"
    # Limbs of the two rest poses do not point exactly the same way.
    AIM[side + "Arm"] = side + "ForeArm"
    AIM[side + "ForeArm"] = side + "Hand"
    AIM[side + "UpLeg"] = side + "Leg"
    AIM[side + "Leg"] = side + "Foot"
# A point of the foot is down below this height over its resting height, and slower than this in metres
# per second, or than this share of the speed of the body: a sprinter's foot never quite stops.
DOWN_METRES = 0.03
DOWN_SPEED = 0.7
DOWN_SHARE = 0.3
FEET = ("Left", "Right")

rig = json.load(open(RIG, encoding="utf-8"))
bones = {bone["name"]: bone for bone in rig["bones"]}
# Parents first, as in the skeleton.
KIMODO = {name: SOURCE[name] for name in bones if name in SOURCE}
MIXAMO = {name: name for name in KIMODO}
SOURCE = KIMODO
rest_world, rest_point = {}, {}
for bone in rig["bones"]:
    local = Quaternion((bone["r"][3], *bone["r"][:3]))
    parent = bone["parent"]
    rest_world[bone["name"]] = rest_world[parent] @ local if parent else local
    offset = Vector(bone["t"])
    rest_point[bone["name"]] = rest_point[parent] + rest_world[parent] @ offset if parent else offset


def open_take(path):
    """Imports a file and returns its armature and how many of its frames make a second."""
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    if path.endswith(".bvh"):
        bpy.ops.import_anim.bvh(filepath=path, global_scale=0.01, use_fps_scale=False, update_scene_fps=False)
        return bpy.context.object, FPS
    bpy.ops.import_scene.fbx(filepath=path)
    armature = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
    return armature, bpy.context.scene.render.fps / bpy.context.scene.render.fps_base


def load(path):
    """World turn away from the T-pose and position of every joint, per frame, in the game's axes."""
    armature, rate = open_take(path)
    start, end = armature.animation_data.action.frame_range
    # Mixamo files keep their axes and units in the object, Kimodo's in the bones.
    place = armature.matrix_world
    turn = place.to_quaternion().to_matrix()
    names = {bone.name: bone.name.replace("mixamorig:", "") for bone in armature.data.bones}
    still = {n: (turn @ armature.data.bones[n].matrix_local.to_3x3().normalized()).inverted() for n in names}
    rest = {short: TO_GAME @ (place @ armature.data.bones[n].head_local) for n, short in names.items()}
    back = TO_GAME.transposed()
    frames = []
    for i in range(int((end - start) / rate * FPS) + 1):
        frame = start + i * rate / FPS
        bpy.context.scene.frame_set(int(frame), subframe=frame % 1)
        turns, points = {}, {}
        for name, short in names.items():
            pose = place @ armature.pose.bones[name].matrix
            turned = turn @ armature.pose.bones[name].matrix.to_3x3().normalized() @ still[name]
            turns[short] = (TO_GAME @ turned @ back).to_quaternion()
            points[short] = TO_GAME @ pose.translation
        frames.append((turns, points))
    return rest, frames


def aligned(name, rest):
    """Turn from the game's resting limb to the source's."""
    child = AIM.get(name)
    if not child:
        if not name.endswith(("Foot", "ToeBase")):
            return Quaternion()
        end = name.replace("Foot", "ToeBase") if name.endswith("Foot") else name.replace("ToeBase", "Toe_End")
        other = SOURCE.get(end, end if end in rest else name.replace("ToeBase", "ToeEnd"))
        mine, theirs = rest_point[end] - rest_point[name], rest[other] - rest[SOURCE[name]]
        # Both soles lie flat at rest: only the heading of the foot differs.
        return Quaternion((0, 1, 0), math.atan2(theirs.x, theirs.z) - math.atan2(mine.x, mine.z))
    mine = rest_point[child] - rest_point[name]
    theirs = rest[SOURCE[child]] - rest[SOURCE[name]]
    return mine.rotation_difference(theirs)


def retarget(rest, frames):
    """Local rotations on the game's skeleton and the hips' path in metres of the game's body."""
    size = rest_point["Hips"].y / rest["Hips"].y
    turn = {name: aligned(name, rest) for name in SOURCE}
    rows = []
    for turns, points in frames:
        world = {name: turns[SOURCE[name]] @ turn[name] @ rest_world[name] for name in SOURCE}
        rows.append({"world": world, "hips": points["Hips"] * size})
    return rows


def pose_points(row, hips):
    """Joint positions of a retargeted frame."""
    points = {"Hips": hips}
    for name in SOURCE:
        parent = bones[name]["parent"]
        if name != "Hips":
            points[name] = points[parent] + row["world"][parent] @ Vector(bones[name]["t"])
    for side in FEET:
        toe = side + "Toe_End"
        points[toe] = points[side + "ToeBase"] + row["world"][side + "ToeBase"] @ Vector(bones[toe]["t"])
    return points


def smooth_heading(rows):
    """Heading of the hips without the swing of each step, in radians."""
    raw = np.unwrap([math.atan2(*(row["world"]["Hips"] @ rest_world["Hips"].inverted() @ Vector((0, 0, 1))).xz) for row in rows])
    return smooth(np.array(raw), 9)


def smooth(values, radius):
    kernel = np.hanning(radius * 2 + 3)[1:-1]
    padded = np.concatenate([np.repeat(values[:1], radius, 0), values, np.repeat(values[-1:], radius, 0)])
    return np.convolve(padded, kernel / kernel.sum(), "valid")


def ground(rows):
    """Lifts or lowers the whole clip so that the feet that are down touch the floor."""
    heights = []
    for row in rows:
        points = pose_points(row, row["hips"])
        heights.append(min(points[s + j].y - rest_point[s + j].y for s in FEET for j in ("Foot", "ToeBase")))
    lift = float(np.percentile(heights, 20))
    for row in rows:
        row["hips"] = row["hips"] - Vector((0, lift, 0))


def contacts(rows):
    """Which feet are down, per frame."""
    tracks = {s + j: [] for s in FEET for j in ("Foot", "ToeBase")}
    for row in rows:
        points = pose_points(row, row["hips"])
        for name, track in tracks.items():
            track.append(points[name])
    path = np.array([row["hips"].xz for row in rows])
    body = np.linalg.norm(np.diff(path, axis=0), axis=1).mean() * FPS
    limit = max(DOWN_SPEED, DOWN_SHARE * body)
    down = []
    for side in FEET:
        planted = np.zeros(len(rows), bool)
        for joint in ("Foot", "ToeBase"):
            track = np.array(tracks[side + joint])
            low = track[:, 1] - rest_point[side + joint].y < DOWN_METRES
            speed = np.linalg.norm(np.gradient(track[:, [0, 2]], axis=0), axis=1) * FPS
            planted |= low & (speed < limit)
        down.append(close_gaps(planted))
    return down


def close_gaps(planted):
    """One missing frame inside a step, or one lone frame outside, is noise."""
    out = planted.copy()
    for i in range(1, len(planted) - 1):
        if planted[i - 1] == planted[i + 1]:
            out[i] = planted[i - 1]
    return out


def features(row):
    points = pose_points(row, Vector((0, row["hips"].y, 0)))
    names = ("LeftFoot", "RightFoot", "LeftToeBase", "RightToeBase", "LeftHand", "RightHand", "Head")
    return np.concatenate([np.array(points[name]) for name in names])


def find_cycle(rows, spec):
    """The two steps of the window that repeat best: first frame and number of frames."""
    first, last = (round(t * FPS) for t in spec["window"])
    table = np.array([features(row) for row in rows])
    speed = np.gradient(table, axis=0) * 3
    table = np.concatenate([table, speed], axis=1)
    low, high = (round(t * FPS) for t in spec["period"])
    options = [
        (np.linalg.norm(table[a] - table[a + p]), a, p)
        for p in range(low, high + 1)
        for a in range(first, last - p)
    ]
    return min(options)


def close_cycle(rows, first, length):
    """Spreads the difference between the ends over the cycle, so that it closes without a jump."""
    cycle = [dict(row) for row in rows[first : first + length]]
    gap = {n: rows[first]["world"][n] @ rows[first + length]["world"][n].inverted() for n in SOURCE}
    rise = rows[first]["hips"].y - rows[first + length]["hips"].y
    drift = rows[first + length]["hips"] - rows[first]["hips"]
    for i, row in enumerate(cycle):
        share = i / length
        row["world"] = {n: Quaternion().slerp(gap[n], share) @ q for n, q in row["world"].items()}
        row["hips"] = row["hips"] + Vector((0, rise * share, 0))
    return cycle, drift


def cut(rows, spec):
    if spec.get("loop"):
        error, first, length = find_cycle(rows, spec)
        down = contacts(rows)[0]
        # Every gait starts when the left foot lands, so that they can be mixed in step.
        lands = [i for i in range(first, first + length) if down[i] and not down[i - 1]]
        lands = [i for i in lands if i + length < len(rows) - 1]
        if not lands:
            raise ValueError(f"{spec['name']}: no step of the left foot to start from; choose another take")
        first = lands[0]
        cycle, drift = close_cycle(rows, first, length)
        speed = math.hypot(drift.x, drift.z) / length * FPS
        print("CYCLE", spec["name"], "error %.3f frames %d speed %.2f" % (error, length, speed), flush=True)
        return cycle, drift
    first, last = (round(t * FPS) for t in spec["window"])
    return [dict(row) for row in rows[first : last + 1]], None


def root_motion(spec, rows, drift):
    """Heading and place on the floor, frame by frame, that the game provides instead of the clip.

    `moves` says what the clip is recorded for: a clip that goes somewhere (`walk`), one that turns on
    the spot (`turn`), or neither: then its swaying belongs to the pose.
    """
    length = len(rows)
    floor = np.array([[row["hips"].x, row["hips"].z] for row in rows])
    if drift:
        share = np.arange(length)[:, None] / length
        path = floor[0] + share * np.array([drift.x, drift.z])
        return np.full(length, math.atan2(drift.x, drift.z)), path + (floor - path).mean(axis=0)
    heading = smooth_heading(rows)
    if spec.get("moves") == "walk":
        return heading, np.stack([smooth(floor[:, k], 5) for k in (0, 1)], 1)
    still = np.tile(floor.mean(axis=0), (length, 1))
    return heading if spec.get("moves") == "turn" else np.full(length, heading.mean()), still


def write(spec, rows, drift):
    length = len(rows)
    heading, path = root_motion(spec, rows, drift)
    tall = rest_point["Hips"].y
    down = contacts(rows * 3 if drift else rows)
    if drift:
        down = contacts([{**r, "hips": r["hips"] + drift * lap} for lap in range(3) for r in rows])
        down = [side[length : length * 2] for side in down]
    frames = {name: [] for name in SOURCE}
    offsets, feet = [], []
    for i, row in enumerate(rows):
        square = Quaternion((0, 1, 0), -heading[i])
        world = {name: square @ q for name, q in row["world"].items()}
        for name in SOURCE:
            parent = bones[name]["parent"]
            q = world[parent].inverted() @ world[name] if name != "Hips" else world[name]
            before = frames[name][-1] if frames[name] else None
            if before and sum(a * b for a, b in zip(before, (q.x, q.y, q.z, q.w))) < 0:
                q.negate()
            frames[name].append((q.x, q.y, q.z, q.w))
        away = square @ Vector((row["hips"].x - path[i][0], 0, row["hips"].z - path[i][1]))
        hips = Vector((away.x, row["hips"].y, away.z))
        offsets.append([away.x / tall, row["hips"].y / tall - 1, away.z / tall])
        points = pose_points({"world": world}, hips)
        feet.append([round(c / tall, 4) for side in FEET for c in points[side + "Foot"]])
    travel = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    return {
        "name": spec["name"],
        "loop": bool(spec.get("loop")),
        "frames": length,
        "distance": (math.hypot(drift.x, drift.z) if drift else float(travel[-1])) / tall,
        "travel": [round(float(d) / tall, 4) for d in travel],
        "heading": [round(float(h), 4) for h in heading - heading[0]],
        "down": [[int(v) for v in side] for side in down],
        "feet": feet,
        "hips": [[round(c, 5) for c in offset] for offset in offsets],
        "bones": {name: [[round(c, 6) for c in q] for q in values] for name, values in frames.items()},
    }


def convert(path, specs):
    global SOURCE
    SOURCE = KIMODO if path.endswith(".bvh") else MIXAMO
    rows = retarget(*load(path))
    ground(rows)
    for spec in specs:
        clip = write(spec, *cut(rows, {"window": [0, (len(rows) - 1) / FPS], **spec}))
        clip["file"] = spec.get("file", "locomotion")
        clips.append(clip)
        print("CLIP", clip["name"], clip["frames"], "frames, distance %.3f" % clip["distance"], flush=True)


clips = []
spec = json.load(open(SPEC, encoding="utf-8"))
for motion in spec["motions"]:
    for clip in motion.get("clips", []):
        convert(os.path.join(CANDIDATES, motion["id"], "motion", "motion_%02d.bvh" % clip["take"]), [clip])
for source in spec["mixamo"]:
    convert(os.path.join(MIXAMO_FILES, source["file"]), source["clips"])
with open(OUT, "w", encoding="utf-8") as handle:
    json.dump({"fps": FPS, "clips": clips}, handle)
