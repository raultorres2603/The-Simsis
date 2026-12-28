"""TASK-089: contact sheets and numbers for judging motion candidates.

    <kimodo venv>/bin/python scripts/motion/review.py OUT/<id> [--frames 16] [--from 0] [--to 5]

Each candidate is two rows of stick figures (side and front). Red marks a foot that is down.
The table lists how fast feet that are down slide, the deepest foot and the largest joint acceleration.
"""

import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

FPS = 30
CELL = 130
PIXELS_PER_METRE = 62


def bones(joint_count):
    from kimodo.skeleton import build_skeleton

    skeleton = build_skeleton(joint_count)
    return [int(p) for p in skeleton.joint_parents], list(skeleton.bone_order_names)


FEET = ("LeftFoot", "LeftToeBase", "RightFoot", "RightToeBase")
# Metres above the lowest point of the clip at which the ankle or the ball of the foot counts as down.
DOWN = 0.025


def feet_down(joints, names):
    heights = joints[:, [names.index(n) for n in FEET], 1]
    return heights < heights.min(axis=0) + DOWN


def numbers(joints, names):
    down = feet_down(joints, names)
    slides = []
    for column, name in enumerate(FEET):
        step = np.linalg.norm(np.diff(joints[:, names.index(name)][:, [0, 2]], axis=0), axis=1) * FPS
        both = down[1:, column] & down[:-1, column]
        slides.append(np.median(step[both]) if both.any() else 0)
    acceleration = np.linalg.norm(np.diff(joints, n=2, axis=0), axis=2) * FPS * FPS
    return max(slides), joints[:, :, 1].min(), np.percentile(acceleration, 99.5)


def posture(joints, names):
    """How far the clip is from an unburdened body: hunched back, or hands held up or unevenly."""
    at = lambda name: joints[:, names.index(name)]
    heading = at("LeftArm") - at("RightArm")
    forward = np.cross(heading, [0.0, 1.0, 0.0])
    forward /= np.linalg.norm(forward, axis=1, keepdims=True)
    lean = np.degrees(np.arctan2(((at("Neck1") - at("Hips")) * forward).sum(axis=1), (at("Neck1") - at("Hips"))[:, 1]))
    lift = [(at(f"{side}Hand") - at("Hips"))[:, 1].mean() for side in ("Left", "Right")]
    swing = [((at(f"{side}Hand") - at("Hips")) * forward).sum(axis=1) for side in ("Left", "Right")]
    return {
        "lean": lean.mean(),
        "hands": np.mean(lift),
        "uneven": abs(lift[0] - lift[1]) + abs(np.ptp(swing[0]) - np.ptp(swing[1])),
        "swing": min(np.ptp(swing[0]), np.ptp(swing[1])),
    }


def figure(draw, joints, parents, origin, axis, flip, planted):
    root = joints[0]
    points = [
        (origin[0] + flip * (j[axis] - root[axis]) * PIXELS_PER_METRE, origin[1] - j[1] * PIXELS_PER_METRE)
        for j in joints
    ]
    for child, parent in enumerate(parents):
        if parent >= 0:
            side = "#1f5fbf" if child in planted["left"] else "#333"
            draw.line([points[parent], points[child]], fill=side, width=2)
    for joint in planted["now"]:
        x, y = points[joint]
        draw.ellipse([x - 3, y - 3, x + 3, y + 3], fill="red")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--takes", default="", help="comma-separated candidate numbers")
    parser.add_argument("--frames", type=int, default=16)
    parser.add_argument("--start", type=float, default=0)
    parser.add_argument("--end", type=float, default=1e9)
    args = parser.parse_args()
    files = sorted((args.folder / "motion").glob("*.npz"))
    if args.takes:
        files = [files[int(take)] for take in args.takes.split(",")]
    sheet = Image.new("RGB", (CELL * args.frames, CELL * 2 * len(files)), "white")
    draw = ImageDraw.Draw(sheet)
    for row, file in enumerate(files):
        data = np.load(file)
        joints = data["posed_joints"]
        parents, names = bones(joints.shape[1])
        left = {i for i, n in enumerate(names) if n.startswith("Left")}
        slide, low, jerk = numbers(joints, names)
        body = " ".join(f"{key} {value:.2f}" for key, value in posture(joints, names).items())
        print(f"{file.stem} slide {slide:.3f} m/s low {low:.3f} m accel {jerk:.0f} m/s2 {body}")
        last = min(len(joints) - 1, int(args.end * FPS))
        picks = np.linspace(int(args.start * FPS), last, args.frames).astype(int)
        down = feet_down(joints, names)
        for column, frame in enumerate(picks):
            planted = {"left": left, "now": [names.index(n) for k, n in enumerate(FEET) if down[frame][k]]}
            x = CELL * (column + 0.5)
            for view, (axis, flip) in enumerate(((2, 1), (0, 1))):
                figure(draw, joints[frame], parents, (x, CELL * (row * 2 + view + 1) - 8), axis, flip, planted)
            draw.text((CELL * column + 4, CELL * row * 2 + 2), f"{file.stem[-2:]} {frame / FPS:.2f}s", fill="#888")
    out = args.folder / "review.png"
    sheet.save(out)
    print(out)


if __name__ == "__main__":
    main()
