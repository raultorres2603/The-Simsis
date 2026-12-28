"""TASK-089: generates motion candidates with NVIDIA Kimodo, offline and without a text encoder.

    <kimodo venv>/bin/python scripts/motion/generate.py OUT [--only id,id] [--samples 6] [--steps 100]

Kimodo's text encoder needs the gated `meta-llama/Meta-Llama-3-8B-Instruct` weights. Kimodo defines an
empty prompt as "no text condition" and zeroes its features, so motions are directed with root paths
and headings alone and that model is never downloaded. The rest is Kimodo's own command line:
`OUT/<id>/` gets `meta.json` and `constraints.json`, and the CLI writes the NPZ and BVH candidates.
"""

import argparse
import json
import math
import sys
from pathlib import Path

FPS = 30
MODEL = "Kimodo-SOMA-RP-v1.2"
SPEC = Path(__file__).with_name("motions.json")


class NoText:
    """Stands in for the text encoder: every prompt is the empty prompt."""

    def __init__(self, **_):
        pass

    def to(self, *_, **__):
        return self

    def __call__(self, texts):
        import torch

        if any(text.strip() for text in texts):
            raise ValueError("this pipeline is driven by constraints; prompts must be empty")
        return torch.zeros(len(texts), 1, 4096), [1] * len(texts)


def smoothstep(value):
    value = min(1.0, max(0.0, value))
    return value * value * (3 - 2 * value)


def value_at(keys, t, column=1):
    """Keys `[second, value, ...]`, eased in between."""
    if t <= keys[0][0]:
        return keys[0][column]
    for before, after in zip(keys, keys[1:]):
        if t <= after[0]:
            share = smoothstep((t - before[0]) / (after[0] - before[0]))
            return before[column] + (after[column] - before[column]) * share
    return keys[-1][column]



def root_path(motion):
    """The root on the floor and its heading, one entry per frame.

    `speed` is in metres per second along the heading, `heading` in degrees (0 looks to +Z, a left turn
    grows) and `sway` moves the weight: `[second, metres to the left, metres forward]`.
    """
    frames = round(motion["seconds"] * FPS)
    sway = motion.get("sway", [[0, 0, 0]])
    x = z = 0.0
    points, headings = [], []
    for frame in range(frames):
        t = frame / FPS
        angle = math.radians(value_at(motion.get("heading", [[0, 0]]), t))
        points.append([x + value_at(sway, t, 1), z + value_at(sway, t, 2)])
        headings.append([math.cos(angle), math.sin(angle)])
        x += math.sin(angle) * value_at(motion["speed"], t) / FPS
        z += math.cos(angle) * value_at(motion["speed"], t) / FPS
    return points, headings


def constraints(motion):
    points, headings = root_path(motion)
    return [
        {
            "type": "root2d",
            "frame_indices": list(range(len(points))),
            "smooth_root_2d": points,
            "global_root_heading": headings,
        }
    ]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out", type=Path)
    parser.add_argument("--only", default="")
    parser.add_argument("--samples", type=int)
    parser.add_argument("--steps", type=int, default=100)
    args = parser.parse_args()
    only = set(filter(None, args.only.split(",")))

    import kimodo.scripts.generate as cli
    from kimodo.model import load_model

    model, name = load_model(MODEL, device="cuda:0", text_encoder=NoText(), return_resolved_name=True)
    cli.load_model = lambda *_, **__: (model, name)

    for motion in json.loads(SPEC.read_text(encoding="utf-8"))["motions"]:
        if only and motion["id"] not in only:
            continue
        folder = args.out / motion["id"]
        folder.mkdir(parents=True, exist_ok=True)
        meta = {
            "text": "",
            "duration": motion["seconds"],
            "num_samples": args.samples or motion["samples"],
            "seed": motion["seed"],
            "diffusion_steps": args.steps,
            "cfg": {"enabled": True, "text_weight": 0.0, "constraint_weight": 2.0},
        }
        (folder / "meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
        (folder / "constraints.json").write_text(json.dumps(constraints(motion)), encoding="utf-8")
        sys.argv = ["kimodo_gen", "--input_folder", str(folder), "--output", str(folder / "motion"), "--bvh"]
        sys.argv += ["--bvh_standard_tpose", "--model", MODEL]
        cli.main()


if __name__ == "__main__":
    main()
