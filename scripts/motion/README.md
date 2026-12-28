# Motion pipeline

Tools that make the walking, standing and conversation clips (TASK-089). They are developer tools: the
build, CI and the game never run them. Everything they download or generate stays outside the repository.

```
motions.json ─> generate.py ─> NPZ and BVH candidates ─> review.py ─> choose takes in motions.json
 (root paths)   (Kimodo, GPU)      (outside the repo)    (pictures)            │
                                                                               ▼
Mixamo FBX (assets-src) ──────────────────────────────────────────────> retarget.py (Blender)
                                                                               │ clips.json
                                                                               ▼
     locomotion.glb, idle-motions.glb, talk-motions.glb, locomotionClips.json <─ pack-locomotion.mjs
```

| File                  | Role                                                                                                     |
| --------------------- | -------------------------------------------------------------------------------------------------------- |
| `motions.json`        | Paths to generate, with seeds, and the takes, windows and names that ship. The only file edited by hand. |
| `generate.py`         | Writes Kimodo's inputs and runs its own command line without a text encoder.                             |
| `review.py`           | Stick figures and numbers of the candidates: sliding, lean, hands and swing.                             |
| `retarget.py`         | Moves takes onto the canonical skeleton, puts the feet on the floor, closes loops and cuts.              |
| `pack-locomotion.mjs` | Writes the GLBs and the table of the gait controller.                                                    |
| `clip-files.mjs`      | Shared GLB writer: fewer keys, whole numbers.                                                            |
| `canonical-clips.mjs` | Moved the clips of the two old skeletons to the canonical one. Kept for clips made for those.            |

## Set up once

Kimodo needs an NVIDIA GPU. The model takes 1.1 GB of disk and under 3 GB of video memory without the text
encoder; it was run on an 8 GB laptop GPU.

```sh
git clone https://github.com/nv-tlabs/kimodo && cd kimodo && git checkout e1c219c9
python -m venv venv && venv/bin/pip install torch --index-url https://download.pytorch.org/whl/cu128
SKIP_MOTION_CORRECTION_IN_SETUP=1 venv/bin/pip install -e . && venv/bin/pip install ./MotionCorrection
```

`MotionCorrection` needs CMake and a C++ compiler. The scripts must not run from the folder that holds the
clone: Python would take it for the package. Blender 4.5 LTS is enough for `retarget.py`; no extension.

## Make or change a clip

```sh
venv/bin/python scripts/motion/generate.py CANDIDATES --only walk
venv/bin/python scripts/motion/review.py CANDIDATES/walk --start 1.5 --end 2.7   # writes review.png
node scripts/motion/pack-locomotion.mjs --rig RIG.json
blender --background --python-exit-code 1 --python scripts/motion/retarget.py -- \
  scripts/motion/motions.json CANDIDATES assets-src/mixamo/animations RIG.json CLIPS.json
node scripts/motion/pack-locomotion.mjs CLIPS.json
node scripts/verify-assets.mjs
```

Look at every candidate before it is chosen. Without a prompt many takes carry something in their hands,
hunch or hold their arms up: about one in five walks could be used. Then look at it in the game with
`/?characterProbe=1&motion=route&route=straight&speed=1.4&cam=followSide` and measure it (see
[character animation](../../docs/technical/character-animation.md#verification)).

## Rules

- **Prompts stay empty.** The text encoder needs the gated Llama 3 weights
  ([ADR-0008](../../docs/adr/ADR-0008-generated-motion-and-one-skeleton.md)). `generate.py` refuses text.
- **The same seed gives the same takes** on the same GPU and library versions. `motions.json` keeps the seed
  and the number of the take.
- **Every loop starts when the left foot lands.** `retarget.py` stops when a take has no such step, because
  loops are mixed in step.
- **Clips do not move the character.** The path is in the table, not in the GLB.
- The takes that ship are kept in the git-ignored `assets-src/kimodo/`, next to the Mixamo sources, in the
  same folders `generate.py` writes: give it to `retarget.py` as `CANDIDATES` when no GPU is at hand.
- Nothing of Kimodo, and no BVH or Blender file, enters the repository.
