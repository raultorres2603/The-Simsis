#!/usr/bin/env python3
"""Opt-in preparation utility for the TASK-077 photographic finishes of the home editor.

Never imported by the application, the build, the container, or the quality
gate. It downloads only the literal Poly Haven (CC0) 2K JPG URLs below into a
caller-selected cache directory and writes the full 512 / 1K / 2K WebP ladder
(3 materials x 7 files = 21 files) into
`apps/web/public/assets/textures/home/`:

- albedo 2048 (High, Ultra), 1024 (Medium), 512 (Low);
- normal 1024 (High, Ultra), 512 (Medium, Low);
- roughness 1024 (High, Ultra), 512 (Medium, Low).

Guarantees (same as scripts/prepare-photoreal-2k-assets.py): Python 3 + Pillow
only, only `dl.polyhaven.org`, raw JPGs stay in the cache, metadata-stripped
WebP (method 6), Lanczos resizing, and it fails closed without
`--confirm-cc0-review YYYY-MM-DD`.

Usage (repository root, after manually rechecking the licenses):

    python3 scripts/prepare-home-finish-assets.py \\
      --cache /tmp/task077 \\
      --output apps/web/public/assets/textures \\
      --provenance docs/reviews/TASK-077/asset-provenance.json \\
      --confirm-cc0-review 2026-12-24
"""

from __future__ import annotations

import argparse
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
# kind -> output sizes. 1K/512 share the 512 data maps like the other textures.
SIZES = {"albedo": (2048, 1024, 512), "normal": (1024, 512), "roughness": (1024, 512)}

MATERIALS = {
    "homeBrick": {
        "ph": "red_brick",
        "dir": "home",
        "prefix": "red_brick",
        "recipe": ("none",),
    },
    "homeWalnut": {
        "ph": "wood_floor",
        "dir": "home",
        "prefix": "wood_floor",
        "recipe": ("none",),
    },
    "homeHerringbone": {
        "ph": "herringbone_parquet",
        "dir": "home",
        "prefix": "herringbone_parquet",
        "recipe": ("none",),
    },
}


def source_url(ph_id: str, kind: str) -> str:
    return f"{POLYHAVEN_BASE_2K}/{ph_id}/{ph_id}_{SUFFIX[kind]}_2k.jpg"


def process(kind: str, source: Path, recipe: tuple, size: int) -> Image.Image:
    with Image.open(source) as probe:
        probe.verify()
    image = Image.open(source)
    image.load()
    if image.format != "JPEG" or image.width != 2048 or image.height != 2048:
        raise SystemExit(f"error: {source.name} is not a 2048x2048 JPEG ({image.format} {image.size})")
    image = image.convert("RGB")
    if kind == "albedo" and recipe[0] == "percentile":
        image = _base.normalize_luma(image, recipe[1], recipe[2])
    return _base.resize(image, (size, size))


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
        "task": "TASK-077",
        "license": "CC0 1.0",
        "licenseReviewedOn": args.confirm_cc0_review,
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "pillowVersion": Image.__version__ if hasattr(Image, "__version__") else None,
        "materials": {},
    }
    total = 0
    count = 0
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
            for size in SIZES[kind]:
                image = process(kind, raw, spec["recipe"], size)
                name = f"{spec['prefix']}_{kind}_{size}.webp"
                destination = args.output / spec["dir"] / name
                _base.save_webp(image, destination, QUALITY[kind])
                _base.ensure_webp_signature(destination)
                width, height, _alpha = _base.webp_dimensions(destination)
                if (width, height) != (size, size):
                    raise SystemExit(f"error: {name} decoded as {width}x{height}")
                bytes_ = destination.stat().st_size
                total += bytes_
                count += 1
                outputs.append(
                    {
                        "path": f"/assets/textures/{spec['dir']}/{name}",
                        "width": width,
                        "height": height,
                        "bytes": bytes_,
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
    print(f"wrote {count} files, {total} bytes")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
