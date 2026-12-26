#!/usr/bin/env python3
"""Offline intake and converter for the TASK-038 building wall textures.

This utility is an opt-in host tool. It is never imported by the application,
the build, the container, or the quality gate. It downloads only the literal
Poly Haven (CC0) URLs below, verifies HTTPS/host, and writes the WebP
derivatives listed in `docs/tasks/TASK-038.md` plus a provenance JSON with the
actual SHA-256 of every raw file. Raw JPEGs stay in `--source-dir` and never
enter the repository.

Recipe (deterministic): Lanczos resize, Rec.709 luma albedo (desaturated, mean-shifted to
a bright target and contrast-scaled about the mean so the palette tint
controls hue), OpenGL +Y normal maps untouched, roughness as
single-channel luma, WebP quality 88/95/90 method 6, metadata stripped.

Usage (from the repository root):

    python3 scripts/prepare-building-textures.py \\
      --source-dir /tmp/task038-raw \\
      --output apps/web/public/assets/textures/building \\
      --provenance docs/reviews/TASK-038/asset-provenance.json
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

try:
    from PIL import Image
except ImportError:  # pragma: no cover - environment guard
    print("error: Pillow is required (python3 -m pip install --user Pillow)", file=sys.stderr)
    sys.exit(2)

POLYHAVEN_HOST = "dl.polyhaven.org"
POLYHAVEN_BASE = f"https://{POLYHAVEN_HOST}/file/ph-assets/Textures/jpg/1k"
MAX_FILE_BYTES = 16 * 1024 * 1024

SETS = {
    "stucco": {
        "polyhaven": "white_stucco_02",
        "title": "White Stucco 02",
        "author": "Dimitrios Savva",
        "gray": (0.86, 1.3),
    },
    "render": {
        "polyhaven": "plastered_wall_02",
        "title": "Plastered Wall 02",
        "author": "Charlotte Baglioni",
        "gray": (0.88, 1.0),
    },
}
QUALITY = {"albedo": 88, "normal": 95, "roughness": 90}
SUFFIX = {"albedo": "diff", "normal": "nor_gl", "roughness": "rough"}
OUTPUTS = [("albedo", 1024), ("albedo", 512), ("normal", 512), ("roughness", 512)]


def source_url(ph_id: str, kind: str) -> str:
    return f"{POLYHAVEN_BASE}/{ph_id}/{ph_id}_{SUFFIX[kind]}_1k.jpg"


def fetch(url: str, target: Path) -> None:
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme != "https" or parsed.hostname != POLYHAVEN_HOST:
        raise SystemExit(f"refusing non-allowlisted URL: {url}")
    if target.exists():
        return
    request = urllib.request.Request(url, headers={"User-Agent": "the-simsis-asset-intake/1.0"})
    # The scheme and the host were checked above.
    # nosemgrep: python.lang.security.audit.dynamic-urllib-use-detected.dynamic-urllib-use-detected
    with urllib.request.urlopen(request, timeout=60) as response:  # noqa: S310 - host checked above
        if urllib.parse.urlparse(response.geturl()).hostname != POLYHAVEN_HOST:
            raise SystemExit("refusing redirect to another host")
        data = response.read(MAX_FILE_BYTES + 1)
    if len(data) > MAX_FILE_BYTES:
        raise SystemExit(f"file too large: {url}")
    target.write_bytes(data)


def luma_normalised(image: Image.Image, target_mean: float, contrast: float) -> Image.Image:
    """Desaturate, shift the mean luma to `target_mean`, and scale contrast about it."""
    gray = image.convert("L")
    histogram = gray.histogram()
    mean = sum(v * count for v, count in enumerate(histogram)) / (255.0 * sum(histogram))

    def remap(v: int) -> int:
        x = target_mean + (v / 255.0 - mean) * contrast
        return max(0, min(255, round(x * 255)))

    return gray.point([remap(v) for v in range(256)]).convert("RGB")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--source-dir", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--provenance", required=True, type=Path)
    args = parser.parse_args()

    args.source_dir.mkdir(parents=True, exist_ok=True)
    args.output.mkdir(parents=True, exist_ok=True)
    provenance: dict = {
        "task": "TASK-038",
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "license": "CC0 1.0",
        "sets": {},
    }
    for key, spec in SETS.items():
        ph_id = spec["polyhaven"]
        raw_files = {}
        for kind in ("albedo", "normal", "roughness"):
            url = source_url(ph_id, kind)
            raw = args.source_dir / f"{ph_id}_{SUFFIX[kind]}_1k.jpg"
            fetch(url, raw)
            raw_files[kind] = {
                "url": url,
                "bytes": raw.stat().st_size,
                "sha256": hashlib.sha256(raw.read_bytes()).hexdigest(),
            }
        outputs = []
        for kind, size in OUTPUTS:
            image = Image.open(args.source_dir / f"{ph_id}_{SUFFIX[kind]}_1k.jpg")
            if kind == "albedo":
                image = luma_normalised(image, *spec["gray"])
            elif kind == "roughness":
                image = image.convert("L")
            else:
                image = image.convert("RGB")
            image = image.resize((size, size), Image.LANCZOS)
            name = f"{key}_{kind}_{size}.webp"
            path = args.output / name
            image.save(path, "WEBP", quality=QUALITY[kind], method=6)
            outputs.append(
                {
                    "file": name,
                    "bytes": path.stat().st_size,
                    "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
                }
            )
        provenance["sets"][key] = {
            "title": spec["title"],
            "author": spec["author"],
            "sourcePage": f"https://polyhaven.com/a/{ph_id}",
            "rawFiles": raw_files,
            "outputs": outputs,
        }
    args.provenance.parent.mkdir(parents=True, exist_ok=True)
    args.provenance.write_text(json.dumps(provenance, indent=2) + "\n")
    total = sum(o["bytes"] for s in provenance["sets"].values() for o in s["outputs"])
    print(f"wrote {sum(len(s['outputs']) for s in provenance['sets'].values())} files, {total} bytes")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
