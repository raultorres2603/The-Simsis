#!/usr/bin/env python3
"""TASK-059 scripted CC0 intake for the character garment fabric pack.

This is an opt-in host tool. The application, the build, the container and the
quality gate never import or run it. It has two steps:

1. ``--fetch`` downloads only the literal Poly Haven URLs in ``SOURCES`` (the
   allowlist recorded in ``docs/specs/TASK-059-character-realism.md`` section 8)
   into a caller-selected source directory. It refuses non-HTTPS URLs, hosts
   other than ``dl.polyhaven.org``, cross-host redirects and files over 32 MiB,
   writes atomically and records the SHA-256 of every received file.
2. The conversion writes the 21 WebP derivatives under
   ``apps/web/public/assets/textures/garment/`` with a deterministic recipe:
   Lanczos resize to 512, albedo quality 86, OpenGL +Y normal quality 92,
   roughness quality 88, WebP method 6, metadata stripped. Albedo maps are
   converted to Rec.709 luma and normalized from the 5th-95th percentile to the
   0.62-1.0 range with equal R/G/B, so the runtime tints each garment with its
   catalog colour. Data maps stay linear.

Usage (from the repository root, after reviewing https://polyhaven.com/license):

    python3 scripts/prepare-character-fabrics.py --source-dir /tmp/task059-fabrics --fetch
    python3 scripts/prepare-character-fabrics.py --source-dir /tmp/task059-fabrics
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import tempfile
import urllib.parse
import urllib.request
from pathlib import Path

try:
    from PIL import Image
except ImportError:  # pragma: no cover - environment guard
    print("error: Pillow is required (python3 -m pip install --user Pillow)", file=sys.stderr)
    sys.exit(2)

REPO_ROOT = Path(__file__).resolve().parent.parent
OUTPUT_DIR = REPO_ROOT / "apps/web/public/assets/textures/garment"
ALLOWED_HOST = "dl.polyhaven.org"
BASE = "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k"
MAX_FILE_BYTES = 32 * 1024 * 1024
USER_AGENT = "the-simsis-asset-intake/1.0 (one-off TASK-059 scripted intake)"
SIZE = 512
ALBEDO_RANGE = (0.62, 1.0)


def _urls(slug: str, diffuse: str = "diff") -> dict[str, str]:
    return {
        "albedo": f"{BASE}/{slug}/{slug}_{diffuse}_1k.jpg",
        "normal": f"{BASE}/{slug}/{slug}_nor_gl_1k.jpg",
        "roughness": f"{BASE}/{slug}/{slug}_rough_1k.jpg",
    }


# Output prefix -> Poly Haven slug and the exact files. Every texture is CC0.
SOURCES: dict[str, dict] = {
    "cotton_jersey": {"slug": "cotton_jersey", "files": _urls("cotton_jersey")},
    "fleece": {"slug": "jogging_melange", "files": _urls("jogging_melange")},
    "wool_knit": {"slug": "wool_boucle", "files": _urls("wool_boucle")},
    "denim": {"slug": "denim_fabric_03", "files": _urls("denim_fabric_03")},
    "wool_suiting": {"slug": "poly_wool_herringbone", "files": _urls("poly_wool_herringbone")},
    "leather": {"slug": "brown_leather", "files": _urls("brown_leather", "albedo")},
    "synthetic": {"slug": "bi_stretch", "files": _urls("bi_stretch")},
}


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 16), b""):
            digest.update(chunk)
    return digest.hexdigest()


class _SameHostRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):  # noqa: D401
        target = urllib.parse.urlparse(newurl)
        if target.scheme != "https" or target.hostname != ALLOWED_HOST:
            raise RuntimeError(f"refusing redirect to {newurl}")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch(url: str, dest: Path) -> None:
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme != "https" or parsed.hostname != ALLOWED_HOST:
        raise RuntimeError(f"refusing unlisted URL {url}")
    opener = urllib.request.build_opener(_SameHostRedirect)
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with opener.open(request, timeout=60) as response:
        payload = response.read(MAX_FILE_BYTES + 1)
    if len(payload) > MAX_FILE_BYTES:
        raise RuntimeError(f"{url} is larger than {MAX_FILE_BYTES} bytes")
    dest.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=dest.parent, prefix=".part-")
    with os.fdopen(fd, "wb") as handle:
        handle.write(payload)
    os.replace(tmp, dest)


def normalized_albedo(image: Image.Image) -> Image.Image:
    luma = image.convert("RGB").convert("L", (0.2126, 0.7152, 0.0722, 0))
    histogram = luma.histogram()
    total = sum(histogram)

    def percentile(fraction: float) -> int:
        running = 0
        for value, count in enumerate(histogram):
            running += count
            if running > total * fraction:
                return value
        return 255

    low = percentile(0.05)
    high = max(percentile(0.95), low + 1)
    lo, hi = ALBEDO_RANGE

    def remap(value: int) -> int:
        t = min(1.0, max(0.0, (value - low) / (high - low)))
        return round((lo + (hi - lo) * t) * 255)

    grey = luma.point(remap)
    return Image.merge("RGB", (grey, grey, grey))


def convert(source_dir: Path) -> list[dict]:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    report = []
    for prefix, source in SOURCES.items():
        for role, url in source["files"].items():
            received = source_dir / prefix / Path(urllib.parse.urlparse(url).path).name
            if not received.exists():
                raise RuntimeError(f"missing {received}; run with --fetch first")
            image = Image.open(received)
            image.load()
            if role == "albedo":
                image = normalized_albedo(image)
                quality = 86
            elif role == "normal":
                image = image.convert("RGB")
                quality = 92
            else:
                image = image.convert("L").convert("RGB")
                quality = 88
            image = image.resize((SIZE, SIZE), Image.Resampling.LANCZOS)
            out = OUTPUT_DIR / f"{prefix}_{role}_{SIZE}.webp"
            image.save(out, "WEBP", quality=quality, method=6)
            report.append(
                {
                    "output": str(out.relative_to(REPO_ROOT)),
                    "bytes": out.stat().st_size,
                    "source": url,
                    "receivedBytes": received.stat().st_size,
                    "receivedSha256": sha256_file(received),
                }
            )
    return report


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--source-dir", required=True, type=Path)
    parser.add_argument("--fetch", action="store_true", help="download the allowlisted files first")
    args = parser.parse_args()
    if args.fetch:
        for prefix, source in SOURCES.items():
            for url in source["files"].values():
                fetch(url, args.source_dir / prefix / Path(urllib.parse.urlparse(url).path).name)
    report = convert(args.source_dir)
    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
