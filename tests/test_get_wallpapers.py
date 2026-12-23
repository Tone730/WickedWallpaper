"""Offline tests for the gallery download / install helper."""
import io
import json
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))

import community_lib as lib  # noqa: E402
import get_wallpapers as gw  # noqa: E402


def make_wallpaper(root: Path, slug: str = "snow-temple") -> Path:
    image = root / f"{slug}.png"
    image.write_bytes(lib._placeholder_png("Snow", 320, 180))
    return lib.wrap_media(
        image, root / "community-wallpapers" / slug,
        title="Snow Temple", author="Photographer",
        desc="Real photo.", tags=["community", "snow"], license="CC0-1.0",
        extra_info={"Source": {"Provider": "Wikimedia Commons",
                               "Title": "Snow Temple",
                               "Url": "https://commons.wikimedia.org/?curid=1",
                               "License": "CC0-1.0"}})


def zip_bytes_for(folder: Path) -> bytes:
    with tempfile.TemporaryDirectory() as tmp:
        z = lib.build_zip(folder, Path(tmp) / f"{folder.name}.zip")
        return z.read_bytes()


class CatalogTests(unittest.TestCase):
    def test_filter_entries_by_search_tag_provider_and_slug(self):
        entries = [
            {"slug": "snow-temple", "title": "Snow Temple", "author": "A",
             "tags": ["snow", "japan"], "source": {"Provider": "Wikimedia Commons"}},
            {"slug": "wave-print", "title": "Great Wave", "author": "Hokusai",
             "tags": ["sea", "japan"], "source": {"Provider": "Art Institute of Chicago"}},
            {"slug": "plain", "title": "Plain Wallpaper", "author": "B", "tags": []},
        ]
        self.assertEqual([e["slug"] for e in gw.filter_entries(entries, search="snow")],
                         ["snow-temple"])
        self.assertEqual([e["slug"] for e in gw.filter_entries(entries, search="hokusai japan")],
                         ["wave-print"])
        self.assertEqual([e["slug"] for e in gw.filter_entries(entries, tags=["japan"])],
                         ["snow-temple", "wave-print"])
        self.assertEqual(
            [e["slug"] for e in gw.filter_entries(entries, provider="Wikimedia Commons")],
            ["snow-temple"])
        self.assertEqual([e["slug"] for e in gw.filter_entries(entries, slugs=["plain", "nope"])],
                         ["plain"])
        self.assertEqual([e["slug"] for e in gw.filter_entries(entries, limit=2)],
                         ["snow-temple", "wave-print"])

    def test_filter_entries_by_kind_and_live_audio_markers(self):
        entries = [
            {"slug": "pic", "title": "Pic", "tags": [], "kind": "image"},
            {"slug": "live-sound", "title": "Live Sound", "tags": ["live"],
             "kind": "video", "has_audio": True},
            {"slug": "live-silent", "title": "Live Silent", "tags": ["live"],
             "kind": "video", "has_audio": False},
            {"slug": "legacy-video", "title": "Legacy Live", "tags": ["live"],
             "source": {"Audio": "yes"}},
        ]
        self.assertEqual([e["slug"] for e in gw.filter_entries(entries, kind="video")],
                         ["live-sound", "live-silent", "legacy-video"])
        self.assertEqual([e["slug"] for e in gw.filter_entries(entries, kind="video-sound")],
                         ["live-sound", "legacy-video"])
        self.assertEqual([e["slug"] for e in gw.filter_entries(entries, kind="picture")],
                         ["pic"])
        self.assertEqual(gw.entry_kind_key(entries[1]), "video-sound")
        self.assertEqual(gw.entry_kind_key(entries[2]), "video")
        self.assertEqual(gw.entry_kind_key(entries[3]), "video-sound")
        self.assertEqual(gw.entry_kind_key(entries[0]), "picture")

    def test_fetch_catalog_adds_zip_urls(self):
        class Resp(io.BytesIO):
            def __enter__(self):
                return self

            def __exit__(self, *exc):
                self.close()

        payload = json.dumps({"entries": [
            {"slug": "snow-temple", "title": "Snow Temple", "tags": []},
            {"no_slug": True},
        ]}).encode()
        with mock.patch.object(gw.urllib.request, "urlopen", return_value=Resp(payload)) as urlopen:
            entries = gw.fetch_catalog()
        self.assertEqual(len(entries), 1)
        self.assertEqual(entries[0]["zip_url"],
                         "https://tone730.github.io/WickedWallpaper/packs/snow-temple.zip")
        self.assertIn("gallery.json", urlopen.call_args[0][0].full_url)

    def test_load_catalog_falls_back_to_local_when_online_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "community-wallpapers"
            make_wallpaper(Path(tmp))
            with mock.patch.object(gw, "fetch_catalog", side_effect=OSError("offline")):
                entries, origin = gw.load_catalog(root=root, log=lambda *a: None)
            self.assertEqual(origin, "local")
            self.assertEqual([e["slug"] for e in entries], ["snow-temple"])
            with mock.patch.object(gw, "fetch_catalog", side_effect=OSError("offline")):
                with self.assertRaises(OSError):
                    gw.load_catalog(root=root, source="online", log=lambda *a: None)


class DownloadTests(unittest.TestCase):
    def test_extract_validates_and_installs_wallpaper(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            folder = make_wallpaper(tmp)
            data = zip_bytes_for(folder)
            extract_dir = tmp / "extract"
            found = gw.extract_wallpaper_zip(data, extract_dir, "snow-temple")
            self.assertEqual(found.name, "snow-temple")
            self.assertEqual(lib.validate_folder(found), [])

            library = tmp / "library"
            self.assertTrue(gw.install_folder(found, library, "snow-temple"))
            installed = library / "snow-temple"
            self.assertEqual(lib.validate_folder(installed), [])
            self.assertEqual(lib.read_info(installed)["Title"], "Snow Temple")
            # Existing installs are kept unless --replace is used.
            (installed / "marker.txt").write_text("mine", encoding="utf-8")
            self.assertFalse(gw.install_folder(found, library, "snow-temple"))
            self.assertTrue((installed / "marker.txt").exists())
            self.assertTrue(gw.install_folder(found, library, "snow-temple", replace=True))
            self.assertFalse((installed / "marker.txt").exists())

    def test_extract_rejects_path_traversal_and_invalid_zips(self):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as zf:
            zf.writestr("../evil.txt", "boom")
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(ValueError):
                gw.extract_wallpaper_zip(buf.getvalue(), Path(tmp) / "out", "evil")
            self.assertFalse((Path(tmp) / "out" / ".." / "evil.txt").resolve().exists())
            self.assertFalse((Path(tmp) / "evil.txt").exists())
        with self.assertRaises(gw.WallpaperDownloadError):
            gw.check_zip_bytes(b"not a zip", "bad.zip")

    def test_download_entry_local_catalog_saves_zip_extracts_and_installs(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            root = tmp / "community-wallpapers"
            make_wallpaper(tmp)
            out_dir = tmp / "downloads"
            library = tmp / "library"
            entry = {"slug": "snow-temple", "title": "Snow Temple"}
            result = gw.download_entry(entry, origin="local", out_dir=out_dir,
                                       library=library, extract=True, root=root,
                                       log=lambda *a: None)
            self.assertTrue(result["installed"])
            self.assertTrue(result["extracted"])
            self.assertTrue((out_dir / "snow-temple.zip").is_file())
            self.assertEqual(lib.validate_folder(out_dir / "snow-temple"), [])
            self.assertEqual(lib.validate_folder(library / "snow-temple"), [])

    def test_cmd_get_requires_selector_and_supports_dry_run(self):
        entries = [{"slug": "snow-temple", "title": "Snow Temple", "tags": ["snow"]}]
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            base = ["get", "--offline", "--out", str(tmp / "dl"), "--library", str(tmp / "lib")]
            with mock.patch.object(gw, "load_catalog", return_value=(entries, "local")):
                self.assertEqual(gw.main(base), 2)
                self.assertEqual(gw.main(base + ["--slug", "snow-temple", "--dry-run"]), 0)
                self.assertFalse((tmp / "dl").exists())
                with mock.patch.object(gw, "download_entry",
                                       return_value={"slug": "snow-temple", "installed": True}) as dl:
                    with mock.patch("sys.stdout", io.StringIO()):
                        self.assertEqual(gw.main(base + ["--slug", "snow-temple", "--install"]), 0)
                dl.assert_called_once()
                self.assertEqual(dl.call_args.kwargs["library"], tmp / "lib")


if __name__ == "__main__":
    unittest.main()
