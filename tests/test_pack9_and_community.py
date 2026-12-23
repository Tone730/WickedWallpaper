"""Tests for Pack 9 anime wallpapers and the community submission pipeline."""
import json
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))

import build_bundle  # noqa: E402
import community  # noqa: E402
import community_lib as lib  # noqa: E402
import gallery_index  # noqa: E402

PACK9 = [
    "lantern-festival", "moon-rabbit-garden", "rainy-ramen", "seaside-train",
    "kitsune-path", "starlit-library", "firefly-river", "snowy-onsen",
]


def make_media_file(path: Path) -> Path:
    path.write_bytes(lib._placeholder_png("Test", 320, 180))
    return path


def make_custom_folder(root: Path, slug: str, *, external: bool = False,
                       ambient: bool = False) -> Path:
    folder = root / slug
    folder.mkdir(parents=True)
    (folder / "index.html").write_text(
        '<!doctype html><html><body><canvas id="scene"></canvas>'
        '<script src="app.js"></script></body></html>', encoding="utf-8")
    js = "// harmless\n" + ("fetch('https://example.com/x');\n" if external else "")
    (folder / "app.js").write_text(js, encoding="utf-8")
    (folder / "preview.png").write_bytes(lib._placeholder_png(slug))
    info = {
        "Title": slug.replace("-", " ").title(), "Author": "Tester",
        "Desc": "A test wallpaper.", "Type": "web", "FileName": "index.html",
        "License": "CC0-1.0", "Tags": ["test"], "Thumbnail": "preview.png",
        "Preview": "preview.png",
    }
    (folder / "LivelyInfo.json").write_text(json.dumps(info), encoding="utf-8")
    props = {"ambientSound": {"text": "Ambient sound", "type": "checkbox", "value": ambient}}
    (folder / "LivelyProperties.json").write_text(json.dumps(props), encoding="utf-8")
    return folder


class Pack9Tests(unittest.TestCase):
    def test_pack9_has_eight_valid_folders(self):
        src = ROOT / "wallpapers9-src"
        folders, problems = build_bundle.check_sources(src)
        self.assertEqual(problems, [])
        self.assertEqual(sorted(folders), sorted(PACK9))

    def test_pack9_ambient_sound_defaults_false(self):
        for slug in PACK9:
            folder = ROOT / "wallpapers9-src" / slug
            props = json.loads((folder / "LivelyProperties.json").read_text(encoding="utf-8-sig"))
            self.assertIn("ambientSound", props, slug)
            self.assertEqual(props["ambientSound"]["type"], "checkbox", slug)
            self.assertIs(props["ambientSound"]["value"], False, slug)

    def test_pack9_metadata_and_preview_present(self):
        for slug in PACK9:
            folder = ROOT / "wallpapers9-src" / slug
            info = json.loads((folder / "LivelyInfo.json").read_text(encoding="utf-8-sig"))
            self.assertEqual(info.get("Type"), "web")
            self.assertEqual(info.get("FileName"), "index.html")
            self.assertEqual(info.get("License"), "CC0-1.0")
            self.assertTrue(info.get("Title"))
            self.assertTrue((folder / "preview.png.b64").is_file())
            data = lib._preview_bytes(folder)
            self.assertTrue(data and data.startswith(b"\x89PNG\r\n\x1a\n"))

    def test_pack9_is_in_gallery_and_contains_no_external_assets(self):
        titles = [heading for heading, _ in gallery_index.PACKS]
        self.assertTrue(any("Pack 9" in heading for heading in titles))
        for slug in PACK9:
            for name in ("index.html", "app.js"):
                text = (ROOT / "wallpapers9-src" / slug / name).read_text(encoding="utf-8")
                self.assertNotIn("http://", text)
                self.assertNotIn("https://", text)


class CommunityLibTests(unittest.TestCase):
    def test_wrap_media_creates_valid_trusted_wallpaper(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            image = make_media_file(root / "night.png")
            dest = lib.wrap_media(
                image, root / "community" / "night-scene",
                title="Night Scene", author="Tester", desc="Test picture.",
                tags=["community", "night"])
            problems = lib.validate_folder(dest)
            self.assertEqual(problems, [])
            self.assertTrue(lib.is_trusted_media_submission(dest))
            info = lib.read_info(dest)
            self.assertEqual(info["Title"], "Night Scene")
            self.assertEqual(info["Community"]["Kind"], "media")
            self.assertTrue((dest / "media.png").is_file())
            props = json.loads((dest / "LivelyProperties.json").read_text(encoding="utf-8"))
            for key in ("fit", "zoom", "panX", "panY", "rotate"):
                self.assertIn(key, props)
            self.assertTrue(lib.preview_bytes(dest).startswith(b"\x89PNG"))

    def test_trusted_media_rejects_tampered_code(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            image = make_media_file(root / "pic.png")
            dest = lib.wrap_media(image, root / "community" / "pic",
                                  title="Pic", author="Tester", desc="d")
            self.assertTrue(lib.is_trusted_media_submission(dest))
            (dest / "app.js").write_text("fetch('https://evil.example');", encoding="utf-8")
            self.assertFalse(lib.is_trusted_media_submission(dest))

    def test_validator_rejects_unsafe_and_misconfigured_folders(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            bad = make_custom_folder(root, "bad-one", external=True, ambient=True)
            problems = lib.validate_folder(bad)
            self.assertTrue(any("network request" in p for p in problems))
            self.assertTrue(any("ambientSound must default to false" in p for p in problems))
            bad_slug = make_custom_folder(root, "Bad_Slug")
            self.assertTrue(any("folder name" in p for p in lib.validate_folder(bad_slug)))
            good = make_custom_folder(root, "good-one")
            self.assertEqual(lib.validate_folder(good), [])

    def test_extract_zip_safely_rejects_traversal(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            zpath = root / "evil.zip"
            with zipfile.ZipFile(zpath, "w") as zf:
                zf.writestr("../outside.txt", "nope")
            with self.assertRaises(ValueError):
                lib.extract_zip_safely(zpath, root / "out")
            self.assertFalse((root / "outside.txt").exists())

    def test_submit_wraps_picture_and_build_site_publishes(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            media = make_media_file(root / "sunset.png")
            community_root = root / "community-wallpapers"
            code = community.main([
                "submit", str(media),
                "--title", "Sunset Test", "--author", "Tester",
                "--root", str(community_root), "--no-push", "--no-site",
            ])
            self.assertEqual(code, 0)
            folder = community_root / "sunset-test"
            self.assertTrue(folder.is_dir())
            self.assertEqual(lib.validate_folder(folder), [])
            self.assertTrue(lib.is_trusted_media_submission(folder))

            site = root / "site"
            markdown = root / "COMMUNITY.md"
            summary = community.build_site(community_root, site, markdown=markdown)
            self.assertEqual(len(summary["entries"]), 1)
            self.assertIn("Sunset Test", (site / "index.html").read_text(encoding="utf-8"))
            self.assertTrue((site / "previews" / "sunset-test.png").is_file())
            pack = site / "packs" / "sunset-test.zip"
            self.assertTrue(pack.is_file())
            with zipfile.ZipFile(pack) as zf:
                raw_names = [i.filename.replace("\\", "/") for i in zf.infolist()]
            self.assertIn("sunset-test/LivelyInfo.json", raw_names)
            self.assertIn("sunset-test/media.png", raw_names)
            data = json.loads((site / "gallery.json").read_text(encoding="utf-8"))
            self.assertEqual(data["count"], 1)
            self.assertIn("Sunset Test", markdown.read_text(encoding="utf-8"))

    def test_submit_custom_folder_requires_review_not_media(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            src_root = root / "src-wallpapers"
            make_custom_folder(src_root, "custom-scene")
            community_root = root / "community-wallpapers"
            code = community.main([
                "submit", str(src_root / "custom-scene"),
                "--root", str(community_root), "--no-push", "--no-site",
            ])
            self.assertEqual(code, 0)
            dest = community_root / "custom-scene"
            self.assertTrue(dest.is_dir())
            self.assertEqual(lib.validate_folder(dest), [])
            self.assertFalse(lib.is_trusted_media_submission(dest))

    def test_video_wrapper_v2_has_sound_off_by_default_and_validates(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            video = root / "waves.webm"
            video.write_bytes(b"\x1a\x45\xdf\xa3" + b"\0" * 4096)
            with mock.patch.object(lib, "make_preview",
                                   side_effect=lambda s, d, t: d.write_bytes(lib._placeholder_png(t))):
                dest = lib.wrap_media(
                    video, root / "community" / "waves",
                    title="Waves", author="Tester", desc="Live video wallpaper.",
                    tags=["community", "live", "video"], has_audio=True)
            self.assertEqual(lib.validate_folder(dest), [])
            self.assertTrue(lib.is_trusted_media_submission(dest))
            info = lib.read_info(dest)
            self.assertEqual(info["Community"]["Generator"], lib.WRAPPER_VERSION)
            self.assertEqual(info["Community"]["Media"], "media.webm")
            self.assertIs(info["Community"]["Audio"], True)
            props = json.loads((dest / "LivelyProperties.json").read_text(encoding="utf-8"))
            self.assertEqual(props["sound"]["type"], "checkbox")
            self.assertIs(props["sound"]["value"], False)
            self.assertEqual(props["volume"]["type"], "slider")
            self.assertEqual((props["volume"]["min"], props["volume"]["max"]), (0, 100))
            self.assertTrue(0 <= props["volume"]["value"] <= 100)
            js = (dest / "app.js").read_text(encoding="utf-8")
            self.assertIn("IS_VIDEO", js)
            self.assertIn("unlockSound", js)
            entry = lib.community_entries(root / "community")[0]
            self.assertEqual(entry["kind"], "video")
            self.assertTrue(entry["has_audio"])
            self.assertEqual(entry["media"], "media.webm")

            # The sound default must stay off and code must match the wrapper exactly.
            props["sound"]["value"] = True
            (dest / "LivelyProperties.json").write_text(json.dumps(props), encoding="utf-8")
            problems = lib.validate_folder(dest)
            self.assertTrue(any("sound must default to false" in p for p in problems))
            self.assertFalse(lib.is_trusted_media_submission(dest))
            props["sound"]["value"] = False
            (dest / "LivelyProperties.json").write_text(json.dumps(props), encoding="utf-8")
            (dest / "app.js").write_text(js + "\nfetch('https://evil.example');", encoding="utf-8")
            self.assertFalse(lib.is_trusted_media_submission(dest))

    def test_image_wrapper_has_no_sound_controls_and_v1_folders_stay_trusted(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            image = make_media_file(root / "night.png")
            dest = lib.wrap_media(image, root / "community" / "night-scene",
                                  title="Night Scene", author="Tester", desc="Picture.")
            props = json.loads((dest / "LivelyProperties.json").read_text(encoding="utf-8"))
            self.assertNotIn("sound", props)
            self.assertNotIn("volume", props)
            self.assertTrue(lib.is_trusted_media_submission(dest))
            # Simulate a legacy v1 folder written by the old wrapper.
            info = lib.read_info(dest)
            info["Community"]["Generator"] = lib.WRAPPER_VERSION_V1
            (dest / "LivelyInfo.json").write_text(json.dumps(info, indent=2) + "\n",
                                                  encoding="utf-8")
            (dest / "app.js").write_text(lib.WRAPPER_JS_V1, encoding="utf-8")
            (dest / "LivelyProperties.json").write_text(
                json.dumps(lib._wrapper_props_v1(), indent=2) + "\n", encoding="utf-8")
            self.assertEqual(lib.validate_folder(dest), [])
            self.assertTrue(lib.is_trusted_media_submission(dest))
            # Mixing v1 metadata with the v2 script is rejected.
            (dest / "app.js").write_text(lib.WRAPPER_JS, encoding="utf-8")
            self.assertFalse(lib.is_trusted_media_submission(dest))

    def test_gallery_marks_live_videos_with_sound_and_kind_filter(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            community_root = root / "community-wallpapers"
            picture = make_media_file(root / "night.png")
            video = root / "waves.webm"
            video.write_bytes(b"\x1a\x45\xdf\xa3" + b"\0" * 4096)
            with mock.patch.object(lib, "make_preview",
                                   side_effect=lambda s, d, t: d.write_bytes(lib._placeholder_png(t))):
                lib.wrap_media(picture, community_root / "night-scene",
                               title="Night Scene", author="Tester", desc="Picture.",
                               tags=["community", "night"])
                lib.wrap_media(video, community_root / "waves-sound",
                               title="Waves With Sound", author="Tester", desc="Live.",
                               tags=["community", "live", "video"], has_audio=True)
                lib.wrap_media(video, community_root / "waves-silent",
                               title="Waves Silent", author="Tester", desc="Live.",
                               tags=["community", "live", "video"], has_audio=False)
            site = root / "site"
            md = root / "COMMUNITY.md"
            summary = community.build_site(community_root, site, markdown=md)
            self.assertEqual(len(summary["entries"]), 3)
            html_text = (site / "index.html").read_text(encoding="utf-8")
            self.assertIn('id="kind"', html_text)
            self.assertIn('data-kind="video-sound"', html_text)
            self.assertIn('data-kind="video"', html_text)
            self.assertIn('data-kind="picture"', html_text)
            self.assertIn("Live video", html_text)
            self.assertIn("With sound", html_text)
            self.assertIn("Silent", html_text)
            self.assertIn('<option value="video-sound">Live video with sound</option>', html_text)
            gallery = json.loads((site / "gallery.json").read_text(encoding="utf-8"))
            by_slug = {e["slug"]: e for e in gallery["entries"]}
            self.assertEqual(by_slug["waves-sound"]["kind"], "video")
            self.assertTrue(by_slug["waves-sound"]["has_audio"])
            self.assertEqual(by_slug["waves-sound"]["media"], "media.webm")
            self.assertEqual(by_slug["waves-silent"]["kind"], "video")
            self.assertFalse(by_slug["waves-silent"]["has_audio"])
            self.assertEqual(by_slug["night-scene"]["kind"], "image")
            markdown = md.read_text(encoding="utf-8")
            self.assertIn("Live video, sound", markdown)
            self.assertIn("Live video, silent", markdown)
            self.assertIn("| Picture |", markdown)


if __name__ == "__main__":
    unittest.main()
