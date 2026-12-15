#!/usr/bin/env python3
"""Opt-in preparation utility for the TASK-043 High/Ultra 2K texture variants.

This script is never imported by the application, the build, the container, or
the quality gate. It downloads only the literal Poly Haven (CC0) 2K JPG URLs
below into a caller-selected cache directory, then writes exactly 18 WebP
derivatives (6 materials x albedo 2048 + normal 1024 + roughness 1024) next to
the existing 512/1K files in `apps/web/public/assets/textures/<group>/`.

Guarantees:

- Python 3 + Pillow only; no package installation, no host other than
  `dl.polyhaven.org`, no redirect to another host.
- Raw JPG sources stay in the cache directory and never enter the repository.
- The tone recipe for each albedo matches the shipped 1K recipe exactly (same
  percentile or mean/contrast normalization), so a tier switch changes detail,
  not colour.
- Outputs are metadata-stripped WebP (method 6), written with Lanczos resizing.
- The utility fails closed without `--confirm-cc0-review YYYY-MM-DD`.

Usage (from the repository root, after manually rechecking the licenses):

    python3 scripts/prepare-photoreal-2k-assets.py \\
      --cache /tmp/opencode/task043 \\
      --output apps/web/public/assets/textures \\
      --provenance docs/reviews/TASK-043/asset-provenance.json \\
      --confirm-cc0-review 2026-12-14
"""

from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

try:
    from PIL import Image
except ImportError:  # pragma: no cover - environment guard
    print("error: Pillow is required (python3 -m pip install --user Pillow)", file=sys.stderr)
    sys.exit(2)

SCRIPTS = Path(__file__).resolve().parent
_spec = importlib.util.spec_from_file_location(
    "prepare_visual_fidelity_assets", SCRIPTS / "prepare-visual-fidelity-assets.py"
)
assert _spec and _spec.loader
_base = importlib.util.module_from_spec(_spec)
sys.modules[_spec.name] = _base
_spec.loader.exec_module(_base)

POLYHAVEN_BASE_2K = "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k"
SUFFIX = {"albedo": "diff", "normal": "nor_gl", "roughness": "rough"}
QUALITY = {"albedo": 85, "normal": 92, "roughness": 88}
# Albedo 2048, data maps 1024: same half-size convention as the 1K/512 pair.
SIZES = {"albedo": 2048, "normal": 1024, "roughness": 1024}

# key -> Poly Haven id, texture directory, output file prefix, albedo recipe.
MATERIALS = {
    "road": {
        "ph": "asphalt_floor",
        "dir": "road",
        "prefix": "asphalt_floor",
        "recipe": ("none",),
    },
    "pavement": {
        "ph": "pavement_01",
        "dir": "pavement",
        "prefix": "pavement_01",
        "recipe": ("percentile", 0.65, 1.0),
    },
    "facade": {
        "ph": "beige_wall_001",
        "dir": "facade",
        "prefix": "beige_wall_001",
        "recipe": ("percentile", 0.78, 1.0),
    },
    "buildingStucco": {
        "ph": "white_stucco_02",
        "dir": "building",
        "prefix": "stucco",
        "recipe": ("mean", 0.86, 1.3),
    },
    "bark": {
        "ph": "bark_brown_02",
        "dir": "bark",
        "prefix": "bark_brown_02",
        "recipe": ("percentile", 0.45, 0.85),
    },
    "grass": {
        "ph": "grass_ground",
        "dir": "grass",
        "prefix": "grass_ground",
        "recipe": ("none",),
    },
}


def source_url(ph_id: str, kind: str) -> str:
    return f"{POLYHAVEN_BASE_2K}/{ph_id}/{ph_id}_{SUFFIX[kind]}_2k.jpg"


def mean_normalized(image: Image.Image, target_mean: float, contrast: float) -> Image.Image:
    """Same recipe as scripts/prepare-building-textures.py `luma_normalised`."""
    gray = image.convert("L")
    histogram = gray.histogram()
    mean = sum(v * count for v, count in enumerate(histogram)) / (255.0 * sum(histogram))

    def remap(v: int) -> int:
        x = target_mean + (v / 255.0 - mean) * contrast
        return max(0, min(255, round(x * 255)))

    return gray.point([remap(v) for v in range(256)]).convert("RGB")


def process(kind: str, source: Path, recipe: tuple, material_key: str) -> Image.Image:
    with Image.open(source) as probe:
        probe.verify()
    image = Image.open(source)
    image.load()
    if image.format != "JPEG" or image.width != 2048 or image.height != 2048:
        raise SystemExit(f"error: {source.name} is not a 2048x2048 JPEG ({image.format} {image.size})")
    image = image.convert("RGB")
    if kind == "albedo":
        if recipe[0] == "percentile":
            image = _base.normalize_luma(image, recipe[1], recipe[2])
        elif recipe[0] == "mean":
            image = mean_normalized(image, recipe[1], recipe[2])
        return _base.resize(image, (SIZES[kind], SIZES[kind]))
    if kind == "roughness" and material_key == "buildingStucco":
        image = image.convert("L")
    return _base.resize(image, (SIZES[kind], SIZES[kind]))


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--cache", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--provenance", required=True, type=Path)
    parser.add_argument("--confirm-cc0-review", required=True)
    args = parser.parse_args()

    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", args.confirm_cc0_review):
        raise SystemExit("error: --confirm-cc0-review must be a YYYY-MM-DD date")

    args.cache.mkdir(parents=True, exist_ok=True)
    log = _base.load_download_log(args.cache)
    provenance: dict = {
        "task": "TASK-043",
        "license": "CC0 1.0",
        "licenseReviewedOn": args.confirm_cc0_review,
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "pillowVersion": Image.__version__ if hasattr(Image, "__version__") else None,
        "materials": {},
    }
    total = 0
    for key, spec in MATERIALS.items():
        raw_files = {}
        for kind in ("albedo", "normal", "roughness"):
            url = source_url(spec["ph"], kind)
            raw = args.cache / Path(url).name
            entry = _base.download(url, raw, log)
            raw_files[kind] = {
                "url": url,
                "bytes": raw.stat().st_size,
                "sha256": _base.sha256_file(raw),
                "downloadedAtUtc": entry.get("downloadedAtUtc"),
            }
        outputs = []
        for kind in ("albedo", "normal", "roughness"):
            raw = args.cache / Path(source_url(spec["ph"], kind)).name
            image = process(kind, raw, spec["recipe"], key)
            name = f"{spec['prefix']}_{kind}_{SIZES[kind]}.webp"
            destination = args.output / spec["dir"] / name
            _base.save_webp(image, destination, QUALITY[kind])
            _base.ensure_webp_signature(destination)
            width, height, _alpha = _base.webp_dimensions(destination)
            if (width, height) != (SIZES[kind], SIZES[kind]):
                raise SystemExit(f"error: {name} decoded as {width}x{height}")
            size = destination.stat().st_size
            total += size
            outputs.append(
                {
                    "path": f"/assets/textures/{spec['dir']}/{name}",
                    "width": width,
                    "height": height,
                    "bytes": size,
                    "sha256": _base.sha256_file(destination),
                }
            )
        provenance["materials"][key] = {
            "polyHavenId": spec["ph"],
            "sourcePage": f"https://polyhaven.com/a/{spec['ph']}",
            "rawFiles": raw_files,
            "outputs": outputs,
        }
        print(f"{key}: {sum(o['bytes'] for o in outputs)} bytes")
    _base.save_download_log(args.cache, log)
    provenance["totalBytes"] = total
    args.provenance.parent.mkdir(parents=True, exist_ok=True)
    args.provenance.write_text(json.dumps(provenance, indent=2) + "\n", "utf-8")
    print(f"wrote 18 files, {total} bytes")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
