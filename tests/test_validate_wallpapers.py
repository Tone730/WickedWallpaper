import json, sys, tempfile, unittest, zipfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))
from validate_wallpapers import validate_bundle

def make_bundle(dirpath, files):
    p = Path(dirpath) / "1.zip"
    with zipfile.ZipFile(p, "w") as zf:
        for name, data in files.items():
            zf.writestr(name, data)
    return p

GOOD = {
    "demo/index.html": "<html></html>", "demo/app.js": "//x",
    "demo/preview.png": b"\x89PNG",
    "demo/LivelyInfo.json": json.dumps({"Title": "Demo", "Author": "Wicked", "Desc": "d"}),
    "demo/LivelyProperties.json": json.dumps({"speed": {"type": "slider"}}),
}

class TestValidate(unittest.TestCase):
    def test_good_bundle(self):
        with tempfile.TemporaryDirectory() as d:
            self.assertEqual(validate_bundle(make_bundle(d, GOOD)), [])
    def test_backslash_entries(self):
        files = {k.replace("/", "\\"): v for k, v in GOOD.items()}
        with tempfile.TemporaryDirectory() as d:
            self.assertEqual(validate_bundle(make_bundle(d, files)), [])
    def test_missing_file_flagged(self):
        files = {k: v for k, v in GOOD.items() if not k.endswith("preview.png")}
        with tempfile.TemporaryDirectory() as d:
            self.assertTrue(any("preview.png" in p for p in validate_bundle(make_bundle(d, files))))
    def test_bad_json_flagged(self):
        files = dict(GOOD); files["demo/LivelyInfo.json"] = "{nope"
        with tempfile.TemporaryDirectory() as d:
            self.assertTrue(any("invalid JSON" in p for p in validate_bundle(make_bundle(d, files))))
    def test_missing_title_flagged(self):
        files = dict(GOOD); files["demo/LivelyInfo.json"] = json.dumps({"Author": "x", "Desc": "y"})
        with tempfile.TemporaryDirectory() as d:
            self.assertTrue(any("Title" in p for p in validate_bundle(make_bundle(d, files))))

if __name__ == "__main__":
    unittest.main()
