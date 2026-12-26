#!/usr/bin/env python3
"""Opt-in preparation utility for the TASK-016 photographic texture set.

This script is never imported by the application, the build, the container, or
the quality gate. It downloads only the literal CC0 source URLs from
`docs/specs/TASK-016-visual-fidelity.md` section 4.3 into a caller-selected
cache directory, then writes exactly the 24 WebP derivatives listed in section
4.4 into `apps/web/public/assets/textures/`.

Guarantees:

- Python 3 + Pillow only. No package installation, no network host outside the
  two approved providers, no npm/KTX2/transcoder dependency.
- Raw JPG/ZIP sources stay in the cache directory and never enter the
  repository.
- Every input is verified before use: JPEG structure, ZIP membership, decoded
  image mode and size.
- Outputs are metadata-stripped WebP files with deterministic transformations:
  Lanczos resizing; quality 88/95/90 with method 6; Rec.709 luma normalized to
  the specified grayscale range for palette-controlled albedo; the exact
  car-paint crop; foliage alpha composition with four-pixel RGB dilation.
- The utility fails closed without `--confirm-cc0-review YYYY-MM-DD`, and it
  fails if any group or the total exceeds the specification caps.

Usage (from the repository root, after manually rechecking the licenses):

    python3 scripts/prepare-visual-fidelity-assets.py \\
      --cache /tmp/opencode/task016-assets \\
      --output apps/web/public/assets/textures \\
      --provenance docs/reviews/TASK-016/asset-provenance.json \\
      --confirm-cc0-review 2026-12-08
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import struct
import sys
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterable

try:
    import PIL
    from PIL import Image, ImageMath
except ImportError:  # pragma: no cover - environment guard
    print("error: Pillow is required (python3 -m pip install --user Pillow)", file=sys.stderr)
    sys.exit(2)


REPO_ROOT = Path(__file__).resolve().parent.parent
CC0_DEED = "https://creativecommons.org/publicdomain/zero/1.0/"
POLYHAVEN_LICENSE_PAGE = "https://polyhaven.com/license"
AMBIENTCG_LICENSE_PAGE = "https://docs.ambientcg.com/license/"
POLYHAVEN_BASE = "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k"

ALLOWED_HOSTS = {"dl.polyhaven.org", "ambientcg.com"}
USER_AGENT = "the-simsis-asset-preparation/1.0 (one-off TASK-016 offline preparation)"

WEBP_QUALITY_ALBEDO = 88
WEBP_QUALITY_NORMAL = 95
WEBP_QUALITY_ROUGHNESS = 90
WEBP_METHOD = 6

GROUP_CAPS = {
    "road": 1_310_720,
    "pavement": 917_504,
    "facade": 393_216,
    "grass": 393_216,
    "bark": 655_360,
    "car": 131_072,
    "foliage": 262_144,
}
GROUP_SUBTOTAL_CAP = 4_063_232
TOTAL_INCREASE_CAP = 4_194_304


# ---------------------------------------------------------------------------
# Source shortlist: the literal URLs from the spec, no substitutions.
# ---------------------------------------------------------------------------

SOURCES = [
    {
        "key": "road",
        "title": "Asphalt Floor",
        "author": "eye-candy.xyz",
        "sourcePage": "https://polyhaven.com/a/asphalt_floor",
        "provider": "Poly Haven",
        "license": "CC0 1.0",
        "licenseUrl": CC0_DEED,
        "licensePage": POLYHAVEN_LICENSE_PAGE,
        "files": {
            "diffuse": f"{POLYHAVEN_BASE}/asphalt_floor/asphalt_floor_diff_1k.jpg",
            "normal": f"{POLYHAVEN_BASE}/asphalt_floor/asphalt_floor_nor_gl_1k.jpg",
            "roughness": f"{POLYHAVEN_BASE}/asphalt_floor/asphalt_floor_rough_1k.jpg",
        },
        "modifications": (
            "Resized the 1K Poly Haven JPG maps with Lanczos filtering to WebP: "
            "1024 albedo (quality 88), 512 OpenGL +Y normal (quality 95), and 512 "
            "roughness (quality 90), method 6. No color grading, crop, or content "
            "edit; metadata stripped."
        ),
    },
    {
        "key": "pavement",
        "title": "Pavement 01",
        "author": "Rob Tuytel",
        "sourcePage": "https://polyhaven.com/a/pavement_01",
        "provider": "Poly Haven",
        "license": "CC0 1.0",
        "licenseUrl": CC0_DEED,
        "licensePage": POLYHAVEN_LICENSE_PAGE,
        "files": {
            "diffuse": f"{POLYHAVEN_BASE}/pavement_01/pavement_01_diff_1k.jpg",
            "normal": f"{POLYHAVEN_BASE}/pavement_01/pavement_01_nor_gl_1k.jpg",
            "roughness": f"{POLYHAVEN_BASE}/pavement_01/pavement_01_rough_1k.jpg",
        },
        "modifications": (
            "Resized with Lanczos filtering to WebP (1024 albedo, 512 OpenGL +Y "
            "normal, 512 roughness). Albedo converted to Rec.709 luma, normalized "
            "from the 5th-95th percentile interval to the 0.65-1.0 range, clamped, "
            "and written with equal R/G/B so the runtime tint controls the palette. "
            "Normal and roughness stay linear; metadata stripped."
        ),
    },
    {
        "key": "facade",
        "title": "Beige Wall 001",
        "author": "Dimitrios Savva (photography) and Rico Cilliers (processing)",
        "sourcePage": "https://polyhaven.com/a/beige_wall_001",
        "provider": "Poly Haven",
        "license": "CC0 1.0",
        "licenseUrl": CC0_DEED,
        "licensePage": POLYHAVEN_LICENSE_PAGE,
        "files": {
            "diffuse": f"{POLYHAVEN_BASE}/beige_wall_001/beige_wall_001_diff_1k.jpg",
            "normal": f"{POLYHAVEN_BASE}/beige_wall_001/beige_wall_001_nor_gl_1k.jpg",
            "roughness": f"{POLYHAVEN_BASE}/beige_wall_001/beige_wall_001_rough_1k.jpg",
        },
        "modifications": (
            "Resized with Lanczos filtering to WebP (1024 albedo, 512 OpenGL +Y "
            "normal, 512 roughness). Albedo converted to Rec.709 luma, normalized "
            "from the 5th-95th percentile interval to the 0.78-1.0 range, clamped, "
            "and written with equal R/G/B so each building keeps its runtime tint. "
            "Normal and roughness stay linear; metadata stripped."
        ),
    },
    {
        "key": "bark",
        "title": "Bark Brown 02",
        "author": "Rob Tuytel",
        "sourcePage": "https://polyhaven.com/a/bark_brown_02",
        "provider": "Poly Haven",
        "license": "CC0 1.0",
        "licenseUrl": CC0_DEED,
        "licensePage": POLYHAVEN_LICENSE_PAGE,
        "files": {
            "diffuse": f"{POLYHAVEN_BASE}/bark_brown_02/bark_brown_02_diff_1k.jpg",
            "normal": f"{POLYHAVEN_BASE}/bark_brown_02/bark_brown_02_nor_gl_1k.jpg",
            "roughness": f"{POLYHAVEN_BASE}/bark_brown_02/bark_brown_02_rough_1k.jpg",
        },
        "modifications": (
            "Resized with Lanczos filtering to 512 WebP: albedo quality 88, OpenGL "
            "+Y normal quality 95, roughness quality 90. Albedo converted to "
            "Rec.709 luma, normalized from the 5th-95th percentile interval to the "
            "0.45-0.85 range, clamped, equal R/G/B. Data maps stay linear; "
            "metadata stripped."
        ),
    },
    {
        "key": "car",
        "title": "Blue Metal Plate",
        "author": "Rob Tuytel",
        "sourcePage": "https://polyhaven.com/a/blue_metal_plate",
        "provider": "Poly Haven",
        "license": "CC0 1.0",
        "licenseUrl": CC0_DEED,
        "licensePage": POLYHAVEN_LICENSE_PAGE,
        "files": {
            "diffuse": f"{POLYHAVEN_BASE}/blue_metal_plate/blue_metal_plate_diff_1k.jpg",
            "normal": f"{POLYHAVEN_BASE}/blue_metal_plate/blue_metal_plate_nor_gl_1k.jpg",
            "roughness": f"{POLYHAVEN_BASE}/blue_metal_plate/blue_metal_plate_rough_1k.jpg",
        },
        "modifications": (
            "All three maps cropped to the inspected region (left=320, top=256, "
            "right=704, bottom=640), then resized to 512 WebP: albedo quality 88, "
            "OpenGL +Y normal quality 95, roughness quality 90. The crop excludes "
            "vertical panel seams. Albedo converted to Rec.709 luma, normalized to "
            "0.75-1.0, equal R/G/B. Roughness remapped per channel to "
            "0.24 + 0.16 x source. Clamped UVs and per-instance paint tint are "
            "runtime material settings; metadata stripped."
        ),
    },
    {
        "key": "foliage",
        "title": "Leaf Set 001",
        "author": "ambientCG",
        "sourcePage": "https://ambientcg.com/a/LeafSet001",
        "provider": "ambientCG",
        "license": "CC0 1.0",
        "licenseUrl": CC0_DEED,
        "licensePage": AMBIENTCG_LICENSE_PAGE,
        "files": {
            "zip": "https://ambientcg.com/get?file=LeafSet001_1K-JPG.zip",
        },
        "zip_members": {
            "diffuse": "LeafSet001_1K-JPG_Color.jpg",
            "normal": "LeafSet001_1K-JPG_NormalGL.jpg",
            "opacity": "LeafSet001_1K-JPG_Opacity.jpg",
            "roughness": "LeafSet001_1K-JPG_Roughness.jpg",
        },
        "modifications": (
            "Decoded the four named 1K JPG maps from the ambientCG ZIP and resized "
            "them with Lanczos filtering to 512 WebP: albedo quality 88, OpenGL +Y "
            "normal quality 95, roughness quality 90. Albedo converted to Rec.709 "
            "luma using only opacity>128 pixels for the 5th-95th percentile, "
            "normalized to 0.55-1.0, equal R/G/B; the source opacity became the "
            "WebP alpha channel and the nearest opaque RGB was dilated four pixels "
            "into transparent regions to suppress mip halos. Data maps stay linear; "
            "metadata stripped."
        ),
    },
]

# The already shipped grass set is reused for the Low 512 variant; these files
# are repository files, not downloads (spec 4.3, last row).
GRASS_SOURCES = {
    "diffuse": REPO_ROOT
    / "apps/web/public/assets/textures/grass/grass_ground_diff_1k.jpg",
    "normal": REPO_ROOT
    / "apps/web/public/assets/textures/grass/grass_ground_nor_gl_1k.jpg",
    "roughness": REPO_ROOT
    / "apps/web/public/assets/textures/grass/grass_ground_rough_1k.jpg",
}
GRASS_URLS = {
    "diffuse": f"{POLYHAVEN_BASE}/grass_ground/grass_ground_diff_1k.jpg",
    "normal": f"{POLYHAVEN_BASE}/grass_ground/grass_ground_nor_gl_1k.jpg",
    "roughness": f"{POLYHAVEN_BASE}/grass_ground/grass_ground_rough_1k.jpg",
}
GRASS_RETRIEVED_AT = "2026-12-06"


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def utc_today() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def cached_name(url: str) -> str:
    parsed = urllib.parse.urlsplit(url)
    base = Path(urllib.parse.unquote(parsed.path)).name
    if parsed.query:
        # ambientCG serves the ZIP from /get?file=...; keep a stable file name.
        query = urllib.parse.parse_qs(parsed.query)
        base = (query.get("file") or [base])[0]
    return base


def load_download_log(cache: Path) -> dict:
    log_path = cache / "download-log.json"
    if log_path.exists():
        return json.loads(log_path.read_text("utf-8"))
    return {}


def save_download_log(cache: Path, log: dict) -> None:
    log_path = cache / "download-log.json"
    log_path.write_text(json.dumps(log, indent=2, sort_keys=True) + "\n", "utf-8")


def download(url: str, destination: Path, log: dict) -> dict:
    """Download once; reuse a cached file and keep its original retrieval date."""
    if destination.exists() and destination.stat().st_size > 0:
        entry = log.get(url)
        if entry and entry.get("cacheFile") == destination.name:
            entry["reused"] = True
            return entry
        # A file exists without a log entry (for example after a manual copy);
        # label the date as unknown rather than claiming a fresh download.
        entry = {
            "url": url,
            "cacheFile": destination.name,
            "downloadedAtUtc": None,
            "note": "Cached file present without a download-log entry; retrieval date unknown.",
        }
        log[url] = entry
        return entry

    parsed = urllib.parse.urlsplit(url)
    if parsed.scheme != "https" or parsed.hostname not in ALLOWED_HOSTS:
        raise SystemExit(f"error: refusing to download from unlisted host: {url}")

    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        # The scheme and the host were checked above.
        # nosemgrep: python.lang.security.audit.dynamic-urllib-use-detected.dynamic-urllib-use-detected
        with urllib.request.urlopen(request, timeout=120) as response:
            if response.status != 200:
                raise SystemExit(f"error: HTTP {response.status} for {url}")
            payload = response.read()
    except (urllib.error.URLError, TimeoutError) as error:
        raise SystemExit(f"error: download failed for {url}: {error}")

    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_bytes(payload)
    entry = {
        "url": url,
        "cacheFile": destination.name,
        "downloadedAtUtc": utc_today(),
        "bytes": len(payload),
        "sha256": hashlib.sha256(payload).hexdigest(),
        "reused": False,
    }
    log[url] = entry
    return entry


def open_jpeg(path: Path) -> Image.Image:
    with Image.open(path) as probe:
        probe.verify()
    image = Image.open(path)
    image.load()
    if image.format != "JPEG":
        raise SystemExit(f"error: {path} is not a JPEG (format={image.format})")
    if image.width < 512 or image.height < 512:
        raise SystemExit(f"error: {path} is {image.width}x{image.height}, expected at least 512")
    return image.convert("RGB")


def rec709_luma(image: Image.Image) -> Image.Image:
    """8-bit Rec.709 luma (coefficients applied to the sRGB-encoded values)."""
    red, green, blue = image.convert("RGB").split()
    # Integer fixed-point form of 0.2126R + 0.7152G + 0.0722B with rounding;
    # ImageMath only accepts integer constants.
    return ImageMath.lambda_eval(
        lambda args: args["convert"](
            (args["r"] * 2126 + args["g"] * 7152 + args["b"] * 722 + 5000) / 10000, "L"
        ),
        r=red,
        g=green,
        b=blue,
    )


def percentile_bounds(histogram: list[int], low_fraction: float, high_fraction: float) -> tuple[int, int]:
    total = sum(histogram)
    if total <= 0:
        raise SystemExit("error: empty luma histogram")
    low_target = low_fraction * total
    high_target = high_fraction * total
    cumulative = 0
    low_value = 0
    high_value = 255
    low_found = False
    for value, count in enumerate(histogram):
        cumulative += count
        if not low_found and cumulative >= low_target:
            low_value = value
            low_found = True
        if cumulative >= high_target:
            high_value = value
            break
    if high_value <= low_value:
        high_value = min(255, low_value + 1)
    return low_value, high_value


def normalize_luma(
    image: Image.Image,
    range_low: float,
    range_high: float,
    mask: Image.Image | None = None,
) -> Image.Image:
    """Map the 5th-95th Rec.709 luma percentile interval to a grayscale range."""
    luma = rec709_luma(image)
    if mask is None:
        histogram = luma.histogram()
    else:
        histogram = [0] * 256
        luma_pixels = luma.load()
        mask_pixels = mask.load()
        width, height = luma.size
        for y in range(height):
            for x in range(width):
                if mask_pixels[x, y]:
                    histogram[luma_pixels[x, y]] += 1

    low_value, high_value = percentile_bounds(histogram, 0.05, 0.95)
    span = high_value - low_value
    low_byte = round(range_low * 255)
    high_byte = round(range_high * 255)
    lookup = []
    for value in range(256):
        t = (value - low_value) / span
        t = min(1.0, max(0.0, t))
        lookup.append(round(low_byte + (high_byte - low_byte) * t))

    mapped = luma.point(lookup)
    return Image.merge("RGB", (mapped, mapped, mapped))


def roughness_curve(image: Image.Image) -> Image.Image:
    """Per-channel remap to 0.24 + 0.16 x source (car paint)."""
    lookup = [round((0.24 + 0.16 * (value / 255.0)) * 255) for value in range(256)]
    red, green, blue = image.convert("RGB").split()
    return Image.merge("RGB", (red.point(lookup), green.point(lookup), blue.point(lookup)))


def resize(image: Image.Image, size: tuple[int, int]) -> Image.Image:
    return image.resize(size, Image.LANCZOS)


def dilate_rgb(image: Image.Image, pixels: int) -> Image.Image:
    """Propagate the nearest opaque RGB outward into transparent pixels."""
    width, height = image.size
    result = image.copy()
    pixels_data = result.load()
    for _ in range(pixels):
        source = result.copy().load()
        updates: list[tuple[int, int, tuple[int, int, int, int]]] = []
        for y in range(height):
            for x in range(width):
                if source[x, y][3] != 0:
                    continue
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < width and 0 <= ny < height:
                        neighbour = source[nx, ny]
                        if neighbour[3] != 0:
                            updates.append((x, y, (neighbour[0], neighbour[1], neighbour[2], 0)))
                            break
        if not updates:
            break
        for x, y, value in updates:
            pixels_data[x, y] = value
    return result


def save_webp(image: Image.Image, destination: Path, quality: int) -> None:
    destination.parent.mkdir(parents=True, exist_ok=True)
    # Drop any carried metadata (EXIF, ICC, text) before encoding.
    image.info = {}
    image.save(destination, "WEBP", quality=quality, method=WEBP_METHOD)


def webp_dimensions(path: Path) -> tuple[int, int, bool]:
    """Read WebP dimensions and alpha presence without a full decode dependency."""
    with Image.open(path) as image:
        width, height = image.size
        has_alpha = image.mode in ("RGBA", "LA") or (
            image.mode == "P" and "transparency" in image.info
        )
        image.load()
        # Decoding confirms the RIFF payload is structurally valid.
        return width, height, has_alpha


def ensure_webp_signature(path: Path) -> None:
    header = path.read_bytes()[:16]
    if header[0:4] != b"RIFF" or header[8:12] != b"WEBP":
        raise SystemExit(f"error: {path} is not a valid RIFF/WEBP file")


def verify_zip(path: Path, expected: Iterable[str]) -> dict[str, bytes]:
    if not zipfile.is_zipfile(path):
        raise SystemExit(f"error: {path} is not a ZIP archive")
    contents: dict[str, bytes] = {}
    # The official ambientCG archive ships USD/Blender/MaterialX/Tres and a
    # preview PNG next to the PBR JPGs. Those members are never extracted or
    # executed; only the four named JPG maps are read into memory. Members
    # outside this known set are rejected rather than trusted.
    allowed_members = (".jpg", ".jpeg", ".png", ".usdc", ".blend", ".mtlx", ".tres")
    with zipfile.ZipFile(path) as archive:
        names = archive.namelist()
        for name in names:
            if not name.lower().endswith(allowed_members):
                raise SystemExit(f"error: unexpected ZIP member {name!r} in {path.name}")
        lowered_names = {name.lower(): name for name in names}
        for member in expected:
            actual = lowered_names.get(member.lower())
            if actual is None:
                raise SystemExit(f"error: {path.name} does not contain {member}")
            data = archive.read(actual)
            with Image.open(io.BytesIO(data)) as image:
                image.verify()
            contents[member] = data
    return contents


def open_image_bytes(data: bytes, label: str) -> Image.Image:
    with Image.open(io.BytesIO(data)) as probe:
        probe.verify()
    image = Image.open(io.BytesIO(data))
    image.load()
    if image.format != "JPEG":
        raise SystemExit(f"error: {label} is not a JPEG (format={image.format})")
    return image.convert("RGB")


def fail_over_caps(groups: dict[str, list[dict]], total: int) -> None:
    subtotal = 0
    over = False
    for group, cap in GROUP_CAPS.items():
        size = sum(item["bytes"] for item in groups.get(group, []))
        subtotal += size
        if size > cap:
            over = True
            print(f"error: group {group} is {size} bytes, cap is {cap}", file=sys.stderr)
    if subtotal > GROUP_SUBTOTAL_CAP:
        over = True
        print(f"error: group subtotal {subtotal} exceeds {GROUP_SUBTOTAL_CAP}", file=sys.stderr)
    if total > TOTAL_INCREASE_CAP:
        over = True
        print(f"error: total {total} exceeds {TOTAL_INCREASE_CAP}", file=sys.stderr)
    if over:
        raise SystemExit("error: committed byte caps are exceeded; no substitution is authorized")


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--provenance", required=True, type=Path)
    parser.add_argument("--confirm-cc0-review", required=True, metavar="YYYY-MM-DD")
    args = parser.parse_args()

    review_date = args.confirm_cc0_review
    try:
        datetime.strptime(review_date, "%Y-%m-%d")
    except ValueError:
        raise SystemExit("error: --confirm-cc0-review must be a YYYY-MM-DD date")

    cache: Path = args.cache.resolve()
    output: Path = args.output.resolve()
    cache.mkdir(parents=True, exist_ok=True)
    output.mkdir(parents=True, exist_ok=True)

    log = load_download_log(cache)
    groups: dict[str, list[dict]] = {key: [] for key in GROUP_CAPS}
    provenance_sources: list[dict] = []

    for source in SOURCES:
        group = source["key"]
        file_records: dict[str, dict] = {}
        decoded: dict[str, Image.Image] = {}

        if "zip" in source["files"]:
            zip_url = source["files"]["zip"]
            zip_path = cache / cached_name(zip_url)
            record = download(zip_url, zip_path, log)
            file_records["zip"] = record
            contents = verify_zip(zip_path, source["zip_members"].values())
            for role, member in source["zip_members"].items():
                decoded[role] = open_image_bytes(contents[member], member)
                file_records[role] = {
                    "url": zip_url,
                    "zipMember": member,
                    "bytes": len(contents[member]),
                    "sha256": hashlib.sha256(contents[member]).hexdigest(),
                }
        else:
            for role, url in source["files"].items():
                target = cache / cached_name(url)
                file_records[role] = download(url, target, log)
                decoded[role] = open_jpeg(target)

        size_1024 = (1024, 1024)
        size_512 = (512, 512)

        if group == "road":
            save_webp(
                resize(decoded["diffuse"], size_1024),
                output / "road/asphalt_floor_albedo_1024.webp",
                WEBP_QUALITY_ALBEDO,
            )
            save_webp(
                resize(decoded["diffuse"], size_512),
                output / "road/asphalt_floor_albedo_512.webp",
                WEBP_QUALITY_ALBEDO,
            )
            save_webp(
                resize(decoded["normal"], size_512),
                output / "road/asphalt_floor_normal_512.webp",
                WEBP_QUALITY_NORMAL,
            )
            save_webp(
                resize(decoded["roughness"], size_512),
                output / "road/asphalt_floor_roughness_512.webp",
                WEBP_QUALITY_ROUGHNESS,
            )
        elif group == "pavement":
            albedo_1024 = normalize_luma(decoded["diffuse"], 0.65, 1.0)
            save_webp(
                resize(albedo_1024, size_1024),
                output / "pavement/pavement_01_albedo_1024.webp",
                WEBP_QUALITY_ALBEDO,
            )
            save_webp(
                resize(albedo_1024, size_512),
                output / "pavement/pavement_01_albedo_512.webp",
                WEBP_QUALITY_ALBEDO,
            )
            save_webp(
                resize(decoded["normal"], size_512),
                output / "pavement/pavement_01_normal_512.webp",
                WEBP_QUALITY_NORMAL,
            )
            save_webp(
                resize(decoded["roughness"], size_512),
                output / "pavement/pavement_01_roughness_512.webp",
                WEBP_QUALITY_ROUGHNESS,
            )
        elif group == "facade":
            albedo_1024 = normalize_luma(decoded["diffuse"], 0.78, 1.0)
            save_webp(
                resize(albedo_1024, size_1024),
                output / "facade/beige_wall_001_albedo_1024.webp",
                WEBP_QUALITY_ALBEDO,
            )
            save_webp(
                resize(albedo_1024, size_512),
                output / "facade/beige_wall_001_albedo_512.webp",
                WEBP_QUALITY_ALBEDO,
            )
            save_webp(
                resize(decoded["normal"], size_512),
                output / "facade/beige_wall_001_normal_512.webp",
                WEBP_QUALITY_NORMAL,
            )
            save_webp(
                resize(decoded["roughness"], size_512),
                output / "facade/beige_wall_001_roughness_512.webp",
                WEBP_QUALITY_ROUGHNESS,
            )
        elif group == "bark":
            albedo = normalize_luma(resize(decoded["diffuse"], size_512), 0.45, 0.85)
            save_webp(
                albedo, output / "bark/bark_brown_02_albedo_512.webp", WEBP_QUALITY_ALBEDO
            )
            save_webp(
                resize(decoded["normal"], size_512),
                output / "bark/bark_brown_02_normal_512.webp",
                WEBP_QUALITY_NORMAL,
            )
            save_webp(
                resize(decoded["roughness"], size_512),
                output / "bark/bark_brown_02_roughness_512.webp",
                WEBP_QUALITY_ROUGHNESS,
            )
        elif group == "car":
            crop = (320, 256, 704, 640)
            cropped = {
                role: decoded[role].crop(crop)
                for role in ("diffuse", "normal", "roughness")
            }
            albedo = normalize_luma(resize(cropped["diffuse"], size_512), 0.75, 1.0)
            save_webp(albedo, output / "car/car_paint_albedo_512.webp", WEBP_QUALITY_ALBEDO)
            save_webp(
                resize(cropped["normal"], size_512),
                output / "car/car_paint_normal_512.webp",
                WEBP_QUALITY_NORMAL,
            )
            save_webp(
                roughness_curve(resize(cropped["roughness"], size_512)),
                output / "car/car_paint_roughness_512.webp",
                WEBP_QUALITY_ROUGHNESS,
            )
        elif group == "foliage":
            opacity = resize(decoded["opacity"].convert("L"), size_512)
            opaque_mask = opacity.point(lambda value: 255 if value > 128 else 0)
            albedo = normalize_luma(
                resize(decoded["diffuse"], size_512),
                0.55,
                1.0,
                mask=opaque_mask,
            )
            rgba = albedo.convert("RGBA")
            rgba.putalpha(opacity)
            dilated = dilate_rgb(rgba, 4)
            save_webp(
                dilated,
                output / "foliage/leaf_cluster_albedo_alpha_512.webp",
                WEBP_QUALITY_ALBEDO,
            )
            save_webp(
                resize(decoded["normal"], size_512),
                output / "foliage/leaf_cluster_normal_512.webp",
                WEBP_QUALITY_NORMAL,
            )
            save_webp(
                resize(decoded["roughness"], size_512),
                output / "foliage/leaf_cluster_roughness_512.webp",
                WEBP_QUALITY_ROUGHNESS,
            )

        provenance_sources.append(
            {
                "key": group,
                "title": source["title"],
                "author": source["author"],
                "provider": source["provider"],
                "sourcePage": source["sourcePage"],
                "license": source["license"],
                "licenseUrl": source["licenseUrl"],
                "licensePageReviewed": source["licensePage"],
                "reviewedAt": review_date,
                "retrievedAt": file_records.get("zip", file_records.get("diffuse", {})).get(
                    "downloadedAtUtc"
                ),
                "downloadUrls": sorted(
                    {
                        record.get("url")
                        for record in file_records.values()
                        if record.get("url")
                    }
                ),
                "modifications": source["modifications"],
                "sourceFiles": file_records,
            }
        )

    # Existing grass set: downsample the shipped 1K JPGs, never re-download.
    grass_records = {}
    for role, repository_path in GRASS_SOURCES.items():
        if not repository_path.exists():
            raise SystemExit(f"error: missing shipped grass map {repository_path}")
        grass_records[role] = {
            "repositoryPath": str(repository_path.relative_to(REPO_ROOT)),
            "url": GRASS_URLS[role],
            "bytes": repository_path.stat().st_size,
            "sha256": sha256_file(repository_path),
        }
    grass_albedo = open_jpeg(GRASS_SOURCES["diffuse"])
    grass_normal = open_jpeg(GRASS_SOURCES["normal"])
    grass_roughness = open_jpeg(GRASS_SOURCES["roughness"])
    save_webp(
        resize(grass_albedo, (512, 512)),
        output / "grass/grass_ground_albedo_512.webp",
        WEBP_QUALITY_ALBEDO,
    )
    save_webp(
        resize(grass_normal, (512, 512)),
        output / "grass/grass_ground_normal_512.webp",
        WEBP_QUALITY_NORMAL,
    )
    save_webp(
        resize(grass_roughness, (512, 512)),
        output / "grass/grass_ground_roughness_512.webp",
        WEBP_QUALITY_ROUGHNESS,
    )
    provenance_sources.append(
        {
            "key": "grass",
            "title": "Grass Ground",
            "author": "Charlotte Baglioni",
            "provider": "Poly Haven",
            "sourcePage": "https://polyhaven.com/a/grass_ground",
            "license": "CC0 1.0",
            "licenseUrl": CC0_DEED,
            "licensePageReviewed": POLYHAVEN_LICENSE_PAGE,
            "reviewedAt": review_date,
            "retrievedAt": GRASS_RETRIEVED_AT,
            "downloadUrls": [GRASS_URLS["diffuse"], GRASS_URLS["normal"], GRASS_URLS["roughness"]],
            "modifications": (
                "Derived Low-tier variant: the already shipped 1K JPG maps were "
                "downsampled with Lanczos filtering to 512 WebP (albedo quality 88, "
                "normal quality 95, roughness quality 90) without re-downloading or "
                "changing the High/Medium grass source. Metadata stripped."
            ),
            "sourceFiles": grass_records,
        }
    )

    # ------------------------------------------------------------------
    # Evidence: inventory, dimensions, hashes, and byte caps.
    # ------------------------------------------------------------------
    inventory = []
    total_new_bytes = 0
    for group in GROUP_CAPS:
        for path in sorted((output / group).glob("*.webp")):
            ensure_webp_signature(path)
            width, height, has_alpha = webp_dimensions(path)
            size = path.stat().st_size
            expected_dimension = 1024 if "_1024" in path.name else 512
            if (width, height) != (expected_dimension, expected_dimension):
                raise SystemExit(
                    f"error: {path.name} is {width}x{height}, expected "
                    f"{expected_dimension}x{expected_dimension}"
                )
            record = {
                "group": group,
                "path": f"/assets/textures/{group}/{path.name}",
                "bytes": size,
                "width": width,
                "height": height,
                "hasAlpha": has_alpha,
                "sha256": sha256_file(path),
            }
            groups[group].append(record)
            inventory.append(record)
            total_new_bytes += size

    fail_over_caps(groups, total_new_bytes)

    expected_counts = {"road": 4, "pavement": 4, "facade": 4, "grass": 3, "bark": 3, "car": 3, "foliage": 3}
    for group, expected_count in expected_counts.items():
        actual = len(groups[group])
        if actual != expected_count:
            raise SystemExit(f"error: group {group} has {actual} files, expected {expected_count}")
    if len(inventory) != 24:
        raise SystemExit(f"error: wrote {len(inventory)} files, expected 24")

    save_download_log(cache, log)

    payload = {
        "task": "TASK-016",
        "spec": "docs/specs/TASK-016-visual-fidelity.md",
        "generatedAtUtc": utc_today(),
        "confirmedCc0Review": review_date,
        "providers": [
            {"name": "Poly Haven", "license": "CC0 1.0", "licenseUrl": CC0_DEED, "licensePage": POLYHAVEN_LICENSE_PAGE},
            {
                "name": "ambientCG",
                "license": "CC0 1.0",
                "licenseUrl": CC0_DEED,
                "licensePage": AMBIENTCG_LICENSE_PAGE,
            },
        ],
        "conversion": {
            "library": f"Pillow {PIL.__version__}",
            "resampling": "Lanczos",
            "albedoQuality": WEBP_QUALITY_ALBEDO,
            "normalQuality": WEBP_QUALITY_NORMAL,
            "roughnessQuality": WEBP_QUALITY_ROUGHNESS,
            "method": WEBP_METHOD,
            "luma": "Rec.709 coefficients 0.2126 R + 0.7152 G + 0.0722 B over the sRGB-encoded values; 5th-95th percentile interval linearly mapped and clamped; equal R/G/B output",
            "carPaintCrop": [320, 256, 704, 640],
            "carPaintRoughnessRemap": "0.24 + 0.16 x source per channel",
            "foliageAlpha": "source opacity becomes WebP alpha; percentiles use opacity>128 pixels; nearest opaque RGB dilated 4 px",
            "metadata": "EXIF/ICC/text stripped before encoding",
        },
        "sources": provenance_sources,
        "groups": groups,
        "caps": {"groups": GROUP_CAPS, "groupSubtotal": GROUP_SUBTOTAL_CAP, "totalIncrease": TOTAL_INCREASE_CAP},
        "totalNewBytes": total_new_bytes,
    }

    for group in GROUP_CAPS:
        size = sum(item["bytes"] for item in groups[group])
        print(
            f"{group:<9} {len(groups[group])} files "
            f"{size:>9} B / cap {GROUP_CAPS[group]:>9} B"
        )
    group_subtotal = sum(sum(item["bytes"] for item in groups[group]) for group in GROUP_CAPS)
    print(f"{'subtotal':<9} {len(inventory)} files {group_subtotal:>9} B / cap {GROUP_SUBTOTAL_CAP:>9} B")
    print(f"{'total':<9}            {total_new_bytes:>9} B / cap {TOTAL_INCREASE_CAP:>9} B")

    args.provenance.parent.mkdir(parents=True, exist_ok=True)
    args.provenance.write_text(json.dumps(payload, indent=2) + "\n", "utf-8")
    print(f"\nWrote {len(inventory)} WebP files to {output}")
    print(f"Wrote provenance report to {args.provenance}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
