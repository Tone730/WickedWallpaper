"""Offline tests for the public-domain wallpaper scanner and gallery metadata."""
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))

import community  # noqa: E402
import community_lib as lib  # noqa: E402
import wallpaper_scanner as scanner  # noqa: E402

try:
    from PIL import Image
    HAVE_PILLOW = True
except Exception:  # pragma: no cover
    HAVE_PILLOW = False


def make_jpeg(width: int = 1920, height: int = 1080) -> bytes:
    noise = Image.effect_noise((width, height), 64).convert("RGB")
    buf = io.BytesIO()
    noise.save(buf, format="JPEG", quality=92)
    return buf.getvalue()


def make_candidate(**overrides) -> scanner.Candidate:
    data = dict(
        source="artic",
        source_id="12345",
        title="Kanbara: Evening Snow",
        artist="Utagawa Hiroshige",
        date="c. 1833/34",
        license="CC0-1.0",
        license_url="https://creativecommons.org/publicdomain/zero/1.0/",
        source_page="https://www.artic.edu/artworks/12345",
        image_url="",
        width=3000,
        height=2000,
        tags=["community", "public-domain", "snow", "japan"],
        provider="Art Institute of Chicago",
        description="Color woodblock print.",
        image_id="image-uuid",
        query="Hiroshige",
    )
    data.update(overrides)
    return scanner.Candidate(**data)


class ScannerFilterTests(unittest.TestCase):
    def test_suitability_checks_size_aspect_license_and_text(self):
        good = make_candidate()
        self.assertTrue(scanner.is_suitable(good, min_width=1600, min_aspect=1.22))
        self.assertFalse(scanner.is_suitable(make_candidate(width=900, height=600)))
        self.assertFalse(scanner.is_suitable(make_candidate(width=1200, height=2400)))
        self.assertFalse(scanner.is_suitable(make_candidate(license="All Rights Reserved")))
        self.assertFalse(scanner.is_suitable(make_candidate(title="Nude figure study")))
        self.assertFalse(scanner.is_suitable(make_candidate(title="Folding screen of autumn")))
        self.assertFalse(scanner.is_suitable(make_candidate(image_url="", image_id="")))

    def test_scoring_prefers_atmospheric_landscapes(self):
        snowy = make_candidate(title="Evening Snow at a Mountain Shrine", artist="Hiroshige")
        plain = make_candidate(title="Untitled Study", artist="Unknown", description="", tags=[])
        self.assertGreater(scanner.score_candidate(snowy), scanner.score_candidate(plain))

    def test_clean_title_and_artist(self):
        title = ('Kanbara: Evening Snow (Kanbara, yoru no yuki), from the series '
                 '"Fifty-three Stations of the Tokaido Road"')
        self.assertEqual(scanner.clean_title(title), "Kanbara: Evening Snow")
        self.assertEqual(
            scanner.clean_artist("Utagawa Hiroshige 歌川 広重 (1797-1858)"),
            "Utagawa Hiroshige")
        self.assertEqual(scanner.clean_title("File:Mount_Fuji_at_dawn.jpg"),
                         "Mount Fuji at dawn")

    def test_keywords_match_whole_words_and_tags_are_unique(self):
        tags = scanner._derived_tags("Chion-in & Shoren-in, Kyoto", "lumoplank",
                                     ["public-domain", "photograph", "wikimedia"])
        self.assertNotIn("sea", tags)
        self.assertIn("japan", tags)
        art_tags = scanner._derived_tags("Autumn Moon over Tama River",
                                         "Utagawa Hiroshige",
                                         ["Japan", "Print", "public-domain", "museum-art"])
        self.assertEqual(art_tags.count("japan"), 1)
        self.assertEqual(len(art_tags), len(set(art_tags)))
        self.assertFalse(scanner.is_suitable(make_candidate(title="日本語だけの題名")))


class ScannerSourceTests(unittest.TestCase):
    def test_aic_search_filters_public_domain_japanese_prints(self):
        payload = {"data": [
            {"id": 1, "title": "Snow at a Shrine, from the series X", "image_id": "good-img",
             "artist_display": "Utagawa Hiroshige 歌川 広重\nJapanese", "date_display": "c. 1840",
             "place_of_origin": "Japan", "is_public_domain": True, "artwork_type_title": "Print",
             "thumbnail": {"width": 3000, "height": 1900}, "medium_display": "Woodblock print",
             "short_description": None},
            {"id": 2, "title": "Painting", "image_id": "paint", "is_public_domain": True,
             "place_of_origin": "Japan", "artwork_type_title": "Painting",
             "thumbnail": {"width": 3000, "height": 1900}},
            {"id": 3, "title": "French print", "image_id": "fr", "is_public_domain": True,
             "place_of_origin": "France", "artwork_type_title": "Print",
             "thumbnail": {"width": 3000, "height": 1900}},
            {"id": 4, "title": "No image", "image_id": None, "is_public_domain": True,
             "place_of_origin": "Japan", "artwork_type_title": "Print",
             "thumbnail": {"width": 3000, "height": 1900}},
        ]}
        profile = {"name": "p", "source": "artic", "query": "Hiroshige",
                   "place": "Japan", "types": ["Print"]}
        with mock.patch.object(scanner, "http_json", return_value=payload) as get:
            rows = scanner._aic_search(profile, 1)
        self.assertEqual(len(rows), 1)
        cand = rows[0]
        self.assertEqual(cand.title, "Snow at a Shrine")
        self.assertEqual(cand.artist, "Utagawa Hiroshige")
        self.assertEqual(cand.source_id, "1")
        self.assertEqual(cand.license, "CC0-1.0")
        self.assertEqual(cand.width, 3000)
        url = scanner._resolve_aic_image(cand, min_width=1600)
        self.assertEqual(
            url, "https://www.artic.edu/iiif/2/good-img/full/!3000,3000/0/default.jpg")
        params = get.call_args[0][0]
        self.assertIn("is_public_domain%5D=true", params)

    def test_commons_candidates_filter_license_and_clean_titles(self):
        def page(pid, title, artist, license_name, mime="image/jpeg"):
            return {
                "pageid": pid,
                "title": title,
                "imageinfo": [{
                    "mime": mime, "width": 4000, "height": 2600,
                    "thumburl": f"https://upload.wikimedia.org/thumb/{pid}.jpg",
                    "url": f"https://upload.wikimedia.org/{pid}.jpg",
                    "descriptionurl": f"https://commons.wikimedia.org/?curid={pid}",
                    "extmetadata": {
                        "LicenseShortName": {"value": license_name},
                        "Artist": {"value": artist},
                        "DateTimeOriginal": {"value": "Taken on 7 March 2026"},
                        "ImageDescription": {"value": "<p>A temple at night</p>"},
                    },
                }],
            }
        pages = [
            page(10, "Chion-in & Shoren-in, Kyoto - ChioninShorenin7295 - lumoplank.jpg",
                 "lumoplank", "CC0"),
            page(11, "Mount Fuji from Lake Yamanaka 1994-12-10 - Alpsdake.jpg",
                 "Alpsdake (Taken on 10 December 1994)", "Public domain"),
            page(12, "Copyrighted temple.jpg", "Someone", "CC BY-SA 4.0"),
            page(13, "Vector map.svg", "Someone", "CC0", mime="image/svg+xml"),
        ]
        rows = scanner._commons_candidates(pages, query="test")
        self.assertEqual([r.source_id for r in rows], ["10", "11"])
        first, second = rows
        self.assertEqual(first.title, "Chion-in & Shoren-in, Kyoto")
        self.assertEqual(first.artist, "lumoplank")
        self.assertEqual(first.license, "CC0-1.0")
        self.assertEqual(first.date, "7 March 2026")
        self.assertEqual(first.image_url, "https://upload.wikimedia.org/thumb/10.jpg")
        self.assertEqual(second.title, "Mount Fuji from Lake Yamanaka")
        self.assertEqual(second.license, "Public Domain")

    def test_commons_api_reports_api_errors(self):
        with mock.patch.object(scanner, "http_json",
                               return_value={"error": {"code": "bad", "info": "broken query"}}):
            with self.assertRaises(scanner.ScanError):
                scanner._commons_by_ids(["10"])

    def test_openverse_search_skips_previews_and_non_cc0(self):
        payload = {"results": [
            {"id": "a", "title": "Kyoto Temple at Night", "creator": "Photographer",
             "license": "cc0", "license_url": "https://creativecommons.org/publicdomain/zero/1.0/",
             "width": 3200, "height": 1800, "url": "https://images.example.com/temple.jpg",
             "foreign_landing_url": "https://example.com/temple", "source": "flickr",
             "tags": [{"name": "japan"}, {"name": "night"}]},
            {"id": "b", "title": "Rawpixel preview", "creator": "X", "license": "cc0",
             "width": 3800, "height": 2400,
             "url": "https://images.rawpixel.com/editor_1024/abc.jpg", "source": "rawpixel"},
            {"id": "c", "title": "Not public domain", "creator": "X", "license": "by",
             "width": 3000, "height": 2000, "url": "https://images.example.com/c.jpg",
             "source": "flickr"},
        ]}
        profile = {"name": "ov", "source": "openverse", "query": "japan temple"}
        with mock.patch.object(scanner, "http_json", return_value=payload):
            rows = scanner._openverse_search(profile, 1)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0].title, "Kyoto Temple at Night")
        self.assertEqual(rows[0].license, "CC0-1.0")
        self.assertEqual(rows[0].source_page, "https://example.com/temple")


@unittest.skipUnless(HAVE_PILLOW, "Pillow is required to build wallpaper previews")
class ScannerAddTests(unittest.TestCase):
    def test_add_candidate_wraps_trusted_wallpaper_with_source_and_dedupes(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "community-wallpapers"
            root.mkdir()
            state = scanner.load_state(root / "scanner-state.json")
            cand = make_candidate()
            jpeg = make_jpeg()
            with mock.patch.object(scanner, "http_get", return_value=jpeg) as get:
                result = scanner.add_candidate(
                    cand, root=root, state=state, min_width=1600, min_aspect=1.22,
                    log=lambda *a, **k: None)
            self.assertIsNotNone(result)
            self.assertEqual(result["slug"], "kanbara-evening-snow")
            self.assertEqual(result["width"], 1920)
            dest = root / "kanbara-evening-snow"
            self.assertEqual(lib.validate_folder(dest), [])
            self.assertTrue(lib.is_trusted_media_submission(dest))
            self.assertTrue((dest / "media.jpg").is_file())
            info = lib.read_info(dest)
            self.assertEqual(info["Source"]["Provider"], "Art Institute of Chicago")
            self.assertEqual(info["Source"]["Url"], "https://www.artic.edu/artworks/12345")
            self.assertEqual(info["Source"]["License"], "CC0-1.0")
            self.assertEqual(info["Community"]["Kind"], "media")
            self.assertIn("full/!3000,3000", get.call_args[0][0])
            self.assertEqual(state["seen"]["artic:12345"]["status"], "added")
            self.assertEqual(state["titles"]["kanbara evening snow"], "kanbara-evening-snow")

            # Same source id, a different title and a different entry point all dedupe.
            again = scanner.add_candidate(
                make_candidate(title="Other Title"), root=root, state=state,
                min_width=1600, min_aspect=1.22, log=lambda *a, **k: None)
            self.assertIsNone(again)
            dup_title = scanner.add_candidate(
                make_candidate(source_id="999", title="Kanbara: Evening Snow"),
                root=root, state=state, min_width=1600, min_aspect=1.22,
                log=lambda *a, **k: None)
            self.assertIsNone(dup_title)
            self.assertEqual(state["seen"]["artic:999"]["status"], "duplicate-title")

    def test_add_candidate_rejects_low_resolution_download(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "community-wallpapers"
            root.mkdir()
            state = scanner.load_state(root / "scanner-state.json")
            cand = make_candidate(source_id="777", image_id="small")
            with mock.patch.object(scanner, "http_get", return_value=make_jpeg(800, 450)):
                result = scanner.add_candidate(
                    cand, root=root, state=state, min_width=1600, min_aspect=1.22,
                    log=lambda *a, **k: None)
            self.assertIsNone(result)
            self.assertEqual(state["seen"]["artic:777"]["status"], "failed")
            self.assertFalse((root / "kanbara-evening-snow").exists())

    def test_state_roundtrip_and_dry_run_does_not_write(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "community-wallpapers"
            root.mkdir()
            path = root / "scanner-state.json"
            state = scanner.load_state(path)
            self.assertEqual(state["seen"], {})
            state["seen"]["artic:1"] = {"status": "added", "slug": "one"}
            scanner.save_state(path, state)
            loaded = scanner.load_state(path)
            self.assertEqual(loaded["seen"]["artic:1"]["slug"], "one")
            self.assertTrue(loaded.get("updated"))

            dry_state = scanner.load_state(path)
            cand = make_candidate(source_id="5", title="Dry Run Snow")
            result = scanner.add_candidate(
                cand, root=root, state=dry_state, min_width=1600, min_aspect=1.22,
                dry_run=True, log=lambda *a, **k: None)
            self.assertTrue(result["dry_run"])
            self.assertEqual(result["slug"], "dry-run-snow")
            self.assertNotIn("artic:5", dry_state["seen"])
            self.assertFalse((root / "dry-run-snow").exists())

    def test_discover_respects_min_score(self):
        low = make_candidate(source_id="1", title="Random Study", artist="Unknown",
                             description="", tags=[], image_id="a")
        high = make_candidate(source_id="2", title="Snow at a Mountain Shrine",
                              artist="Hiroshige", image_id="b")
        profile = {"name": "p1", "source": "artic", "query": "snow"}
        calls = []

        def fake_add(cand, **kwargs):
            calls.append(cand.source_id)
            return {"slug": "x", "candidate": cand.to_dict()}

        with mock.patch.object(scanner, "search_source", return_value=[low, high]) as search, \
             mock.patch.object(scanner, "add_candidate", side_effect=fake_add):
            added = scanner.discover([profile], count=3, root=Path("."),
                                     state={"seen": {}, "titles": {}, "cursors": {}},
                                     min_width=1600, min_aspect=1.22, min_score=8,
                                     log=lambda *a, **k: None)
        self.assertEqual([r["candidate"]["source_id"] for r in added], ["2"])
        self.assertEqual(calls, ["2"])
        search.assert_called()

    def test_gallery_shows_original_artwork_and_extra_info_cannot_override(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            image = root / "snow.png"
            image.write_bytes(lib._placeholder_png("Snow", 320, 180))
            community_root = root / "community-wallpapers"
            source = {
                "Provider": "Wikimedia Commons", "Title": "Snow Temple",
                "Artist": "Photographer", "Url": "https://commons.wikimedia.org/?curid=1",
                "License": "CC0-1.0",
            }
            dest = lib.wrap_media(
                image, community_root / "snow-temple",
                title="Snow Temple", author="Photographer",
                desc="Real photo.", tags=["community", "snow"], license="CC0-1.0",
                extra_info={
                    "Source": source,
                    "Community": {"Kind": "evil", "Generator": "x", "Media": "app.js"},
                    "FileName": "evil.html",
                    "Title": "Overridden?",
                })
            info = lib.read_info(dest)
            self.assertEqual(info["FileName"], "index.html")
            self.assertEqual(info["Title"], "Snow Temple")
            self.assertEqual(info["Community"]["Kind"], "media")
            self.assertEqual(info["Source"]["Provider"], "Wikimedia Commons")
            self.assertTrue(lib.is_trusted_media_submission(dest))
            self.assertEqual(lib.validate_folder(dest), [])

            site = root / "site"
            md = root / "COMMUNITY.md"
            summary = community.build_site(community_root, site, markdown=md)
            self.assertEqual(len(summary["entries"]), 1)
            entry = summary["entries"][0]
            self.assertEqual(entry["source"]["Url"], source["Url"])
            html_text = (site / "index.html").read_text(encoding="utf-8")
            self.assertIn("Original artwork", html_text)
            self.assertIn("https://commons.wikimedia.org/?curid=1", html_text)
            self.assertIn("Wikimedia Commons", html_text)
            gallery = json.loads((site / "gallery.json").read_text(encoding="utf-8"))
            self.assertEqual(gallery["entries"][0]["source"]["Provider"], "Wikimedia Commons")
            markdown = md.read_text(encoding="utf-8")
            self.assertIn("Original source", markdown)
            self.assertIn("[Wikimedia Commons](https://commons.wikimedia.org/?curid=1)", markdown)


if __name__ == "__main__":
    unittest.main()
