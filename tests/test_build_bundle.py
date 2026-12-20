"""Tests for tools/build_bundle.py (stdlib unittest, no app build needed)."""
import base64
import json
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))
import build_bundle  # noqa: E402


def make_wallpaper(src, name, info=None):
    folder = src / name
    folder.mkdir(parents=True)
    (folder / "index.html").write_text("<html></html>", encoding="utf-8")
    (folder / "app.js").write_text("// hi", encoding="utf-8")
    (folder / "preview.png").write_bytes(b"\x89PNG")
    (folder / "LivelyInfo.json").write_text(json.dumps(
        info or {"Title": name, "Author": "Wicked", "Desc": "test"}), encoding="utf-8")
    (folder / "LivelyProperties.json").write_text("{}", encoding="utf-8")
    return folder


class BuildBundleTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.src = self.root / "wallpapers-src"
        self.bundles = self.root / "Bundle" / "wallpapers"
        self.bundles.mkdir(parents=True)

    def tearDown(self):
        self.tmp.cleanup()

    def test_build_writes_numbered_zip_with_wallpaper_entries(self):
        make_wallpaper(self.src, "alpha")
        make_wallpaper(self.src, "beta")
        out, problems = build_bundle.build(3, src=self.src, bundle_dir=self.bundles)
        self.assertEqual(problems, [])
        self.assertEqual(out.name, "3.zip")
        with zipfile.ZipFile(out) as zf:
            # Zip entry names may use "/" (zip standard, and what Python 3.15
            # normalizes to) or "\" (older Windows-style bundles); both work
            # with Lively's extractor.
            names = [info.filename.replace("\\", "/") for info in zf.infolist()]
        self.assertIn("alpha/index.html", names)
        self.assertIn("beta/LivelyInfo.json", names)
        self.assertEqual(len(names), 10)

    def test_next_number_skips_existing(self):
        (self.bundles / "1.zip").write_bytes(b"x")
        (self.bundles / "2.zip").write_bytes(b"x")
        self.assertEqual(build_bundle.next_number(self.bundles), 3)

    def test_missing_file_is_reported_and_nothing_built(self):
        folder = make_wallpaper(self.src, "alpha")
        (folder / "preview.png").unlink()
        out, problems = build_bundle.build(3, src=self.src, bundle_dir=self.bundles)
        self.assertIsNone(out)
        self.assertTrue(any("preview.png" in p for p in problems))
        self.assertFalse((self.bundles / "3.zip").exists())

    def test_bad_json_and_missing_title_reported(self):
        folder = make_wallpaper(self.src, "alpha", info={"Author": "Wicked"})
        (folder / "LivelyProperties.json").write_text("{nope", encoding="utf-8")
        _, problems = build_bundle.check_sources(self.src)
        self.assertTrue(any("missing Title" in p for p in problems))
        self.assertTrue(any("invalid JSON" in p for p in problems))


if __name__ == "__main__":
    unittest.main()


class B64PreviewTests(unittest.TestCase):
    def test_b64_preview_is_decoded_into_zip(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            src, bundles = root / "src", root / "bundles"
            bundles.mkdir()
            folder = make_wallpaper(src, "alpha")
            png = (folder / "preview.png").read_bytes()
            (folder / "preview.png").unlink()
            (folder / "preview.png.b64").write_text(base64.b64encode(png).decode())
            out, problems = build_bundle.build(3, src=src, bundle_dir=bundles)
            self.assertEqual(problems, [])
            with zipfile.ZipFile(out) as zf:
                entry = next(info for info in zf.infolist()
                             if info.filename.replace("\\", "/") == "alpha/preview.png")
                self.assertEqual(zf.open(entry).read(), png)
