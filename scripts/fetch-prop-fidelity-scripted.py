#!/usr/bin/env python3
"""Scripted intake for the TASK-017 Poly Haven sand and fallback sources.

This utility is an opt-in host tool. It is never imported by the application,
the build, the container, or the quality gate. It downloads only the literal
Poly Haven URLs listed in `docs/specs/TASK-017-prop-fidelity.md` section 4.4
into a caller-selected source directory, verifies HTTPS/host/content length,
and records the actual retrieval date and SHA-256 in the source decision record.

Hard rules:

- It never contacts ShareTextures. The host allowlist contains only
  `dl.polyhaven.org` (and `ambientcg.com` for the optional Leaf Set 001
  regeneration, which TASK-017 does not perform).
- It refuses non-HTTPS URLs, unlisted hosts, and redirects to another host.
- It refuses files over 64 MiB and writes atomically inside the source dir.
- It never converts assets and never touches `apps/web/public`.

Usage (from the repository root, after reviewing the Poly Haven license page):

    python3 scripts/fetch-prop-fidelity-scripted.py \\
      --source-dir /tmp/opencode/task017-assets \\
      --selection /tmp/opencode/task017-assets/source-selection.json \\
      --groups sand \\
      --review-date 2026-12-08
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

USER_AGENT = "the-simsis-asset-intake/1.0 (one-off TASK-017 scripted intake)"
MAX_FILE_BYTES = 64 * 1024 * 1024
POLYHAVEN_BASE = "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k"
AMBIENTCG_ZIP = "https://ambientcg.com/get?file=LeafSet001_1K-JPG.zip"

# The closed scripted-source table from spec section 4.4. `sand` is a primary
# source; the other rows are fallbacks for the named ShareTextures group.
SCRIPTED_SOURCES: dict[str, dict] = {
    "sand": {
        "page": "https://polyhaven.com/a/playground_sand",
        "author": "eye-candy.xyz",
        "title": "Playground Sand",
        "files": {
            "basecolor": f"{POLYHAVEN_BASE}/playground_sand/playground_sand_diff_1k.jpg",
            "normal": f"{POLYHAVEN_BASE}/playground_sand/playground_sand_nor_gl_1k.jpg",
            "roughness": f"{POLYHAVEN_BASE}/playground_sand/playground_sand_rough_1k.jpg",
        },
        "note": (
            "Scripted download of the exact spec section 4.4 URLs; no "
            "ShareTextures, account, API, or third-party mirror."
        ),
    },
    "roof": {
        "page": "https://polyhaven.com/a/roof_tiles",
        "author": "Stephan Seeliger",
        "title": "Roof Tiles",
        "files": {
            "basecolor": f"{POLYHAVEN_BASE}/roof_tiles/roof_tiles_diff_1k.jpg",
            "normal": f"{POLYHAVEN_BASE}/roof_tiles/roof_tiles_nor_gl_1k.jpg",
            "roughness": f"{POLYHAVEN_BASE}/roof_tiles/roof_tiles_rough_1k.jpg",
        },
        "note": "Scripted fallback download of the exact spec section 4.4 URLs.",
    },
    "wood": {
        "page": "https://polyhaven.com/a/wooden_planks",
        "author": "Charlotte Baglioni (photography), Dario Barresi (processing)",
        "title": "Wooden Planks",
        "files": {
            "basecolor": f"{POLYHAVEN_BASE}/wooden_planks/wooden_planks_diff_1k.jpg",
            "normal": f"{POLYHAVEN_BASE}/wooden_planks/wooden_planks_nor_gl_1k.jpg",
            "roughness": f"{POLYHAVEN_BASE}/wooden_planks/wooden_planks_rough_1k.jpg",
        },
        "note": "Scripted fallback download of the exact spec section 4.4 URLs.",
    },
    "masonry": {
        "page": "https://polyhaven.com/a/stone_tile_wall",
        "author": "Charlotte Baglioni",
        "title": "Stone Tile Wall",
        "files": {
            "basecolor": f"{POLYHAVEN_BASE}/stone_tile_wall/stone_tile_wall_diff_1k.jpg",
            "normal": f"{POLYHAVEN_BASE}/stone_tile_wall/stone_tile_wall_nor_gl_1k.jpg",
            "roughness": f"{POLYHAVEN_BASE}/stone_tile_wall/stone_tile_wall_rough_1k.jpg",
        },
        "note": "Scripted fallback download of the exact spec section 4.4 URLs.",
    },
    "metal": {
        "page": "https://polyhaven.com/a/blue_metal_plate",
        "author": "Rob Tuytel",
        "title": "Blue Metal Plate",
        "files": {
            "basecolor": f"{POLYHAVEN_BASE}/blue_metal_plate/blue_metal_plate_diff_1k.jpg",
            "normal": f"{POLYHAVEN_BASE}/blue_metal_plate/blue_metal_plate_nor_gl_1k.jpg",
            "roughness": f"{POLYHAVEN_BASE}/blue_metal_plate/blue_metal_plate_rough_1k.jpg",
        },
        "note": "Scripted fallback download of the exact spec section 4.4 URLs.",
    },
    "fabric": {
        "page": "https://polyhaven.com/a/rough_linen",
        "author": "Rico Cilliers (processing), colormass (photography)",
        "title": "Rough Linen",
        "files": {
            "basecolor": f"{POLYHAVEN_BASE}/rough_linen/rough_linen_diff_1k.jpg",
            "normal": f"{POLYHAVEN_BASE}/rough_linen/rough_linen_nor_gl_1k.jpg",
            "roughness": f"{POLYHAVEN_BASE}/rough_linen/rough_linen_rough_1k.jpg",
        },
        "note": "Scripted fallback download of the exact spec section 4.4 URLs.",
    },
    "soil": {
        "page": "https://polyhaven.com/a/dirt",
        "author": "Charlotte Baglioni",
        "title": "Dirt",
        "files": {
            "basecolor": f"{POLYHAVEN_BASE}/dirt/dirt_diff_1k.jpg",
            "normal": f"{POLYHAVEN_BASE}/dirt/dirt_nor_gl_1k.jpg",
            "roughness": f"{POLYHAVEN_BASE}/dirt/dirt_rough_1k.jpg",
        },
        "note": "Scripted fallback download of the exact spec section 4.4 URLs.",
    },
}

ALLOWED_HOSTS = {"dl.polyhaven.org"}
AMBIENTCG_HOSTS = {"ambientcg.com"}


def utc_today() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


class RejectedRedirect(urllib.error.URLError):
    """Raised when a redirect leaves the approved host allowlist."""


class GuardedRedirectHandler(urllib.request.HTTPRedirectHandler):
    """Refuses any redirect whose target host is not an approved host."""

    def __init__(self, allowed_hosts: set[str]) -> None:
        super().__init__()
        self._allowed_hosts = allowed_hosts

    def redirect_request(self, req, fp, code, msg, headers, newurl):  # noqa: ANN001
        parsed = urllib.parse.urlsplit(newurl)
        if parsed.scheme != "https" or parsed.hostname not in self._allowed_hosts:
            raise RejectedRedirect(f"cross-host redirect refused: {newurl}")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def sha256_bytes(payload: bytes) -> str:
    return hashlib.sha256(payload).hexdigest()


def is_allowed_url(url: str) -> bool:
    """Only exact HTTPS Poly Haven URLs from the spec table are accepted."""
    parsed = urllib.parse.urlsplit(url)
    if parsed.scheme != "https" or parsed.hostname not in ALLOWED_HOSTS:
        return False
    known = {
        value
        for source in SCRIPTED_SOURCES.values()
        for value in source["files"].values()
    }
    return url in known


def download(url: str) -> tuple[bytes, str]:
    if not is_allowed_url(url):
        raise SystemExit(f"error: refusing non-allowlisted scripted URL: {url}")
    opener = urllib.request.build_opener(GuardedRedirectHandler(ALLOWED_HOSTS))
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with opener.open(request, timeout=120) as response:
            final = response.geturl()
            parsed = urllib.parse.urlsplit(final)
            if parsed.scheme != "https" or parsed.hostname not in ALLOWED_HOSTS:
                raise SystemExit(f"error: redirect left the allowlist: {final}")
            declared = response.headers.get("Content-Length")
            if declared is not None and int(declared) > MAX_FILE_BYTES:
                raise SystemExit(f"error: declared content length exceeds 64 MiB: {url}")
            payload = response.read(MAX_FILE_BYTES + 1)
    except RejectedRedirect as error:
        raise SystemExit(f"error: {error}")
    except (urllib.error.URLError, TimeoutError) as error:
        raise SystemExit(f"error: download failed for {url}: {error}")
    if len(payload) > MAX_FILE_BYTES:
        raise SystemExit(f"error: download exceeds 64 MiB: {url}")
    if not payload:
        raise SystemExit(f"error: empty download: {url}")
    return payload, final


def atomic_write(path: Path, payload: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    descriptor, temporary = tempfile.mkstemp(prefix=f".{path.name}.", dir=path.parent)
    try:
        with os.fdopen(descriptor, "wb") as handle:
            handle.write(payload)
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def write_json_atomic(path: Path, payload: dict) -> None:
    atomic_write(path, (json.dumps(payload, indent=2) + "\n").encode("utf-8"))


def load_selection(path: Path) -> dict:
    if not path.exists():
        raise SystemExit(f"error: source selection record not found: {path}")
    return json.loads(path.read_text("utf-8"))


def fetch_group(
    group: str,
    source_dir: Path,
    selection: dict,
    review_date: str,
) -> dict:
    source = SCRIPTED_SOURCES[group]
    target_dir = source_dir / "scripted" / group
    received: list[dict] = []
    for role, url in source["files"].items():
        payload, final_url = download(url)
        name = Path(urllib.parse.urlsplit(final_url).path).name
        atomic_write(target_dir / name, payload)
        received.append(
            {
                "role": role,
                "basename": name,
                "bytes": len(payload),
                "sha256": sha256_bytes(payload),
                "sourceUrl": url,
            }
        )
        print(f"  {name:<44} {len(payload):>9} B  sha256 {sha256_bytes(payload)}")

    entry = next((item for item in selection["groups"] if item.get("group") == group), None)
    if entry is None:
        raise SystemExit(f"error: group {group!r} is absent from the source selection record")

    entry.update(
        {
            "selectedProvider": "polyhaven-scripted",
            "assetPage": source["page"],
            "status": "selected",
            "fallbackReason": entry.get("fallbackReason"),
            "retrievedAt": review_date,
            "cc0ReviewedAt": review_date,
            "termsReviewedAt": review_date,
            "downloaderNote": source["note"],
            "receivedFiles": received,
        }
    )
    return entry


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", required=True, type=Path)
    parser.add_argument("--selection", required=True, type=Path)
    parser.add_argument(
        "--groups",
        nargs="+",
        default=["sand"],
        choices=sorted(SCRIPTED_SOURCES),
        help="Groups to fetch; default is the scripted-primary sand only.",
    )
    parser.add_argument(
        "--review-date",
        required=True,
        metavar="YYYY-MM-DD",
        help="Actual date the provider license and asset pages were reviewed.",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(sys.argv[1:] if argv is None else argv)
    try:
        datetime.strptime(args.review_date, "%Y-%m-%d")
    except ValueError:
        raise SystemExit("error: --review-date must be a YYYY-MM-DD date")
    if args.review_date != utc_today():
        raise SystemExit(
            "error: --review-date must be the actual UTC date of this run "
            f"({utc_today()}); do not backdate or pre-date a review"
        )

    source_dir = args.source_dir.resolve()
    selection_path = args.selection.resolve()
    source_dir.mkdir(parents=True, exist_ok=True)
    selection = load_selection(selection_path)

    for group in args.groups:
        print(f"{group}:")
        fetch_group(group, source_dir, selection, args.review_date)

    write_json_atomic(selection_path, selection)
    print(f"\nUpdated source selection record: {selection_path}")
    print("Scripted intake complete; no ShareTextures contact occurred.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
