"""test_selfguard.py — apne aap ko nuksan se bachao."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tools"))

import selfguard as sg


class TestSnapshot(unittest.TestCase):
    def test_protect_list_covers_code(self):
        """Protect list me code, tests, docs, knowledge sab."""
        joined = " ".join(sg.PROTECT)
        for pat in ("engine", "gameforge", "tools", "tests", "knowledge", "docs"):
            self.assertIn(pat, joined, f"{pat} protect nahi hai")

    def test_files_found(self):
        """Asli repo me files mile."""
        f = sg.files()
        self.assertGreater(len(f), 50)
        self.assertTrue(all(p.is_file() for p in f))

    def test_skip_generated(self):
        """Generated files protect na hon."""
        names = {p.name for p in sg.files()}
        for skip in sg.SKIP:
            self.assertNotIn(skip, names, f"{skip} protect ho gaya")

    def test_sha_stable(self):
        """Same file = same sha."""
        p = ROOT / "README.md"
        if p.exists():
            self.assertEqual(sg.sha(p), sg.sha(p))

    def test_sha_differs(self):
        """Alag content = alag sha."""
        with tempfile.TemporaryDirectory() as td:
            a = Path(td) / "a.txt"; a.write_text("hello")
            b = Path(td) / "b.txt"; b.write_text("hellp")
            self.assertNotEqual(sg.sha(a), sg.sha(b))


class TestDamageDetection(unittest.TestCase):
    """Asli nuksan simulate karke dekho ki pakadta hai."""

    def setUp(self):
        self.td = tempfile.TemporaryDirectory()
        self.base = Path(self.td.name)
        (self.base / "code").mkdir()
        self.f1 = self.base / "code" / "a.py"
        self.f1.write_text("x = 1\n" * 200)      # bada file
        self.f2 = self.base / "code" / "b.py"
        self.f2.write_text("y = 2\n" * 100)
        self.f3 = self.base / "code" / "c.py"
        self.f3.write_text("z = 3\n" * 100)
        # selfguard ko is temp repo par point karo
        self._orig = (sg.ROOT, sg.STATE, sg.PROTECT)
        sg.ROOT = self.base
        sg.STATE = self.base / "state.json"
        sg.PROTECT = ["code/*.py"]
        sg.snap()

    def tearDown(self):
        sg.ROOT, sg.STATE, sg.PROTECT = self._orig
        self.td.cleanup()

    def test_clean_passes(self):
        """Bina nuksan — check pass."""
        self.assertEqual(sg.check(), 0)

    def test_detects_deleted(self):
        """Delete pakda jaaye."""
        self.f2.unlink()
        self.assertEqual(sg.check(), 1)

    def test_detects_emptied(self):
        """Khaali file pakdi jaaye."""
        self.f3.write_text("")
        self.assertEqual(sg.check(), 1)

    def test_detects_shrunk(self):
        """Chhoti hui file pakdi jaaye — sabse aam nuksan."""
        self.f1.write_text("x = 1\n" * 10)      # 200 -> 10 line
        self.assertEqual(sg.check(), 1)

    def test_small_change_ok(self):
        """Chhota badlav (60% se zyada bacha) problem nahi."""
        s = self.f1.read_text()
        self.f1.write_text(s + "\n# naya comment\n")
        self.assertEqual(sg.check(), 0)

    def test_no_snapshot(self):
        """Snapshot na ho to 2 return kare."""
        sg.STATE.unlink()
        self.assertEqual(sg.check(), 2)


class TestRestore(unittest.TestCase):
    def test_restore_no_targets(self):
        """Sab theek ho to restore kuch na kare."""
        with tempfile.TemporaryDirectory() as td:
            base = Path(td)
            (base / "code").mkdir()
            f = base / "code" / "a.py"
            f.write_text("x = 1\n" * 100)
            orig = (sg.ROOT, sg.STATE, sg.PROTECT)
            try:
                sg.ROOT, sg.STATE = base, base / "s.json"
                sg.PROTECT = ["code/*.py"]
                sg.snap()
                self.assertEqual(sg.restore(), 0)
            finally:
                sg.ROOT, sg.STATE, sg.PROTECT = orig


if __name__ == "__main__":
    unittest.main(verbosity=2)
