#!/usr/bin/env python3
"""Standard-library unittest coverage for the TASK-017 intake utilities.

Run with:

    python3 scripts/test_prepare_prop_fidelity_assets.py

The tests build synthetic local fixtures only. They never contact
ShareTextures, Poly Haven, ambientCG, or any other host.
"""

from __future__ import annotations

import importlib.util
import io
import json
import shutil
import socket
import struct
import sys
import tempfile
import unittest
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from unittest import mock

from PIL import Image

SCRIPT_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPT_DIR.parent


def load_module(name: str, filename: str):
    spec = importlib.util.spec_from_file_location(name, SCRIPT_DIR / filename)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


converter = load_module("prop_fidelity_converter", "prepare-prop-fidelity-assets.py")
fetcher = load_module("prop_fidelity_fetcher", "fetch-prop-fidelity-scripted.py")

TODAY = datetime.now(timezone.utc).strftime("%Y-%m-%d")
MANUAL_GROUPS = ("roof", "wood", "masonry", "metal", "fabric", "soil")
PAGES = {
    "roof": "https://www.sharetextures.com/textures/roof/roof-10",
    "wood": "https://www.sharetextures.com/textures/wood/anigre-1",
    "masonry": "https://www.sharetextures.com/textures/plaster/plaster-51",
    "metal": "https://www.sharetextures.com/textures/metal/iron-1",
    "fabric": "https://www.sharetextures.com/textures/fabric/fabric-175",
    "soil": "https://www.sharetextures.com/textures/ground/ground-18",
}
NOTE = "Manual interactive browser download from the asset page; no login, Patreon, API, or direct-link redistribution."

_IMAGE_CACHE: dict[tuple[str, int, int], bytes] = {}


def make_image(mode: str, size: int = 1024, seed: int = 1) -> Image.Image:
    """A deterministic, compressible image with real variation."""
    image = Image.new(mode, (size, size))
    pixels = image.load()
    for y in range(size):
        for x in range(size):
            value = (
                120
                + int(30 * ((x / size) * 3.0 % 1.0))
                + int(25 * ((y / size) * 5.0 % 1.0))
                + ((x * 7 + y * 13 + seed) % 11)
            )
            value = max(0, min(255, value))
            if mode == "RGB":
                pixels[x, y] = (value, value, value)
            elif mode == "L":
                pixels[x, y] = value
            else:  # RGBA
                pixels[x, y] = (value, value, value, 255)
    return image


def png_bytes(mode: str = "RGB", size: int = 1024, seed: int = 1) -> bytes:
    key = ("png", mode, size, seed)
    if key not in _IMAGE_CACHE:
        buffer = io.BytesIO()
        make_image(mode, size, seed).save(buffer, "PNG")
        _IMAGE_CACHE[key] = buffer.getvalue()
    return _IMAGE_CACHE[key]


def jpeg_bytes(seed: int = 1) -> bytes:
    key = ("jpeg", "RGB", 1024, seed)
    if key not in _IMAGE_CACHE:
        buffer = io.BytesIO()
        make_image("RGB", 1024, seed).save(buffer, "JPEG", quality=82)
        _IMAGE_CACHE[key] = buffer.getvalue()
    return _IMAGE_CACHE[key]


def sha(data: bytes) -> str:
    import hashlib

    return hashlib.sha256(data).hexdigest()


def default_members(group: str, include_extra: dict[str, bytes] | None = None) -> dict[str, bytes]:
    members = {
        f"synthetic_{group}_basecolor-1K.png": png_bytes("RGB", seed=1),
        f"synthetic_{group}_normal-1K.png": png_bytes("RGB", seed=2),
        f"synthetic_{group}_roughness-1K.png": png_bytes("L", seed=3),
    }
    if include_extra:
        members.update(include_extra)
    return members


def build_group_zip(directory: Path, basename: str, members: dict[str, bytes]) -> bytes:
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / basename
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as archive:
        for name, payload in members.items():
            archive.writestr(name, payload)
    return path.read_bytes()


def replace_archive(
    root: Path,
    group: str,
    members: dict[str, bytes],
    basename: str | None = None,
    raw_bytes: bytes | None = None,
) -> None:
    name = basename or f"synthetic_{group}-1K.zip"
    directory = root / "sharetextures" / group
    if raw_bytes is None:
        payload = build_group_zip(directory, name, members)
    else:
        directory.mkdir(parents=True, exist_ok=True)
        path = directory / name
        path.write_bytes(raw_bytes)
        payload = raw_bytes
    selection_path = root / "source-selection.json"
    record = json.loads(selection_path.read_text("utf-8"))
    for entry in record["groups"]:
        if entry["group"] == group:
            entry["receivedFiles"] = [
                {"basename": name, "bytes": len(payload), "sha256": sha(payload)}
            ]
    selection_path.write_text(json.dumps(record, indent=2) + "\n", "utf-8")


def encrypted_zip(path: Path) -> bytes:
    """Create a ZIP and set the encryption flag in both headers."""
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr("synthetic_basecolor-1K.png", png_bytes())
    data = bytearray(path.read_bytes())
    for signature, flag_offset in ((b"PK\x03\x04", 6), (b"PK\x01\x02", 8)):
        start = 0
        while True:
            index = data.find(signature, start)
            if index < 0:
                break
            flags = struct.unpack_from("<H", data, index + flag_offset)[0]
            struct.pack_into("<H", data, index + flag_offset, flags | 0x1)
            start = index + 4
    path.write_bytes(bytes(data))
    return bytes(data)


def write_selection(root: Path, overrides: dict | None = None) -> Path:
    groups = []
    for group in MANUAL_GROUPS:
        zip_name = f"synthetic_{group}-1K.zip"
        payload = build_group_zip(
            root / "sharetextures" / group, zip_name, default_members(group)
        )
        groups.append(
            {
                "group": group,
                "selectedProvider": "sharetextures",
                "assetPage": PAGES[group],
                "status": "selected",
                "fallbackReason": None,
                "retrievedAt": TODAY,
                "cc0ReviewedAt": TODAY,
                "termsReviewedAt": TODAY,
                "downloaderNote": NOTE,
                "normalConvention": "directx",
                "normalConventionEvidence": (
                    "Synthetic fixture: G channel measured against a known height "
                    "gradient; exercise the one-time green inversion path."
                ),
                "receivedFiles": [
                    {
                        "basename": zip_name,
                        "bytes": len(payload),
                        "sha256": sha(payload),
                    }
                ],
            }
        )

    sand_received = []
    for role, seed in (("basecolor", 11), ("normal", 12), ("roughness", 13)):
        payload = jpeg_bytes(seed)
        name = f"playground_sand_{role}_1k.jpg"
        path = root / "scripted" / "sand" / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(payload)
        sand_received.append(
            {
                "role": role,
                "basename": name,
                "bytes": len(payload),
                "sha256": sha(payload),
                "sourceUrl": f"https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/playground_sand/{name}",
            }
        )
    groups.append(
        {
            "group": "sand",
            "selectedProvider": "polyhaven-scripted",
            "assetPage": "https://polyhaven.com/a/playground_sand",
            "status": "selected",
            "fallbackReason": None,
            "retrievedAt": TODAY,
            "cc0ReviewedAt": TODAY,
            "termsReviewedAt": TODAY,
            "downloaderNote": "Scripted download of the exact spec section 4.4 URLs.",
            "receivedFiles": sand_received,
        }
    )
    groups.append(
        {
            "group": "garden",
            "selectedProvider": "local-derived",
            "assetPage": None,
            "status": "selected",
            "fallbackReason": None,
            "retrievedAt": TODAY,
            "cc0ReviewedAt": TODAY,
            "termsReviewedAt": TODAY,
            "downloaderNote": "Derived from the shipped foliage albedo; no download.",
            "receivedFiles": [],
        }
    )
    record = {
        "task": "TASK-017",
        "schema": "source-selection/v1",
        "termsReviewedAt": TODAY,
        "groups": groups,
    }
    if overrides:
        for group in record["groups"]:
            if group["group"] in overrides:
                group.update(overrides[group["group"]])
    path = root / "source-selection.json"
    path.write_text(json.dumps(record, indent=2) + "\n", "utf-8")
    return path


class ConverterFixture(unittest.TestCase):
    def setUp(self) -> None:
        self.temp = Path(tempfile.mkdtemp(prefix="task017-test-"))
        self.source = self.temp / "source"
        self.output = self.temp / "out"
        self.provenance = self.temp / "provenance.json"
        write_selection(self.source)

    def tearDown(self) -> None:
        shutil.rmtree(self.temp, ignore_errors=True)

    def run_convert(self) -> dict:
        return converter.convert(self.source, self.output, self.provenance, TODAY)

    def test_valid_local_conversion_writes_24_files_with_sockets_disabled(self) -> None:
        def refuse(*_args, **_kwargs):
            raise AssertionError("the offline converter attempted a network socket")

        with mock.patch.object(socket, "socket", refuse):
            payload = self.run_convert()

        self.assertEqual(payload["fileCount"], 24)
        self.assertEqual(len(payload["written"]), 24)
        self.assertEqual(
            sum(item["bytes"] for group in payload["groups"].values() for item in group),
            payload["totalNewBytes"],
        )
        self.assertTrue(self.provenance.exists())
        stored = json.loads(self.provenance.read_text("utf-8"))
        self.assertEqual(stored["fileCount"], 24)
        self.assertEqual(len(stored["groups"]["roof"]), 4)
        self.assertEqual(stored["groups"]["garden"][0]["width"], 512)
        self.assertTrue(stored["groups"]["garden"][0]["opaque"])
        self.assertEqual(
            [source["normalConvention"] for source in stored["sources"]],
            ["directx"] * 6 + ["opengl", "opengl"],
        )

    def test_selection_pending_fails_closed(self) -> None:
        write_selection(self.source, {"roof": {"status": "pending"}})
        with self.assertRaises(SystemExit):
            self.run_convert()

    def test_missing_cc0_review_date_fails_closed(self) -> None:
        write_selection(self.source, {"wood": {"cc0ReviewedAt": None}})
        with self.assertRaises(SystemExit):
            self.run_convert()

    def test_missing_downloader_note_fails_closed(self) -> None:
        write_selection(self.source, {"masonry": {"downloaderNote": ""}})
        with self.assertRaises(SystemExit):
            self.run_convert()

    def test_missing_received_file_evidence_fails_closed(self) -> None:
        write_selection(self.source, {"metal": {"receivedFiles": []}})
        with self.assertRaises(SystemExit):
            self.run_convert()

    def test_direct_sharetextures_file_url_fails_closed(self) -> None:
        write_selection(
            self.source,
            {
                "fabric": {
                    "downloaderNote": (
                        "Manual download from "
                        "https://www.sharetextures.com/assets/fabric/linen.png"
                    )
                }
            },
        )
        with self.assertRaises(SystemExit):
            self.run_convert()

    def test_sharetextures_download_urls_field_fails_closed(self) -> None:
        write_selection(
            self.source,
            {
                "soil": {
                    "downloadUrls": ["https://images.sharetextures.com/a/soil.zip"],
                }
            },
        )
        with self.assertRaises(SystemExit):
            self.run_convert()

    def test_missing_required_map_fails_closed(self) -> None:
        write_selection(self.source)
        replace_archive(
            self.source,
            "roof",
            {
                "synthetic_roof_basecolor-1K.png": png_bytes("RGB", seed=1),
                "synthetic_roof_normal-1K.png": png_bytes("RGB", seed=2),
            },
        )
        with self.assertRaises(SystemExit):
            self.run_convert()

    def test_unexpected_archive_member_fails_closed(self) -> None:
        write_selection(self.source)
        replace_archive(
            self.source,
            "wood",
            default_members("wood", {"synthetic_wood_extra.blend": b"BLENDER-marker"}),
        )
        with self.assertRaises(SystemExit):
            self.run_convert()

    def test_path_traversal_fails_closed(self) -> None:
        write_selection(self.source)
        replace_archive(
            self.source,
            "masonry",
            {
                "../synthetic_masonry_basecolor-1K.png": png_bytes("RGB", seed=1),
                "synthetic_masonry_normal-1K.png": png_bytes("RGB", seed=2),
                "synthetic_masonry_roughness-1K.png": png_bytes("L", seed=3),
            },
        )
        with self.assertRaises(SystemExit):
            self.run_convert()

    def test_duplicate_case_insensitive_member_fails_closed(self) -> None:
        write_selection(self.source)
        replace_archive(
            self.source,
            "metal",
            {
                "synthetic_metal_basecolor-1K.png": png_bytes("RGB", seed=1),
                "SYNTHETIC_METAL_BASECOLOR-1K.png": png_bytes("RGB", seed=2),
                "synthetic_metal_normal-1K.png": png_bytes("RGB", seed=3),
                "synthetic_metal_roughness-1K.png": png_bytes("L", seed=4),
            },
        )
        with self.assertRaises(SystemExit):
            self.run_convert()

    def test_encrypted_archive_fails_closed(self) -> None:
        directory = self.source / "sharetextures" / "fabric"
        directory.mkdir(parents=True, exist_ok=True)
        path = directory / "synthetic_fabric-1K.zip"
        payload = encrypted_zip(path)
        replace_archive(
            self.source,
            "fabric",
            {},
            basename="synthetic_fabric-1K.zip",
            raw_bytes=payload,
        )
        with self.assertRaises(SystemExit):
            self.run_convert()

    def test_symlink_member_fails_closed(self) -> None:
        directory = self.source / "sharetextures" / "soil"
        directory.mkdir(parents=True, exist_ok=True)
        path = directory / "synthetic_soil-1K.zip"
        with zipfile.ZipFile(path, "w") as archive:
            for name, payload in (
                ("synthetic_soil_basecolor-1K.png", png_bytes("RGB", seed=1)),
                ("synthetic_soil_roughness-1K.png", png_bytes("L", seed=3)),
            ):
                archive.writestr(name, payload)
            info = zipfile.ZipInfo("synthetic_soil_normal-1K.png")
            info.create_system = 3
            info.external_attr = 0o120777 << 16
            archive.writestr(info, b"target.png")
        payload = path.read_bytes()
        replace_archive(
            self.source,
            "soil",
            {},
            basename="synthetic_soil-1K.zip",
            raw_bytes=payload,
        )
        with self.assertRaises(SystemExit):
            self.run_convert()

    def test_truncated_jpeg_fails_closed(self) -> None:
        payload = jpeg_bytes(30)
        truncated = payload[:-2]
        with self.assertRaises(SystemExit):
            converter.open_image_bytes(
                truncated, "fixture", allowed_formats=("JPEG",), minimum_dimension=1024
            )

    def test_truncated_webp_output_is_rejected(self) -> None:
        payload = converter.encode_webp(make_image("RGB", 512, seed=4), 88)
        with self.assertRaises(SystemExit):
            converter.decode_webp(payload[:60], "fixture")

    def test_group_cap_failure_is_fail_closed(self) -> None:
        with mock.patch.dict(converter.GROUP_SPECS["roof"], {"cap": 1}):
            with self.assertRaises(SystemExit):
                self.run_convert()
        self.assertFalse(self.output.exists() and any(self.output.rglob("*.webp")))

    def test_source_symlink_is_rejected(self) -> None:
        real = self.temp / "outside.zip"
        real.write_bytes(b"not a zip")
        link = self.source / "sharetextures" / "roof" / "linked.zip"
        if link.exists() or link.is_symlink():
            link.unlink()
        link.symlink_to(real)
        with self.assertRaises(SystemExit):
            converter.resolve_inside(link, self.source, "linked source")


class FetcherGuardTests(unittest.TestCase):
    def test_sharetextures_is_never_an_allowed_scripted_url(self) -> None:
        self.assertFalse(fetcher.is_allowed_url("https://www.sharetextures.com/textures/wood/x.jpg"))
        self.assertFalse(fetcher.is_allowed_url("http://dl.polyhaven.org/a.jpg"))
        self.assertTrue(
            fetcher.is_allowed_url(
                "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/"
                "playground_sand/playground_sand_diff_1k.jpg"
            )
        )

    def test_cross_host_redirect_is_refused(self) -> None:
        handler = fetcher.GuardedRedirectHandler({"dl.polyhaven.org"})
        request = fetcher.urllib.request.Request(
            "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/playground_sand/playground_sand_diff_1k.jpg"
        )
        with self.assertRaises(fetcher.RejectedRedirect):
            handler.redirect_request(
                request, None, 302, "Found", {}, "https://evil.example.test/file.jpg"
            )

    def test_same_host_redirect_is_allowed(self) -> None:
        handler = fetcher.GuardedRedirectHandler({"dl.polyhaven.org"})
        request = fetcher.urllib.request.Request(
            "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/playground_sand/playground_sand_diff_1k.jpg"
        )
        redirected = handler.redirect_request(
            request,
            None,
            302,
            "Found",
            {},
            "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/playground_sand/other.jpg",
        )
        self.assertIsNotNone(redirected)

    def test_fetch_script_never_lists_sharetextures(self) -> None:
        for source in fetcher.SCRIPTED_SOURCES.values():
            for url in source["files"].values():
                self.assertNotIn("sharetextures.com", url)
                self.assertTrue(url.startswith("https://dl.polyhaven.org/"))


class SelectionRulesTests(unittest.TestCase):
    def test_group_caps_sum_to_the_approved_envelope(self) -> None:
        self.assertEqual(converter.GROUP_CAP_SUM, 4_194_304)
        self.assertEqual(
            sum(spec["cap"] for spec in converter.GROUP_SPECS.values()),
            4_194_304,
        )

    def test_output_count_matches_the_24_file_plan(self) -> None:
        self.assertEqual(
            sum(len(spec["outputs"]) for spec in converter.GROUP_SPECS.values()),
            24,
        )

    def test_every_manual_group_uses_its_exact_allowlisted_page(self) -> None:
        for group, page in PAGES.items():
            self.assertEqual(converter.SHARETEXTURES_PAGES[group], page)


if __name__ == "__main__":
    unittest.main(verbosity=2)
