#!/usr/bin/env python3
"""Offline converter for the TASK-017 photographic prop material set.

This utility is an opt-in host tool. It is never imported by the application,
the build, the container, or the quality gate. It reads only a caller-selected
manual-intake source directory plus the shipped foliage albedo, validates every
untrusted archive and image, and writes exactly the 24 WebP derivatives listed
in `docs/specs/TASK-017-prop-fidelity.md` section 4.6.

Hard rules:

- **No network capability.** This module imports no network client and never
  resolves a URL. A test disables socket creation and still runs the converter.
- **Manual-drop contract.** `--source-dir` is required and holds
  `source-selection.json`, `sharetextures/<group>/`, and `scripted/<group>/`.
  Raw sources never enter the repository or `apps/web/public`.
- **Fail closed.** Pending or ambiguous selection, missing evidence, a hash
  mismatch, a ShareTextures direct-file URL, an unexpected ZIP member, a
  symlink, truncated input, or any group/total cap failure aborts the run
  without writing an incomplete set.
- **Deterministic recipe.** Lanczos resizing; WebP quality 88/95/90, method 6;
  Rec.709 luma normalized from the 5th-95th percentile to the prescribed
  grayscale range for palette-controlled albedo; OpenGL +Y normal maps (a
  recorded DirectX source has its green channel inverted once); metadata
  stripped; opaque garden RGB filled from the nearest originally opaque pixel.

Usage (from the repository root, after the manual and scripted intake):

    python3 scripts/prepare-prop-fidelity-assets.py \\
      --source-dir /tmp/opencode/task017-assets \\
      --output apps/web/public/assets/textures \\
      --provenance docs/reviews/TASK-017/asset-provenance.json \\
      --confirm-cc0-review 2026-12-08
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import re
import sys
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterable

try:
    import PIL
    from PIL import Image, ImageFilter, ImageMath
except ImportError:  # pragma: no cover - environment guard
    print("error: Pillow is required (python3 -m pip install --user Pillow)", file=sys.stderr)
    sys.exit(2)


REPO_ROOT = Path(__file__).resolve().parent.parent
CC0_LICENSE = "CC0 1.0"
CC0_DEED = "https://creativecommons.org/publicdomain/zero/1.0/"
POLYHAVEN_LICENSE_PAGE = "https://polyhaven.com/license"
AMBIENTCG_LICENSE_PAGE = "https://docs.ambientcg.com/license/"

WEBP_QUALITY_ALBEDO = 88
WEBP_QUALITY_NORMAL = 95
WEBP_QUALITY_ROUGHNESS = 90
WEBP_METHOD = 6

MAX_IMAGE_BYTES = 64 * 1024 * 1024
MAX_ARCHIVE_UNCOMPRESSED = 256 * 1024 * 1024
MAX_ARCHIVE_MEMBERS = 16
MAX_IMAGE_PIXELS = 64_000_000
MIN_SOURCE_DIMENSION = 1024
METAL_FALLBACK_CROP = (320, 256, 704, 640)

GARDEN_INPUT = (
    REPO_ROOT / "apps/web/public/assets/textures/foliage/leaf_cluster_albedo_alpha_512.webp"
)
GARDEN_NORMAL = "/assets/textures/foliage/leaf_cluster_normal_512.webp"
GARDEN_ROUGHNESS = "/assets/textures/foliage/leaf_cluster_roughness_512.webp"

# The exact ShareTextures asset pages from spec section 4.3. A direct file URL
# anywhere in the record or the manifest is a hard failure.
SHARETEXTURES_PAGES = {
    "roof": "https://www.sharetextures.com/textures/roof/roof-10",
    "wood": "https://www.sharetextures.com/textures/wood/anigre-1",
    "masonry": "https://www.sharetextures.com/textures/plaster/plaster-51",
    "metal": "https://www.sharetextures.com/textures/metal/iron-1",
    "fabric": "https://www.sharetextures.com/textures/fabric/fabric-175",
    "soil": "https://www.sharetextures.com/textures/ground/ground-18",
}

POLYHAVEN_PAGES = {
    "sand": "https://polyhaven.com/a/playground_sand",
    "roof": "https://polyhaven.com/a/roof_tiles",
    "wood": "https://polyhaven.com/a/wooden_planks",
    "masonry": "https://polyhaven.com/a/stone_tile_wall",
    "metal": "https://polyhaven.com/a/blue_metal_plate",
    "fabric": "https://polyhaven.com/a/rough_linen",
    "soil": "https://polyhaven.com/a/dirt",
}

# Group recipe from spec sections 4.1 and 4.6: grayscale range, output files,
# and the exact per-group cap. The eight caps sum to 4,194,304 bytes.
GROUP_SPECS: dict[str, dict] = {
    "roof": {
        "gray": (0.55, 0.95),
        "cap": 917_504,
        "outputs": [
            ("albedo", 1024, "roof/clay_roof_albedo_1024.webp"),
            ("albedo", 512, "roof/clay_roof_albedo_512.webp"),
            ("normal", 512, "roof/clay_roof_normal_512.webp"),
            ("roughness", 512, "roof/clay_roof_roughness_512.webp"),
        ],
    },
    "wood": {
        "gray": (0.45, 0.90),
        "cap": 917_504,
        "outputs": [
            ("albedo", 1024, "wood/fine_wood_albedo_1024.webp"),
            ("albedo", 512, "wood/fine_wood_albedo_512.webp"),
            ("normal", 512, "wood/fine_wood_normal_512.webp"),
            ("roughness", 512, "wood/fine_wood_roughness_512.webp"),
        ],
    },
    "masonry": {
        "gray": (0.65, 1.00),
        "cap": 524_288,
        "outputs": [
            ("albedo", 512, "masonry/mineral_plaster_albedo_512.webp"),
            ("normal", 512, "masonry/mineral_plaster_normal_512.webp"),
            ("roughness", 512, "masonry/mineral_plaster_roughness_512.webp"),
        ],
    },
    "metal": {
        "gray": (0.55, 0.95),
        "cap": 393_216,
        "outputs": [
            ("albedo", 512, "metal/brushed_metal_albedo_512.webp"),
            ("normal", 512, "metal/brushed_metal_normal_512.webp"),
            ("roughness", 512, "metal/brushed_metal_roughness_512.webp"),
        ],
    },
    "fabric": {
        "gray": (0.60, 1.00),
        "cap": 393_216,
        "outputs": [
            ("albedo", 512, "fabric/linen_albedo_512.webp"),
            ("normal", 512, "fabric/linen_normal_512.webp"),
            ("roughness", 512, "fabric/linen_roughness_512.webp"),
        ],
    },
    "soil": {
        "gray": (0.35, 0.80),
        "cap": 393_216,
        "outputs": [
            ("albedo", 512, "soil/brown_soil_albedo_512.webp"),
            ("normal", 512, "soil/brown_soil_normal_512.webp"),
            ("roughness", 512, "soil/brown_soil_roughness_512.webp"),
        ],
    },
    "sand": {
        "gray": (0.65, 1.00),
        "cap": 393_216,
        "outputs": [
            ("albedo", 512, "sand/playground_sand_albedo_512.webp"),
            ("normal", 512, "sand/playground_sand_normal_512.webp"),
            ("roughness", 512, "sand/playground_sand_roughness_512.webp"),
        ],
    },
    "garden": {
        "gray": None,
        "cap": 262_144,
        "outputs": [("albedo", 512, "garden/leaf_surface_albedo_512.webp")],
    },
}

GROUP_CAP_SUM = sum(spec["cap"] for spec in GROUP_SPECS.values())
assert GROUP_CAP_SUM == 4_194_304, "group caps must sum to the approved 4,194,304 bytes"

SHARETEXTURES_GROUPS = ("roof", "wood", "masonry", "metal", "fabric", "soil")

# Exact credited titles/authors from spec section 4.3.
MANUAL_CREDITS = {
    "roof": (
        "Roof 10",
        "M.Tolga Arslan (processing), Ozgen Karagol Arslan (photography)",
    ),
    "wood": (
        "Anigre 1",
        "M.Tolga Arslan (processing), Ozgen Karagol Arslan (photography)",
    ),
    "masonry": ("Plaster 51", "M.Tolga Arslan (processing)"),
    "metal": ("Iron 1", "M.Tolga Arslan (processing)"),
    "fabric": (
        "Fabric 175",
        "M.Tolga Arslan (processing), Ozgen Karagol Arslan (photography)",
    ),
    "soil": ("Ground 18", "M.Tolga Arslan (processing)"),
}
FILE_ROLE_PATTERN = re.compile(
    r"_(basecolor|diffuse|normal|roughness|height|ambientocclusion|metallic|mask)"
    r"-(?:1k|1K)$",
    re.IGNORECASE,
)
ALLOWED_IMAGE_SUFFIXES = {".png", ".jpg", ".jpeg"}
REQUIRED_ROLES = ("basecolor", "normal", "roughness")
READ_ROLES = ("basecolor", "normal", "roughness")
SENSITIVE_DIRECT_URL = re.compile(
    r"https?://(?:[a-z0-9-]+\.)*sharetextures\.com/(?:[^\s\"')]*\.(?:png|jpe?g|webp|zip|blend|fbx|obj|glb|gltf)\b)",
    re.IGNORECASE,
)
DRIVE_LETTER = re.compile(r"^[A-Za-z]:")


class ConversionError(SystemExit):
    """Fail-closed conversion error."""


def fail(message: str) -> "ConversionError":
    raise ConversionError(f"error: {message}")


# ---------------------------------------------------------------------------
# Deterministic image helpers
# ---------------------------------------------------------------------------


def sha256_bytes(payload: bytes) -> str:
    return hashlib.sha256(payload).hexdigest()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def utc_today() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def invert_green(image: Image.Image) -> Image.Image:
    red, green, blue = image.convert("RGB").split()
    return Image.merge("RGB", (red, green.point(lambda value: 255 - value), blue))


def luminance(image: Image.Image) -> Image.Image:
    """8-bit Rec.709 luma over the sRGB-encoded values, equal R/G/B."""
    red, green, blue = image.convert("RGB").split()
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
        fail("empty luma histogram")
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
    return low_value, high_value


def normalize_luma(image: Image.Image, range_low: float, range_high: float) -> Image.Image:
    """Map the 5th-95th Rec.709 percentile interval to a grayscale range."""
    luma = luminance(image)
    low_value, high_value = percentile_bounds(luma.histogram(), 0.05, 0.95)
    low_byte = round(range_low * 255)
    high_byte = round(range_high * 255)
    if high_value <= low_value:
        # A flat source (for example the matte plaster basecolor) has no
        # percentile interval. Map its single value to the range midpoint so
        # the runtime tint stays authoritative instead of moving to the floor.
        midpoint = round((low_byte + high_byte) / 2)
        lookup = [midpoint] * 256
    else:
        span = high_value - low_value
        lookup = []
        for value in range(256):
            t = (value - low_value) / span
            t = min(1.0, max(0.0, t))
            lookup.append(round(low_byte + (high_byte - low_byte) * t))
    mapped = luma.point(lookup)
    return Image.merge("RGB", (mapped, mapped, mapped))


def to_grayscale(image: Image.Image) -> Image.Image:
    """Convert a roughness map to an 8-bit grayscale image deterministically."""
    if image.mode in ("I;16", "I;16B", "I;16L", "I"):
        # 16-bit grayscale source: scale the full range to 8 bits.
        return image.point(lambda value: value / 257).convert("L")
    if image.mode == "F":
        return image.point(lambda value: value * 255).convert("L")
    if image.mode == "L":
        return image
    return image.convert("L")


def resize(image: Image.Image, size: int) -> Image.Image:
    return image.resize((size, size), Image.LANCZOS)


def encode_webp(image: Image.Image, quality: int) -> bytes:
    payload = io.BytesIO()
    # Drop any carried EXIF/ICC/text metadata before encoding.
    image.info = {}
    image.save(payload, "WEBP", quality=quality, method=WEBP_METHOD)
    return payload.getvalue()


def decode_webp(payload: bytes, label: str) -> tuple[int, int, bool]:
    try:
        with Image.open(io.BytesIO(payload)) as image:
            width, height = image.size
            has_alpha = image.mode in ("RGBA", "LA") or (
                image.mode == "P" and "transparency" in image.info
            )
            image.load()
    except Exception as error:  # Pillow raises several unrelated error types
        fail(f"{label} does not decode as WebP: {error}")
    return width, height, has_alpha


def open_image_bytes(
    data: bytes,
    label: str,
    allowed_formats: Iterable[str],
    minimum_dimension: int,
) -> Image.Image:
    """Structural validation followed by a full decode of untrusted bytes."""
    if len(data) > MAX_IMAGE_BYTES:
        fail(f"{label} exceeds the 64 MiB compressed image limit")
    try:
        with Image.open(io.BytesIO(data)) as probe:
            image_format = probe.format
            if image_format not in set(allowed_formats):
                fail(f"{label} is {image_format!r}, expected one of {sorted(allowed_formats)}")
            if getattr(probe, "n_frames", 1) != 1:
                fail(f"{label} is an animated image")
            width, height = probe.size
            if width < minimum_dimension or height < minimum_dimension:
                fail(
                    f"{label} is {width}x{height}, expected at least "
                    f"{minimum_dimension}x{minimum_dimension}"
                )
            if width * height > MAX_IMAGE_PIXELS:
                fail(f"{label} is {width}x{height}, an implausible pixel count")
            probe.verify()
    except ConversionError:
        raise
    except Exception as error:
        fail(f"{label} failed structural validation: {error}")

    if image_format in ("JPEG", "MPO"):
        if not data.endswith(b"\xff\xd9"):
            fail(f"{label} is a truncated JPEG (missing EOI marker)")
    if image_format == "PNG":
        if not data.startswith(b"\x89PNG\r\n\x1a\n"):
            fail(f"{label} has an invalid PNG signature")

    try:
        image = Image.open(io.BytesIO(data))
        image.load()
    except Exception as error:
        fail(f"{label} failed full decode: {error}")
    if image.mode in ("CMYK", "YCbCr", "LAB", "HSV"):
        fail(f"{label} uses unsupported color mode {image.mode}")
    return image


def pixel_data(image: Image.Image) -> list:
    """Pillow 12 deprecates getdata() in favour of get_flattened_data()."""
    getter = getattr(image, "get_flattened_data", None)
    return list(getter()) if getter is not None else list(image.getdata())


def _edt_1d(cost: list[float]) -> list[int]:
    """Squared Euclidean distance transform of one line (Felzenszwalb).

    Returns the index of the source sample for each output position.
    """
    length = len(cost)
    infinity = 1e20
    result = [0] * length
    v = [0] * length
    z = [0.0] * (length + 1)
    k = 0
    v[0] = 0
    z[0] = -infinity
    z[1] = infinity
    for q in range(1, length):
        s = ((cost[q] + q * q) - (cost[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k])
        while s <= z[k]:
            k -= 1
            s = ((cost[q] + q * q) - (cost[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k])
        k += 1
        v[k] = q
        z[k] = s
        z[k + 1] = infinity
    k = 0
    for q in range(length):
        while z[k + 1] < q:
            k += 1
        result[q] = v[k]
    return result


def opaque_from_alpha(image: Image.Image, label: str) -> Image.Image:
    """Fill transparent/semitransparent pixels from the nearest opaque colour.

    The shipped foliage albedo already carries normalized luma in its RGB
    channels, so this preserves those values and only removes alpha. The fill
    uses an exact squared-Euclidean distance transform seeded by every fully
    opaque pixel, which is deterministic and yields the nearest original
    colour without blending or inventing detail.
    """
    rgba = image.convert("RGBA")
    width, height = rgba.size
    source = pixel_data(rgba)
    has_opaque = any(pixel[3] == 255 for pixel in source)
    if not has_opaque:
        fail(f"{label} has no fully opaque pixel to seed the garden fill")

    transparent = [pixel[3] != 255 for pixel in source]
    if not any(transparent):
        return rgba.convert("RGB")

    infinity = 1e12
    row_index = [[0] * width for _ in range(height)]
    row_cost = [[infinity] * width for _ in range(height)]
    for y in range(height):
        base = y * width
        row_has_source = any(not transparent[base + x] for x in range(width))
        if not row_has_source:
            continue
        cost = [0.0 if not transparent[base + x] else infinity for x in range(width)]
        nearest = _edt_1d(cost)
        for x in range(width):
            index = nearest[x]
            dx = x - index
            row_index[y][x] = index
            row_cost[y][x] = float(dx * dx)

    column_index = [[0] * width for _ in range(height)]
    for x in range(width):
        cost = [row_cost[y][x] for y in range(height)]
        nearest = _edt_1d(cost)
        for y in range(height):
            column_index[y][x] = nearest[y]

    filled = Image.new("RGB", (width, height))
    output = []
    for y in range(height):
        for x in range(width):
            sy = column_index[y][x]
            sx = row_index[sy][x]
            pixel = source[sy * width + sx]
            output.append((pixel[0], pixel[1], pixel[2]))
    filled.putdata(output)
    return filled


# ---------------------------------------------------------------------------
# Source selection and archive validation
# ---------------------------------------------------------------------------


def resolve_inside(path: Path, root: Path, label: str) -> Path:
    if path.is_symlink():
        fail(f"{label} is a symlink")
    try:
        resolved = path.resolve(strict=True)
    except FileNotFoundError:
        fail(f"{label} does not exist: {path}")
    try:
        resolved.relative_to(root)
    except ValueError:
        fail(f"{label} resolves outside the declared source directory")
    if not resolved.is_file():
        fail(f"{label} is not an ordinary file")
    return resolved


def load_selection(path: Path) -> dict:
    if not path.exists():
        fail(f"source selection record not found: {path}")
    try:
        record = json.loads(path.read_text("utf-8"))
    except json.JSONDecodeError as error:
        fail(f"source selection record is not valid JSON: {error}")
    groups = record.get("groups")
    if not isinstance(groups, list) or not groups:
        fail("source selection record has no groups")
    return record


def check_no_direct_urls(payload, label: str) -> None:
    """Reject any ShareTextures direct asset-file URL in a record."""
    if isinstance(payload, dict):
        for key, value in payload.items():
            if key.lower() == "downloadurls" and isinstance(value, list):
                for url in value:
                    if "sharetextures.com" in str(url).lower():
                        fail(f"{label} contains a ShareTextures downloadUrls entry")
            check_no_direct_urls(value, label)
    elif isinstance(payload, list):
        for value in payload:
            check_no_direct_urls(value, label)
    elif isinstance(payload, str):
        if SENSITIVE_DIRECT_URL.search(payload):
            fail(f"{label} contains a ShareTextures direct asset-file URL")


def group_entry(record: dict, group: str) -> dict:
    entry = next((item for item in record["groups"] if item.get("group") == group), None)
    if entry is None:
        fail(f"source selection record has no entry for group {group!r}")
    return entry


def require_date(entry: dict, field: str, group: str) -> str:
    value = entry.get(field)
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        fail(f"group {group!r} is missing a YYYY-MM-DD {field}")
    return value


def validate_zip_names(archive: zipfile.ZipFile, label: str) -> list[zipfile.ZipInfo]:
    infos = archive.infolist()
    if len(infos) > MAX_ARCHIVE_MEMBERS:
        fail(f"{label} has {len(infos)} members, over the {MAX_ARCHIVE_MEMBERS} cap")
    seen: set[str] = set()
    for info in infos:
        name = info.filename
        if not name or "\x00" in name:
            fail(f"{label} contains an invalid member name")
        if name.startswith("/"):
            fail(f"{label} contains an absolute member path: {name}")
        if DRIVE_LETTER.match(name):
            fail(f"{label} contains a drive-letter member path: {name}")
        if ".." in name.replace("\\", "/").split("/"):
            fail(f"{label} contains path traversal: {name}")
        if "\\" in name:
            fail(f"{label} contains a backslash member path: {name}")
        lowered = name.lower()
        if lowered in seen:
            fail(f"{label} contains duplicate case-insensitive member {name!r}")
        seen.add(lowered)
        if info.flag_bits & 0x1:
            fail(f"{label} is an encrypted archive")
        unix_mode = info.external_attr >> 16
        if unix_mode & 0xF000 == 0xA000:
            fail(f"{label} contains a symlink member {name!r}")
        suffix = Path(name).suffix.lower()
        if info.is_dir():
            # Directory entries are archive layout, not content; they are never
            # read or extracted and still count toward the member cap.
            continue
        if suffix in (".zip", ".7z", ".rar", ".tar", ".gz", ".bz2", ".xz"):
            fail(f"{label} contains a nested archive {name!r}")
        if suffix not in ALLOWED_IMAGE_SUFFIXES:
            fail(f"{label} contains an unexpected member {name!r}")
        if info.file_size > MAX_IMAGE_BYTES:
            fail(f"{label} member {name!r} exceeds the 64 MiB uncompressed limit")
        if info.compress_size > 0 and info.file_size > 10 * 1024 * 1024:
            if info.file_size / info.compress_size > 1000:
                fail(f"{label} member {name!r} has an implausible expansion ratio")
    total_uncompressed = sum(info.file_size for info in infos)
    if total_uncompressed > MAX_ARCHIVE_UNCOMPRESSED:
        fail(f"{label} expands beyond the 256 MiB archive limit")
    return infos


def member_role(name: str) -> str | None:
    stem = Path(name).stem
    match = FILE_ROLE_PATTERN.search(stem)
    if not match:
        return None
    role = match.group(1).lower()
    return "basecolor" if role == "diffuse" else role


def read_zip_maps(path: Path, label: str) -> tuple[dict[str, bytes], list[str]]:
    if not zipfile.is_zipfile(path):
        fail(f"{label} is not a ZIP archive")
    with zipfile.ZipFile(path) as archive:
        infos = validate_zip_names(archive, label)
        roles: dict[str, zipfile.ZipInfo] = {}
        for info in infos:
            if info.is_dir():
                continue
            role = member_role(info.filename)
            if role is None:
                fail(f"{label} member {info.filename!r} has no recognized PBR role")
            if role in roles:
                fail(f"{label} has more than one {role} member")
            roles[role] = info
        for role in REQUIRED_ROLES:
            if role not in roles:
                fail(f"{label} is missing its {role} map")
        contents: dict[str, bytes] = {}
        for role in READ_ROLES:
            info = roles[role]
            if info.file_size > MAX_IMAGE_BYTES:
                fail(f"{label} {role} exceeds the 64 MiB member limit")
            contents[role] = archive.read(info)
        return contents, [
            info.filename for info in infos if not info.is_dir()
        ]


def load_manual_group(
    entry: dict, group: str, source_dir: Path
) -> tuple[dict[str, Image.Image], dict[str, dict], dict]:
    """Validate one manual ShareTextures group and return its maps."""
    observed_provider = entry.get("selectedProvider")
    if observed_provider != "sharetextures":
        fail(f"group {group!r} does not record a ShareTextures selection")
    if entry.get("status") not in ("selected",):
        fail(f"group {group!r} is not frozen as selected")
    if entry.get("assetPage") != SHARETEXTURES_PAGES[group]:
        fail(f"group {group!r} does not name the exact allowlisted asset page")
    require_date(entry, "retrievedAt", group)
    require_date(entry, "cc0ReviewedAt", group)
    require_date(entry, "termsReviewedAt", group)
    note = entry.get("downloaderNote")
    if not isinstance(note, str) or len(note.strip()) < 20:
        fail(f"group {group!r} is missing a sanitized downloader note")
    received = entry.get("receivedFiles")
    if not isinstance(received, list) or not received:
        fail(f"group {group!r} has no received-file evidence")

    group_dir = source_dir / "sharetextures" / group
    if not group_dir.is_dir() or group_dir.is_symlink():
        fail(f"group {group!r} has no ordinary manual-intake directory")
    maps: dict[str, Image.Image] = {}
    file_records: dict[str, dict] = {}
    zip_members: list[str] = []

    for record in received:
        basename = record.get("basename")
        if not isinstance(basename, str) or not basename or Path(basename).name != basename:
            fail(f"group {group!r} has an invalid received basename")
        path = resolve_inside(group_dir / basename, source_dir, f"{group} source")
        if path.stat().st_size != record.get("bytes"):
            fail(f"group {group!r} received byte count does not match the record")
        if sha256_file(path) != record.get("sha256"):
            fail(f"group {group!r} received SHA-256 does not match the record")
        if zipfile.is_zipfile(path):
            contents, members = read_zip_maps(path, f"{group} archive {basename}")
            for role, payload in contents.items():
                maps[role] = open_image_bytes(
                    payload,
                    f"{group} {role}",
                    allowed_formats=("PNG", "JPEG"),
                    minimum_dimension=MIN_SOURCE_DIMENSION,
                )
                file_records[role] = {
                    "zipMember": next(
                        member for member in members if member_role(member) == role
                    ),
                    "bytes": len(payload),
                    "sha256": sha256_bytes(payload),
                }
            zip_members = members
        else:
            suffix = path.suffix.lower()
            if suffix not in ALLOWED_IMAGE_SUFFIXES:
                fail(f"group {group!r} received an unsupported file type {suffix!r}")
            payload = path.read_bytes()
            role = member_role(path.stem)
            if role not in REQUIRED_ROLES:
                fail(f"group {group!r} received a file with no PBR role: {basename}")
            maps[role] = open_image_bytes(
                payload,
                f"{group} {role}",
                allowed_formats=("PNG", "JPEG"),
                minimum_dimension=MIN_SOURCE_DIMENSION,
            )
            file_records[role] = {
                "bytes": len(payload),
                "sha256": sha256_bytes(payload),
            }

    for role in REQUIRED_ROLES:
        if role not in maps:
            fail(f"group {group!r} did not provide a decoded {role} map")
    return maps, file_records, {"zipMembers": zip_members}


def load_scripted_group(
    entry: dict, group: str, source_dir: Path
) -> tuple[dict[str, Image.Image], dict[str, dict], dict]:
    if entry.get("selectedProvider") != "polyhaven-scripted":
        fail(f"group {group!r} does not record a scripted Poly Haven selection")
    if entry.get("status") != "selected":
        fail(f"group {group!r} is not frozen as selected")
    if entry.get("assetPage") != POLYHAVEN_PAGES[group]:
        fail(f"group {group!r} does not name its approved Poly Haven page")
    require_date(entry, "retrievedAt", group)
    require_date(entry, "cc0ReviewedAt", group)
    require_date(entry, "termsReviewedAt", group)
    received = entry.get("receivedFiles")
    if not isinstance(received, list) or len(received) < 3:
        fail(f"group {group!r} has incomplete scripted-file evidence")
    if group != "sand" and not entry.get("fallbackReason"):
        fail(f"fallback group {group!r} is missing its fallback reason")

    group_dir = source_dir / "scripted" / group
    maps: dict[str, Image.Image] = {}
    file_records: dict[str, dict] = {}
    urls: set[str] = set()
    for record in received:
        basename = record.get("basename")
        source_url = record.get("sourceUrl")
        if not isinstance(basename, str) or Path(basename).name != basename:
            fail(f"group {group!r} has an invalid scripted basename")
        if not isinstance(source_url, str) or not source_url.startswith(
            "https://dl.polyhaven.org/"
        ):
            fail(f"group {group!r} records a non-Poly-Haven scripted URL")
        urls.add(source_url)
        path = resolve_inside(group_dir / basename, source_dir, f"{group} scripted source")
        payload = path.read_bytes()
        if len(payload) != record.get("bytes"):
            fail(f"group {group!r} scripted byte count does not match the record")
        if sha256_bytes(payload) != record.get("sha256"):
            fail(f"group {group!r} scripted SHA-256 does not match the record")
        role = record.get("role")
        if role not in REQUIRED_ROLES:
            fail(f"group {group!r} scripted file has no PBR role")
        maps[role] = open_image_bytes(
            payload,
            f"{group} scripted {role}",
            allowed_formats=("JPEG",),
            minimum_dimension=MIN_SOURCE_DIMENSION,
        )
        file_records[role] = {"bytes": len(payload), "sha256": sha256_bytes(payload)}

    for role in REQUIRED_ROLES:
        if role not in maps:
            fail(f"group {group!r} is missing its scripted {role} map")
    return maps, file_records, {"downloadUrls": sorted(urls)}


# ---------------------------------------------------------------------------
# Conversion plan
# ---------------------------------------------------------------------------


def build_variant_bytes(
    group: str,
    maps: dict[str, Image.Image],
    convention: str,
    fallback: bool,
) -> list[tuple[str, str, int, bytes, bool]]:
    """Return (output path, role, dimension, encoded bytes, opaque)."""
    spec = GROUP_SPECS[group]
    albedo_source = maps["basecolor"]
    normal_source = maps["normal"]
    roughness_source = maps["roughness"]

    if fallback and group == "metal":
        # TASK-016's clean car-paint region; applies to a fallback only.
        albedo_source = albedo_source.crop(METAL_FALLBACK_CROP)
        normal_source = normal_source.crop(METAL_FALLBACK_CROP)
        roughness_source = roughness_source.crop(METAL_FALLBACK_CROP)

    if convention == "directx":
        normal_source = invert_green(normal_source)
    elif convention != "opengl":
        fail(f"group {group!r} has an unknown normal convention")

    gray_low, gray_high = spec["gray"]
    normalized_albedo = normalize_luma(albedo_source.convert("RGB"), gray_low, gray_high)
    normal_rgb = normal_source.convert("RGB")
    roughness_gray = to_grayscale(roughness_source)

    encoded: list[tuple[str, str, int, bytes, bool]] = []
    for role, dimension, relative in spec["outputs"]:
        if role == "albedo":
            image = resize(normalized_albedo, dimension)
            quality = WEBP_QUALITY_ALBEDO
        elif role == "normal":
            image = resize(normal_rgb, dimension)
            quality = WEBP_QUALITY_NORMAL
        elif role == "roughness":
            image = resize(roughness_gray, dimension)
            quality = WEBP_QUALITY_ROUGHNESS
        else:  # pragma: no cover - static table guard
            fail(f"group {group!r} has an unknown output role {role!r}")
        payload = encode_webp(image, quality)
        encoded.append((relative, role, dimension, payload, False))
    return encoded


def garden_output() -> tuple[list[tuple[str, str, int, bytes, bool]], dict]:
    if not GARDEN_INPUT.exists():
        fail(f"garden input is missing: {GARDEN_INPUT}")
    payload = GARDEN_INPUT.read_bytes()
    with Image.open(io.BytesIO(payload)) as probe:
        if probe.format != "WEBP":
            fail("garden input is not a WebP file")
        if probe.size != (512, 512):
            fail(f"garden input is {probe.size}, expected 512x512")
        probe.load()
        image = probe.copy()
    opaque = opaque_from_alpha(image, "garden foliage albedo")
    encoded = encode_webp(opaque, WEBP_QUALITY_ALBEDO)
    inputs = {
        "inputPath": str(GARDEN_INPUT.relative_to(REPO_ROOT)).replace("\\", "/"),
        "inputBytes": len(payload),
        "inputSha256": sha256_bytes(payload),
        "normal": GARDEN_NORMAL,
        "roughness": GARDEN_ROUGHNESS,
    }
    return [(GROUP_SPECS["garden"]["outputs"][0][2], "albedo", 512, encoded, True)], inputs


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------


def convert(
    source_dir: Path,
    output: Path,
    provenance_path: Path,
    review_date: str,
) -> dict:
    selection_path = source_dir / "source-selection.json"
    record = load_selection(selection_path)
    check_no_direct_urls(record, "source selection record")

    pending_outputs: list[tuple[str, str, int, bytes, bool, str]] = []
    groups: dict[str, list[dict]] = {group: [] for group in GROUP_SPECS}
    sources: list[dict] = []
    total_bytes = 0

    for group in GROUP_SPECS:
        entry = group_entry(record, group)
        if entry.get("status") not in ("selected",):
            fail(f"group {group!r} is not frozen before conversion")

        if group == "garden":
            if entry.get("selectedProvider") != "local-derived":
                fail("garden must use the repository-derived selection")
            encoded, inputs = garden_output()
            sources.append(
                {
                    "group": group,
                    "selectedProvider": "ambientcg",
                    "intakeMethod": "repository-derived",
                    "title": "Leaf Surface 512",
                    "author": "ambientCG",
                    "assetPage": "https://ambientcg.com/a/LeafSet001",
                    "license": CC0_LICENSE,
                    "licenseUrl": CC0_DEED,
                    "licensePageReviewed": AMBIENTCG_LICENSE_PAGE,
                    "retrievedAt": "2026-12-08",
                    "reviewedAt": review_date,
                    "normalConvention": "opengl",
                    "inputs": inputs,
                    "receivedFiles": [],
                }
            )
        else:
            provider = entry.get("selectedProvider")
            if provider == "sharetextures":
                convention = entry.get("normalConvention")
                if convention not in ("opengl", "directx"):
                    fail(f"group {group!r} has no recorded normal convention")
                evidence = entry.get("normalConventionEvidence")
                if not isinstance(evidence, str) or len(evidence.strip()) < 20:
                    fail(f"group {group!r} has no normal-convention evidence")
                maps, file_records, archive = load_manual_group(entry, group, source_dir)
                encoded = build_variant_bytes(group, maps, convention, fallback=False)
                sources.append(
                    {
                        "group": group,
                        "selectedProvider": "sharetextures",
                        "intakeMethod": "manual-browser",
                        "title": MANUAL_CREDITS[group][0],
                        "author": MANUAL_CREDITS[group][1],
                        "assetPage": entry.get("assetPage"),
                        "license": CC0_LICENSE,
                        "licenseUrl": CC0_DEED,
                        "termsPage": "https://www.sharetextures.com/p/terms",
                        "licensePage": "https://www.sharetextures.com/p/license",
                        "retrievedAt": entry.get("retrievedAt"),
                        "cc0ReviewedAt": entry.get("cc0ReviewedAt"),
                        "termsReviewedAt": entry.get("termsReviewedAt"),
                        "downloaderNote": entry.get("downloaderNote"),
                        "normalConvention": convention,
                        "normalConventionEvidence": evidence,
                        "zipMembers": archive["zipMembers"],
                        "receivedFiles": entry.get("receivedFiles", []),
                        "sourceFiles": file_records,
                    }
                )
            elif provider == "polyhaven-scripted":
                fallback = group in SHARETEXTURES_GROUPS
                maps, file_records, scripted = load_scripted_group(entry, group, source_dir)
                encoded = build_variant_bytes(group, maps, "opengl", fallback=fallback)
                sources.append(
                    {
                        "group": group,
                        "selectedProvider": "polyhaven-scripted",
                        "intakeMethod": "scripted-download",
                        "title": entry.get("title") or group,
                        "author": entry.get("author") or "",
                        "assetPage": entry.get("assetPage"),
                        "license": CC0_LICENSE,
                        "licenseUrl": CC0_DEED,
                        "licensePageReviewed": POLYHAVEN_LICENSE_PAGE,
                        "retrievedAt": entry.get("retrievedAt"),
                        "cc0ReviewedAt": entry.get("cc0ReviewedAt"),
                        "termsReviewedAt": entry.get("termsReviewedAt"),
                        "downloaderNote": entry.get("downloaderNote"),
                        "normalConvention": "opengl",
                        "fallbackFrom": entry.get("fallbackFrom"),
                        "fallbackReason": entry.get("fallbackReason"),
                        "downloadUrls": scripted["downloadUrls"],
                        "receivedFiles": entry.get("receivedFiles", []),
                        "sourceFiles": file_records,
                    }
                )
            else:
                fail(f"group {group!r} has an unsupported provider {provider!r}")

        for relative, role, dimension, payload, opaque in encoded:
            width, height, has_alpha = decode_webp(payload, relative)
            if (width, height) != (dimension, dimension):
                fail(f"{relative} is {width}x{height}, expected {dimension}x{dimension}")
            if opaque and has_alpha:
                fail(f"{relative} must be opaque RGB")
            pending_outputs.append((relative, role, dimension, payload, opaque, group))

    # Byte caps are checked before any output is written.
    for relative, role, dimension, payload, opaque, group in pending_outputs:
        size = len(payload)
        groups[group].append(
            {
                "path": f"/assets/textures/{relative}",
                "role": role,
                "width": dimension,
                "height": dimension,
                "bytes": size,
                "sha256": sha256_bytes(payload),
                "opaque": opaque,
            }
        )
        total_bytes += size

    over = False
    for group, spec in GROUP_SPECS.items():
        size = sum(item["bytes"] for item in groups[group])
        if size > spec["cap"]:
            print(
                f"error: group {group} is {size} bytes, cap is {spec['cap']}",
                file=sys.stderr,
            )
            over = True
        if len(groups[group]) != len(spec["outputs"]):
            print(
                f"error: group {group} has {len(groups[group])} files, "
                f"expected {len(spec['outputs'])}",
                file=sys.stderr,
            )
            over = True
    if total_bytes > GROUP_CAP_SUM:
        print(
            f"error: total {total_bytes} exceeds {GROUP_CAP_SUM} bytes",
            file=sys.stderr,
        )
        over = True
    if over:
        fail("committed byte caps are exceeded; no substitution is authorized")

    # Write exactly the §4.6 paths, then re-decode each written file.
    written: list[str] = []
    for relative, role, dimension, payload, opaque, group in pending_outputs:
        destination = output / relative
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_bytes(payload)
        width, height, has_alpha = decode_webp(destination.read_bytes(), str(destination))
        if (width, height) != (dimension, dimension):
            fail(f"{destination} did not round-trip at {dimension}x{dimension}")
        if opaque and has_alpha:
            fail(f"{destination} must be opaque RGB")
        try:
            display = str(destination.relative_to(REPO_ROOT)).replace("\\", "/")
        except ValueError:
            display = str(destination)
        written.append(display)

    payload = {
        "task": "TASK-017",
        "spec": "docs/specs/TASK-017-prop-fidelity.md",
        "generatedAtUtc": utc_today(),
        "confirmedCc0Review": review_date,
        "conversion": {
            "library": f"Pillow {PIL.__version__}",
            "resampling": "Lanczos",
            "albedoQuality": WEBP_QUALITY_ALBEDO,
            "normalQuality": WEBP_QUALITY_NORMAL,
            "roughnessQuality": WEBP_QUALITY_ROUGHNESS,
            "method": WEBP_METHOD,
            "luma": (
                "Rec.709 coefficients over the sRGB-encoded values; the 5th-95th "
                "percentile interval is linearly mapped and clamped to the group "
                "range; equal R/G/B output"
            ),
            "flatSourceRule": "a zero-width percentile interval maps to the range midpoint",
            "normalHandling": (
                "Recorded source convention; DirectX sources invert the green "
                "channel once so every shipped normal is OpenGL +Y; data maps stay linear"
            ),
            "metalFallbackCrop": list(METAL_FALLBACK_CROP),
            "gardenAlpha": (
                "every transparent/semitransparent pixel filled by deterministic "
                "nearest originally opaque RGB; alpha removed; existing normalized "
                "luma preserved"
            ),
            "metadata": "EXIF/ICC/text stripped before encoding",
        },
        "sources": sources,
        "groups": groups,
        "caps": {
            "groups": {group: spec["cap"] for group, spec in GROUP_SPECS.items()},
            "groupSum": GROUP_CAP_SUM,
        },
        "fileCount": len(pending_outputs),
        "totalNewBytes": total_bytes,
        "written": written,
    }

    for group, spec in GROUP_SPECS.items():
        size = sum(item["bytes"] for item in groups[group])
        print(
            f"{group:<9} {len(groups[group])} files {size:>9} B / cap {spec['cap']:>9} B"
        )
    print(f"{'total':<9} {len(pending_outputs)} files {total_bytes:>9} B / cap {GROUP_CAP_SUM:>9} B")

    provenance_path.parent.mkdir(parents=True, exist_ok=True)
    provenance_path.write_text(json.dumps(payload, indent=2) + "\n", "utf-8")
    print(f"\nWrote {len(pending_outputs)} WebP files to {output}")
    print(f"Wrote provenance report to {provenance_path}")
    return payload


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--provenance", required=True, type=Path)
    parser.add_argument("--confirm-cc0-review", required=True, metavar="YYYY-MM-DD")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(sys.argv[1:] if argv is None else argv)
    review_date = args.confirm_cc0_review
    try:
        datetime.strptime(review_date, "%Y-%m-%d")
    except ValueError:
        fail("--confirm-cc0-review must be a YYYY-MM-DD date")
    if review_date != utc_today():
        fail(
            "the confirmed CC0 review date must be the actual UTC date of this run "
            f"({utc_today()}); do not backdate or pre-date a review"
        )

    source_dir = args.source_dir.resolve()
    output = args.output.resolve()
    provenance_path = args.provenance.resolve()
    if not source_dir.is_dir():
        fail(f"source directory does not exist: {source_dir}")
    convert(source_dir, output, provenance_path, review_date)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
