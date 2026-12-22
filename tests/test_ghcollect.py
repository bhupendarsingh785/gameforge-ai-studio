"""test_ghcollect.py — GitHub collector (bina network ke)."""
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tools"))

import ghcollect


class TestDomains(unittest.TestCase):
    def test_domains_present(self):
        """12 domain — games se aage."""
        self.assertGreaterEqual(len(ghcollect.DOMAINS), 12)

    def test_domains_not_just_games(self):
        """Sirf gaming nahi — video, audio, 3d, llm, decision sab."""
        for d in ("video", "audio", "3d", "llm", "decision", "memory",
                  "training", "data", "vision"):
            self.assertIn(d, ghcollect.DOMAINS, f"{d} missing")

    def test_each_domain_has_queries(self):
        """Har domain me 2+ query."""
        for k, v in ghcollect.DOMAINS.items():
            with self.subTest(domain=k):
                self.assertGreaterEqual(len(v), 2, k)

    def test_queries_are_strings(self):
        """Query strings hon, khaali nahi."""
        for k, v in ghcollect.DOMAINS.items():
            for q in v:
                self.assertIsInstance(q, str)
                self.assertTrue(q.strip())


class TestCollect(unittest.TestCase):
    def test_collect_shape(self):
        """collect() ka shape theek — network se bina (mock)."""
        orig = ghcollect.fetch
        try:
            ghcollect.fetch = lambda q, per_page=8: {"items": [
                {"full_name": "a/b", "stargazers_count": 10, "language": "Python",
                 "license": {"spdx_id": "MIT"}, "description": "test",
                 "html_url": "https://github.com/a/b", "topics": ["x"]},
                {"full_name": "c/d", "stargazers_count": 99, "language": "Go",
                 "license": None, "description": None,
                 "html_url": "https://github.com/c/d", "topics": []},
            ]}
            r = ghcollect.collect("test", ["q1"])
            self.assertIn("repos", r)
            self.assertEqual(len(r["repos"]), 2)
            # stars ke hisaab se sorted
            self.assertEqual(r["repos"][0]["repo"], "c/d")
            # license None -> NONE
            self.assertEqual(r["repos"][0]["license"], "NONE")
            # desc None -> ""
            self.assertEqual(r["repos"][0]["desc"], "")
        finally:
            ghcollect.fetch = orig

    def test_error_propagates(self):
        """API error aage jaaye, chhupe nahi."""
        orig = ghcollect.fetch
        try:
            ghcollect.fetch = lambda q, per_page=8: {"error": "rate limit"}
            r = ghcollect.collect("test", ["q"])
            self.assertIn("error", r)
        finally:
            ghcollect.fetch = orig

    def test_dedupes(self):
        """Same repo do query me aaye to ek hi baar."""
        orig = ghcollect.fetch
        try:
            item = {"full_name": "a/b", "stargazers_count": 5, "language": "Py",
                    "license": {"spdx_id": "MIT"}, "description": "d",
                    "html_url": "u", "topics": []}
            ghcollect.fetch = lambda q, per_page=8: {"items": [dict(item)]}
            r = ghcollect.collect("t", ["q1", "q2", "q3"])
            self.assertEqual(len(r["repos"]), 1)
        finally:
            ghcollect.fetch = orig


if __name__ == "__main__":
    unittest.main(verbosity=2)
