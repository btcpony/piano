"""Offline integration checks using small, synthetic note events."""

import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "score_import.py"


class ImportTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        (self.root / "scripts").mkdir()
        self.script = Path(shutil.copy(SCRIPT, self.root / "scripts"))

    def page(self, filename, pitch):
        path = self.root / filename
        path.write_text(f"""<score-partwise><part id="P1"><measure number="1">
        <attributes><divisions>1</divisions><time><beats>4</beats>
        <beat-type>4</beat-type></time><staves>2</staves></attributes>
        <note><pitch><step>{pitch}</step><octave>4</octave></pitch>
        <duration>4</duration><staff>1</staff></note>
        <backup><duration>4</duration></backup>
        <note><pitch><step>C</step><octave>3</octave></pitch>
        <duration>4</duration><staff>2</staff></note>
        </measure></part></score-partwise>""")
        return path

    def command(self, *argv, ok=True):
        result = subprocess.run(
            [sys.executable, self.script, *argv], capture_output=True, text=True
        )
        self.assertEqual(result.returncode == 0, ok, result.stderr)

    def test_multisheet_dedup_and_display_name(self):
        pages = self.page("10.xml", "E"), self.page("2.xml", "C")
        for _ in range(2):
            self.command("--title", "练习曲", *pages)
        self.command("--reindex")
        folder = self.root / "library"
        files = list(folder.glob("*.mid"))
        self.assertEqual(len(files), 1)
        self.assertTrue(files[0].read_bytes().startswith(b"MThd"))
        self.assertTrue(
            all(str(p.relative_to(self.root)).isascii() for p in self.root.rglob("*"))
        )
        self.assertEqual(
            json.loads((folder / "titles.json").read_text())[files[0].name], "练习曲"
        )
        self.assertFalse(list(self.root.rglob("*.html")))
        score = json.loads(next(self.root.glob("results/*/notes.json")).read_text())
        self.assertEqual(score["bars"], [0, 1920])
        self.assertEqual([n["pitch"] for n in score["notes"]], [60, 48, 64, 48])
        self.assertEqual([n["hand"] for n in score["notes"]], [1, 2, 1, 2])
        self.assertTrue((folder / "version.js").exists())
        self.assertIn("window.pianoIndex", (folder / "index.js").read_text())

    def test_failed_page_does_not_publish(self):
        self.command(self.page("1.xml", "C"), "missing.png", ok=False)
        self.assertFalse(list(self.root.rglob("*.mid")))
        self.assertTrue(list(self.root.glob("results/*/error.txt")))

    def test_migration(self):
        self.command(self.page("1.xml", "C"), "--title", "Practice Score")
        folder = self.root / "library"
        (folder / "practice-score.mid").unlink()
        self.command("--migrate")
        self.assertTrue((folder / "practice-score.mid").is_file())

    def test_piano_pair_after_a_solo_part(self):
        page = self.page("page.xml", "D")
        page.write_text(
            page.read_text().replace(
                '<part id="P1">',
                """
            <part-list>
              <score-part id="solo"><part-name>Voice</part-name></score-part>
              <score-part id="P1"><part-name>Piano</part-name></score-part>
            </part-list>
            <part id="solo"><measure number="1">
              <note><pitch><step>A</step><octave>5</octave></pitch><duration>4</duration></note>
            </measure></part>
            <part id="P1">""",
            )
        )
        self.command(page)
        score = json.loads(next(self.root.glob("results/*/notes.json")).read_text())
        self.assertEqual(
            [(n["pitch"], n["hand"]) for n in score["notes"]], [(62, 1), (48, 2)]
        )
        self.assertTrue(score["issues"])

    def test_archived_scores_are_not_restored(self):
        self.command(self.page("page.xml", "C"))
        folder = next((self.root / "results").iterdir())
        (folder / ".no-library").touch()
        next((self.root / "library").glob("*.mid")).unlink()
        self.command("--migrate")
        self.assertFalse(list((self.root / "library").glob("*.mid")))
