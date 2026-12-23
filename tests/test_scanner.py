"""Offline tests for the public-domain wallpaper scanner and gallery metadata."""
import io
import json
import sys
import tempfile
import unittest
import urllib.parse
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


def make_video_candidate(**overrides) -> scanner.Candidate:
    data = dict(
        source="live",
        source_id="47088486",
        title="Golden Sunset",
        artist="Vicky Ponce",
        date="2016-01-30",
        license="CC0-1.0",
        license_url="https://creativecommons.org/publicdomain/zero/1.0/",
        source_page="https://commons.wikimedia.org/wiki/File:Golden_sunset.webm",
        image_url="https://upload.wikimedia.org/wikipedia/commons/transcoded/a/ab/"
                  "Golden_sunset.webm.1080p.vp9.webm",
        width=1920,
        height=1080,
        tags=["community", "public-domain", "sunset", "live", "video"],
        provider="Wikimedia Commons",
        description="Real public-domain live video.",
        query="commons-video-title",
        kind="video",
        duration=37.1,
        audio=True,
    )
    data.update(overrides)
    return scanner.Candidate(**data)


def fake_webm(size: int = 200_000) -> bytes:
    return b"\x1a\x45\xdf\xa3" + b"\0" * size


class ScannerLiveTests(unittest.TestCase):
    def test_video_titles_and_container_magic(self):
        self.assertEqual(scanner.video_title("File:FluffySnowfallByFence.webm"),
                         "Fluffy Snowfall By Fence")
        self.assertEqual(scanner.video_title("File:Golden_sunset_filmed_in_January.webm"),
                         "Golden sunset filmed in January")
        self.assertEqual(scanner.video_title("File:Mojave Desert Sunset (40480403760).webm"),
                         "Mojave Desert Sunset")
        self.assertEqual(scanner.video_suffix(fake_webm(8)), ".webm")
        self.assertEqual(scanner.video_suffix(b"\0\0\0\x18ftypmp42" + b"\0" * 8), ".mp4")
        self.assertIsNone(scanner.video_suffix(b"not a video"))
        self.assertEqual(scanner.clean_artist("[1]"), "Unknown artist")

    def test_live_suitability_and_scoring(self):
        good = make_video_candidate()
        self.assertTrue(scanner.is_suitable(good, min_width=3000, min_aspect=1.5))
        self.assertFalse(scanner.is_suitable(make_video_candidate(width=1024, height=576)))
        self.assertFalse(scanner.is_suitable(make_video_candidate(width=1080, height=1920)))
        self.assertFalse(scanner.is_suitable(make_video_candidate(duration=2.0)))
        self.assertFalse(scanner.is_suitable(make_video_candidate(duration=300.0)))
        self.assertFalse(scanner.is_suitable(make_video_candidate(
            license="CC BY-SA 4.0")))
        self.assertFalse(scanner.is_suitable(make_video_candidate(image_url="")))
        silent = make_video_candidate(audio=False)
        self.assertEqual(scanner.score_candidate(good),
                         scanner.score_candidate(silent) + 1)
        same_picture = make_candidate(
            source="live", provider="Wikimedia Commons", title="Golden Sunset",
            artist="Vicky Ponce", width=1920, height=1080, tags=[], description="")
        self.assertGreater(scanner.score_candidate(silent),
                           scanner.score_candidate(same_picture))

    def test_live_profiles_include_cc0_bulk_searches_interleaved_with_categories(self):
        profiles = scanner.LIVE_PROFILES
        cats = [p for p in profiles if p.get("category")]
        searches = [p for p in profiles if p.get("query")]
        self.assertGreaterEqual(len(cats), 28)
        self.assertGreaterEqual(len(searches), 20)
        for profile in searches:
            self.assertTrue(profile["query"].startswith("haswbstatement:P275=Q6938433 "))
            self.assertEqual(profile["min_score"], scanner.LIVE_MIN_SCORE)
        self.assertIn("category", profiles[0])
        self.assertIn("query", profiles[1])
        self.assertTrue(any(p.get("category") == "Videos from Kelowna" for p in cats))
        self.assertTrue(any(p.get("name") == "live-cc0-snow" for p in searches))

    def test_video_suitability_rejects_non_scenic_matches(self):
        for title in ("FIFA Beach Soccer World Cup - Victory Ceremony",
                      "240SX Rally car at the 2026 Southern Ohio Forest Rally",
                      "Male masturbation in nature", "Moon 360 animation",
                      "Wa-Tor-Simulation 20221116"):
            self.assertFalse(scanner.is_suitable(make_video_candidate(title=title)),
                             title)
        self.assertTrue(scanner.is_suitable(make_video_candidate(
            title="Aerial View of Crags of Kelowna Mountain in Early Winter")))

    def test_commons_api_retries_busy_errors(self):
        busy = {"error": {"code": "cirrussearch-too-busy-error",
                          "info": "Search is currently too busy."}}
        ok = {"query": {"pages": [{"pageid": 1}]}}
        with mock.patch.object(scanner, "http_json", side_effect=[busy, busy, ok]) as get, \
             mock.patch.object(scanner.time, "sleep"):
            pages = scanner._commons_api({"generator": "search"})
        self.assertEqual(pages, [{"pageid": 1}])
        self.assertEqual(get.call_count, 3)

    def test_pick_video_derivative_prefers_1080p_and_respects_size_cap(self):
        def d(key, width, height, bandwidth, typ='video/webm; codecs="vp9"'):
            return {"src": f"https://upload.wikimedia.org/{key}", "transcodekey": key,
                    "type": typ, "width": width, "height": height, "bandwidth": bandwidth}
        derivatives = [
            d("v.480p.vp9.webm", 854, 480, 500_000),
            d("v.1080p.vp9.webm", 1920, 1080, 2_500_000),
            d("v.2160p.vp9.webm", 3840, 2160, 9_000_000),
            d("v.1080p.mp4", 1920, 1080, 2_000_000, typ="video/mp4"),
            d("v.mpd", 1920, 1080, 1_000_000, typ="application/dash+xml"),
        ]
        picked = scanner._pick_video_derivative(derivatives, 37.1)
        self.assertEqual(picked["transcodekey"], "v.1080p.vp9.webm")
        self.assertEqual(picked["width"], 1920)
        # Too big for the 20 MB cap at 60s -> fall back to 720p or lower.
        big = [d("v.1080p.vp9.webm", 1920, 1080, 4_000_000),
               d("v.720p.vp9.webm", 1280, 720, 1_200_000)]
        picked = scanner._pick_video_derivative(big, 60.0)
        self.assertEqual(picked["transcodekey"], "v.720p.vp9.webm")
        self.assertIsNone(scanner._pick_video_derivative(big, 300.0))
        self.assertIsNone(scanner._pick_video_derivative(
            [d("v.1080p.mp4", 1920, 1080, 1_000_000, typ="video/mp4")], 20.0))

    def test_commons_video_candidates_filter_public_domain_and_clean_metadata(self):
        def vpage(pid, title, lic="CC0", duration=20.0, w=1920, h=1080,
                  artist="Filmmaker", derivatives=None):
            return {
                "pageid": pid, "title": title,
                "videoinfo": [{
                    "mime": "video/webm", "duration": duration, "width": w, "height": h,
                    "url": f"https://upload.wikimedia.org/orig/{pid}.webm",
                    "descriptionurl": f"https://commons.wikimedia.org/?curid={pid}",
                    "extmetadata": {
                        "LicenseShortName": {"value": lic},
                        "Artist": {"value": artist},
                        "DateTimeOriginal": {"value": "2024-01-02 10:00:00"},
                        "ImageDescription": {"value": "<p>Waterfall &amp; mist</p>"},
                    },
                    "derivatives": derivatives if derivatives is not None else [
                        {"src": f"https://upload.wikimedia.org/trans/{pid}.1080p.vp9.webm",
                         "transcodekey": f"{pid}.1080p.vp9.webm",
                         "type": 'video/webm; codecs="vp9"', "width": 1920,
                         "height": 1080, "bandwidth": 2_500_000},
                        {"src": f"https://upload.wikimedia.org/trans/{pid}.480p.vp9.webm",
                         "transcodekey": f"{pid}.480p.vp9.webm",
                         "type": 'video/webm; codecs="vp9"', "width": 854,
                         "height": 480, "bandwidth": 500_000},
                    ],
                }],
            }
        pages = [
            vpage(1, "File:Golden_sunset_filmed_in_January.webm", artist="Vicky Ponce"),
            vpage(2, "File:Athirapally falls.webm", lic="Public domain"),
            vpage(3, "File:Copyrighted.webm", lic="CC BY-SA 4.0"),
            vpage(4, "File:Portrait clip.webm", w=1080, h=1920),
            vpage(5, "File:Too long.webm", duration=240.0),
            vpage(6, "File:Huge file.webm", duration=80.0, derivatives=[
                {"src": "https://upload.wikimedia.org/trans/6.1080p.vp9.webm",
                 "transcodekey": "6.1080p.vp9.webm", "type": 'video/webm; codecs="vp9"',
                 "width": 1920, "height": 1080, "bandwidth": 8_000_000}]),
        ]
        rows = scanner._commons_video_candidates(pages, query="Category:Waterfalls")
        self.assertEqual([r.source_id for r in rows], ["1", "2"])
        first, second = rows
        self.assertEqual(first.kind, "video")
        self.assertTrue(first.is_video)
        self.assertEqual(first.title, "Golden sunset filmed in January")
        self.assertEqual(first.artist, "Vicky Ponce")
        self.assertEqual(first.date, "2024-01-02")
        self.assertEqual(first.license, "CC0-1.0")
        self.assertEqual(first.duration, 20.0)
        self.assertEqual(first.width, 1920)
        self.assertTrue(first.image_url.endswith("1.1080p.vp9.webm"))
        self.assertIn("live", first.tags)
        self.assertIn("video", first.tags)
        self.assertEqual(second.license, "Public Domain")
        self.assertEqual(first.description, "Waterfall & mist")

    def test_commons_video_category_uses_categorymembers(self):
        payload = {"query": {"pages": []}}
        profile = {"name": "live-waterfalls", "source": "live",
                   "category": "Category:Videos of waterfalls"}

        def query_of(url: str) -> dict[str, str]:
            parsed = urllib.parse.parse_qs(urllib.parse.urlsplit(url).query)
            return {k: v[0] for k, v in parsed.items()}

        with mock.patch.object(scanner, "http_json", return_value=payload) as get:
            scanner._commons_video_category(profile, 1)
        params = query_of(get.call_args[0][0])
        self.assertEqual(params["generator"], "categorymembers")
        self.assertEqual(params["gcmtitle"], "Category:Videos of waterfalls")
        self.assertEqual(params["gcmnamespace"], "6")
        self.assertEqual(params["prop"], "videoinfo")
        with mock.patch.object(scanner, "http_json", return_value=payload) as get:
            scanner.search_source(profile, 1)
        self.assertEqual(query_of(get.call_args[0][0])["generator"], "categorymembers")

    def test_discover_uses_live_profile_min_score_and_single_page(self):
        live = make_video_candidate(
            source_id="50", title="Clear Stream", width=1280, height=960,
            audio=True, tags=["public-domain", "live", "video"])
        self.assertLess(scanner.score_candidate(live), 8.0)
        self.assertGreaterEqual(scanner.score_candidate(live), scanner.LIVE_MIN_SCORE)
        profile = {"name": "live-waterfalls", "source": "live",
                   "category": "Category:Videos of waterfalls",
                   "min_score": scanner.LIVE_MIN_SCORE}
        with mock.patch.object(scanner, "search_source", return_value=[live]):
            pool, last = scanner._fetch_profile_pool(profile, 1, 4, log=lambda *a, **k: None)
        self.assertEqual(len(pool), 1)
        self.assertEqual(last, 1)

        calls = []

        def fake_add(cand, **kwargs):
            calls.append(cand.source_id)
            return {"slug": "clear-stream", "candidate": cand.to_dict()}

        with mock.patch.object(scanner, "search_source", return_value=[live]), \
             mock.patch.object(scanner, "add_candidate", side_effect=fake_add):
            added = scanner.discover([profile], count=2, root=Path("."),
                                     state={"seen": {}, "titles": {}, "cursors": {}},
                                     min_width=1600, min_aspect=1.22, min_score=8,
                                     log=lambda *a, **k: None)
        self.assertEqual([r["candidate"]["source_id"] for r in added], ["50"])
        self.assertEqual(calls, ["50"])
        # A profile-level min_score overrides the global default in both directions.
        with mock.patch.object(scanner, "search_source", return_value=[live]), \
             mock.patch.object(scanner, "add_candidate", side_effect=fake_add):
            added = scanner.discover([{**profile, "min_score": 99}], count=2, root=Path("."),
                                     state={"seen": {}, "titles": {}, "cursors": {}},
                                     min_width=1600, min_aspect=1.22, min_score=0,
                                     log=lambda *a, **k: None)
        self.assertEqual(added, [])

    def test_prepare_video_checks_magic_dimensions_duration_and_audio(self):
        cand = make_video_candidate()
        with tempfile.TemporaryDirectory() as tmp:
            dest = Path(tmp) / "video.bin"
            meta = {"width": 1920, "height": 1080, "duration": 37.1}
            with mock.patch.object(lib, "probe_media", return_value=meta), \
                 mock.patch.object(lib, "media_has_audible_sound", return_value=True):
                result = scanner.prepare_video(fake_webm(), cand, dest)
            self.assertTrue(result["audio"])
            self.assertTrue(result["audio_checked"])
            self.assertEqual(result["suffix"], ".webm")
            self.assertEqual(result["width"], 1920)
            with mock.patch.object(lib, "probe_media", return_value=meta), \
                 mock.patch.object(lib, "media_has_audible_sound", return_value=False):
                self.assertFalse(scanner.prepare_video(fake_webm(), cand, dest)["audio"])
            with mock.patch.object(lib, "probe_media", return_value=None):
                result = scanner.prepare_video(fake_webm(), cand, dest)
                self.assertFalse(result["audio"])
                self.assertFalse(result["audio_checked"])
            with self.assertRaises(scanner.ScanError):
                scanner.prepare_video(b"not a video" * 20, cand, dest)
            with mock.patch.object(lib, "probe_media",
                                   return_value={"width": 640, "height": 360, "duration": 20.0}):
                with self.assertRaises(scanner.ScanError):
                    scanner.prepare_video(fake_webm(), cand, dest)
            with self.assertRaises(scanner.ScanError):
                scanner.prepare_video(fake_webm(scanner.MAX_VIDEO_BYTES + 1), cand, dest)

    def test_add_candidate_video_wraps_trusted_sound_wallpaper(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "community-wallpapers"
            root.mkdir()
            state = scanner.load_state(root / "scanner-state.json")
            cand = make_video_candidate()

            def fake_prepare(data, candidate, dest):
                dest.write_bytes(data)
                return {"width": 1920, "height": 1080, "duration": 37.1,
                        "audio": True, "audio_checked": True, "suffix": ".webm",
                        "size": len(data)}

            with mock.patch.object(scanner, "http_get", return_value=fake_webm()) as get, \
                 mock.patch.object(scanner, "prepare_video", side_effect=fake_prepare), \
                 mock.patch.object(lib, "make_preview",
                                   side_effect=lambda s, d, t: d.write_bytes(lib._placeholder_png(t))):
                result = scanner.add_candidate(
                    cand, root=root, state=state, min_width=1600, min_aspect=1.22,
                    log=lambda *a, **k: None)
            self.assertIsNotNone(result)
            self.assertEqual(result["slug"], "golden-sunset")
            self.assertEqual(result["kind"], "video")
            self.assertTrue(result["audio"])
            self.assertEqual(result["duration"], 37.1)
            dest = root / "golden-sunset"
            self.assertEqual(lib.validate_folder(dest), [])
            self.assertTrue(lib.is_trusted_media_submission(dest))
            self.assertTrue((dest / "media.webm").is_file())
            info = lib.read_info(dest)
            self.assertEqual(info["Community"]["Generator"], lib.WRAPPER_VERSION)
            self.assertEqual(info["Community"]["Media"], "media.webm")
            self.assertIs(info["Community"]["Audio"], True)
            self.assertEqual(info["Source"]["Kind"], "video")
            self.assertEqual(info["Source"]["Duration"], 37.1)
            self.assertEqual(info["Source"]["Audio"], "yes")
            self.assertEqual(info["Source"]["Width"], 1920)
            self.assertIn("with-sound", info["Tags"])
            self.assertIn("live", info["Tags"])
            self.assertEqual(info["Tags"].count("live"), 1)
            props = json.loads((dest / "LivelyProperties.json").read_text(encoding="utf-8"))
            self.assertEqual(props["sound"]["value"], False)
            self.assertEqual(props["volume"]["type"], "slider")
            self.assertEqual((props["volume"]["min"], props["volume"]["max"]), (0, 100))
            self.assertEqual(state["seen"]["live:47088486"]["kind"], "video")
            self.assertIs(state["seen"]["live:47088486"]["audio"], True)
            self.assertEqual(get.call_args.kwargs["max_bytes"], scanner.MAX_VIDEO_BYTES)
            # The gallery JSON exposes live/audio markers for downloaders and the site.
            entry = lib.community_entries(root)[0]
            self.assertEqual(entry["kind"], "video")
            self.assertTrue(entry["has_audio"])
            self.assertEqual(entry["media"], "media.webm")

    def test_add_candidate_silent_video_is_marked_silent(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "community-wallpapers"
            root.mkdir()
            state = scanner.load_state(root / "scanner-state.json")
            cand = make_video_candidate(source_id="99", title="Aurora Night",
                                        audio=False, duration=21.6)

            def fake_prepare(data, candidate, dest):
                dest.write_bytes(data)
                return {"width": 1920, "height": 1080, "duration": 21.6,
                        "audio": False, "audio_checked": True, "suffix": ".webm",
                        "size": len(data)}

            with mock.patch.object(scanner, "http_get", return_value=fake_webm()), \
                 mock.patch.object(scanner, "prepare_video", side_effect=fake_prepare), \
                 mock.patch.object(lib, "make_preview",
                                   side_effect=lambda s, d, t: d.write_bytes(lib._placeholder_png(t))):
                result = scanner.add_candidate(
                    cand, root=root, state=state, min_width=1600, min_aspect=1.22,
                    log=lambda *a, **k: None)
            info = lib.read_info(root / "aurora-night")
            self.assertIs(info["Community"]["Audio"], False)
            self.assertEqual(info["Source"]["Audio"], "no")
            self.assertIn("silent", info["Tags"])
            self.assertNotIn("with-sound", info["Tags"])
            self.assertFalse(result["audio"])
            entry = lib.community_entries(root)[0]
            self.assertEqual(entry["kind"], "video")
            self.assertFalse(entry["has_audio"])

    def test_remote_audio_audible_uses_range_sample(self):
        with mock.patch.object(scanner.shutil, "which", return_value="ffprobe"), \
             mock.patch.object(scanner, "http_get", return_value=fake_webm()) as get, \
             mock.patch.object(lib, "media_has_audible_sound", return_value=True):
            self.assertTrue(scanner.remote_audio_audible("https://example.test/v.webm"))
        headers = get.call_args.kwargs["headers"]
        self.assertTrue(headers["Range"].startswith("bytes=0-"))
        self.assertEqual(get.call_args.kwargs["max_bytes"], 2_300_000)
        with mock.patch.object(scanner.shutil, "which", return_value=None):
            self.assertIsNone(scanner.remote_audio_audible("https://example.test/v.webm"))

    def test_require_audio_skips_silent_before_full_download(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "community-wallpapers"
            root.mkdir()
            state = scanner.load_state(root / "scanner-state.json")
            cand = make_video_candidate(source_id="77", title="Silent Lake")
            with mock.patch.object(scanner, "remote_audio_audible", return_value=False), \
                 mock.patch.object(scanner, "http_get") as get, \
                 mock.patch.object(scanner, "prepare_video") as prep:
                result = scanner.add_candidate(
                    cand, root=root, state=state, min_width=1600, min_aspect=1.22,
                    require_audio=True, log=lambda *a, **k: None)
            self.assertIsNone(result)
            get.assert_not_called()
            prep.assert_not_called()
            self.assertFalse((root / "silent-lake").exists())
            entry = state["seen"]["live:77"]
            self.assertEqual(entry["status"], "rejected")
            self.assertIn("require-audio", entry["note"])
            self.assertEqual(lib.community_entries(root), [])

    def test_require_audio_adds_audible_video(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "community-wallpapers"
            root.mkdir()
            state = scanner.load_state(root / "scanner-state.json")
            cand = make_video_candidate(source_id="78", title="Audible River")

            def fake_prepare(data, candidate, dest):
                dest.write_bytes(data)
                return {"width": 1920, "height": 1080, "duration": 30.0,
                        "audio": True, "audio_checked": True, "suffix": ".webm",
                        "size": len(data)}

            with mock.patch.object(scanner, "remote_audio_audible", return_value=True) as pre, \
                 mock.patch.object(scanner, "http_get", return_value=fake_webm()), \
                 mock.patch.object(scanner, "prepare_video", side_effect=fake_prepare), \
                 mock.patch.object(lib, "make_preview",
                                   side_effect=lambda s, d, t: d.write_bytes(lib._placeholder_png(t))):
                result = scanner.add_candidate(
                    cand, root=root, state=state, min_width=1600, min_aspect=1.22,
                    require_audio=True, log=lambda *a, **k: None)
            self.assertIsNotNone(result)
            self.assertTrue(result["audio"])
            pre.assert_called_once()
            self.assertEqual(result["slug"], "audible-river")


if __name__ == "__main__":
    unittest.main()
