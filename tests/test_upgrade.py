"""test_upgrade.py — khud ko upgrade karta rehna + hashcore (duplication hata)."""
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tools"))

import hashcore
import upgrade as up


class TestHashcore(unittest.TestCase):
    def test_sha_stable(self):
        with tempfile.TemporaryDirectory() as td:
            p = Path(td) / "a.txt"
            p.write_text("hello")
            self.assertEqual(hashcore.sha(p), hashcore.sha(p))

    def test_sha_differs(self):
        with tempfile.TemporaryDirectory() as td:
            a = Path(td) / "a"; a.write_text("x")
            b = Path(td) / "b"; b.write_text("y")
            self.assertNotEqual(hashcore.sha(a), hashcore.sha(b))

    def test_scan_finds(self):
        with tempfile.TemporaryDirectory() as td:
            d = Path(td)
            (d / "x").mkdir()
            (d / "x" / "a.py").write_text("a=1")
            (d / "x" / "b.py").write_text("b=2")
            s = hashcore.scan(d, ["x/*.py"])
            self.assertEqual(len(s), 2)

    def test_scan_skips(self):
        with tempfile.TemporaryDirectory() as td:
            d = Path(td)
            (d / "x").mkdir()
            (d / "x" / "a.py").write_text("a")
            (d / "x" / "skip.json").write_text("{}")
            s = hashcore.scan(d, ["x/*"], skip_names={"skip.json"})
            self.assertEqual(len(s), 1)

    def test_diff_clean(self):
        a = {"f": {"sha": "x", "size": 1000}}
        self.assertFalse(hashcore.is_bad(hashcore.diff(a, a)))

    def test_diff_gone(self):
        a = {"f": {"sha": "x", "size": 1000}}
        d = hashcore.diff(a, {})
        self.assertEqual(d["gone"], ["f"])
        self.assertTrue(hashcore.is_bad(d))

    def test_diff_emptied(self):
        a = {"f": {"sha": "x", "size": 1000}}
        b = {"f": {"sha": "y", "size": 0}}
        d = hashcore.diff(a, b)
        self.assertEqual(len(d["emptied"]), 1)

    def test_diff_shrunk(self):
        a = {"f": {"sha": "x", "size": 1000}}
        b = {"f": {"sha": "y", "size": 200}}
        d = hashcore.diff(a, b)
        self.assertEqual(len(d["shrunk"]), 1)

    def test_diff_small_change_ok(self):
        a = {"f": {"sha": "x", "size": 1000}}
        b = {"f": {"sha": "y", "size": 950}}
        d = hashcore.diff(a, b)
        self.assertEqual(d["shrunk"], [])
        self.assertEqual(d["changed"], ["f"])


class TestUpgrade(unittest.TestCase):
    def test_weakest_none_when_ok(self):
        """Sab theek -> koi weakest nahi."""
        m = {"py_ok": True, "py_tests": 10, "js_ok": 5, "js_test_files": 5,
             "safe": True, "intel_ok": True, "graph_edges": 10,
             "code_lines": 100}
        self.assertIsNone(up.weakest(m))

    def test_weakest_selfguard_first(self):
        """Selfguard fail -> wahi sabse pehle (bachao pehle)."""
        m = {"py_ok": False, "py_tests": 10, "js_ok": 4, "js_test_files": 5,
             "safe": False, "intel_ok": True}
        w = up.weakest(m)
        self.assertEqual(w[0], "selfguard")

    def test_weakest_py_tests(self):
        """Python test fail -> wahi weakest."""
        m = {"py_ok": False, "py_tests": 10, "js_ok": 5, "js_test_files": 5,
             "safe": True, "intel_ok": True}
        self.assertEqual(up.weakest(m)[0], "python tests")

    def test_weakest_js_tests(self):
        """JS test fail -> wahi weakest."""
        m = {"py_ok": True, "py_tests": 10, "js_ok": 3, "js_test_files": 5,
             "safe": True, "intel_ok": True}
        self.assertEqual(up.weakest(m)[0], "js tests")

    def test_next_steps_cover_all(self):
        """Har weakest ke liye agla kadam likha ho."""
        for k in ("python tests", "js tests", "selfguard", "intelligence_map"):
            self.assertIn(k, up.NEXT_STEPS)


if __name__ == "__main__":
    unittest.main(verbosity=2)
