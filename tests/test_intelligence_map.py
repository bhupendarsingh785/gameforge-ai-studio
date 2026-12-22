"""test_intelligence_map.py — apni intelligence ka naksha."""
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tools"))

import intelligence_map as im


class TestStructure(unittest.TestCase):
    def test_eight_intelligences(self):
        """8 intelligence."""
        self.assertEqual(len(im.CHECKS), 8)

    def test_each_has_checks(self):
        """Har intelligence me 3+ check."""
        for k, v in im.CHECKS.items():
            with self.subTest(i=k):
                self.assertGreaterEqual(len(v), 3)

    def test_each_has_ceiling(self):
        """Har intelligence par ceiling — imaandaari."""
        self.assertEqual(set(im.CEILING), set(im.CHECKS))

    def test_each_has_gap_text(self):
        """Har ek ke liye gap likha ho."""
        for k in im.CHECKS:
            self.assertIn(k, im.GAPS)
            self.assertTrue(im.GAPS[k].strip())


class TestScoring(unittest.TestCase):
    def test_score_range(self):
        """Score 0-10 ke beech."""
        for k in im.CHECKS:
            s, _, _ = im.score(k)
            self.assertGreaterEqual(s, 0)
            self.assertLessEqual(s, 10)

    def test_ceiling_applied(self):
        """Ceiling se upar koi score nahi — report me."""
        rows = im.report(gaps_only=True)
        for name, s, _, _ in rows:
            cap = im.CEILING[name][0]
            self.assertLessEqual(s, cap, f"{name}: {s} > cap {cap}")

    def test_ceiling_below_ten(self):
        """Sab ceiling 10 se kam — warna imaandaari nahi."""
        for k, (cap, why) in im.CEILING.items():
            with self.subTest(i=k):
                self.assertLess(cap, 10)
                self.assertTrue(why.strip())

    def test_average_honest(self):
        """Average 5-8 ke beech — na udaar, na jhootha kam."""
        rows = im.report(gaps_only=True)
        avg = sum(r[1] for r in rows) / len(rows)
        self.assertGreater(avg, 4)
        # 8.5 tak allow — par 10 ke paas nahi jana chahiye. Agar 8.5 se
        # upar hai to ceiling hata diya gaya hai jo asli gap chhupa raha hai.
        self.assertLess(avg, 8.5, f"avg {avg} — udaar lag raha hai")


class TestEvidence(unittest.TestCase):
    def test_missing_file_zero(self):
        """Saboot na ho to score 0 — test."""
        orig = im.CHECKS["spatial"]
        try:
            im.CHECKS["spatial"] = [(3, lambda: False, "fake missing")]
            s, have, miss = im.score("spatial")
            self.assertEqual(s, 0)
            self.assertEqual(have, [])
            self.assertEqual(len(miss), 1)
        finally:
            im.CHECKS["spatial"] = orig

    def test_exception_is_not_evidence(self):
        """Check crash kare to saboot nahi."""
        orig = im.CHECKS["logical"]
        try:
            im.CHECKS["logical"] = [(3, lambda: 1 / 0, "boom")]
            s, _, _ = im.score("logical")
            self.assertEqual(s, 0)
        finally:
            im.CHECKS["logical"] = orig


if __name__ == "__main__":
    unittest.main(verbosity=2)
