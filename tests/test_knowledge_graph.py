"""test_knowledge_graph.py — notes ka graph."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tools"))

import knowledge_graph as kg


class TestBuild(unittest.TestCase):
    def test_builds(self):
        """Graph bane — asli knowledge folder se."""
        g = kg.build()
        self.assertIn("nodes", g)
        self.assertIn("edges", g)
        self.assertGreater(g["stats"]["notes"], 0)

    def test_stats_consistent(self):
        """Stats nodes se match kare."""
        g = kg.build()
        s = g["stats"]
        self.assertEqual(s["notes"], len(g["nodes"]))
        self.assertEqual(s["edges"], len(g["edges"]))

    def test_orphans_valid(self):
        """Orphans nodes me hon."""
        g = kg.build()
        for o in g["orphans"]:
            self.assertIn(o, g["nodes"])

    def test_hubs_have_degree(self):
        """Hub me degree ho — 0 nahi (bug tha)."""
        g = kg.build()
        self.assertTrue(g["hubs"])
        for h in g["hubs"]:
            self.assertIn("degree", h)
        # kam se kam ek hub ka degree > 0
        self.assertGreater(max(h["degree"] for h in g["hubs"]), 0)

    def test_edges_valid(self):
        """Har edge ke dono node maujood hon."""
        g = kg.build()
        for e in g["edges"]:
            self.assertIn(e["from"], g["nodes"], e["from"])
            self.assertIn(e["to"], g["nodes"], e["to"])
            self.assertNotEqual(e["from"], e["to"], "self-loop")

    def test_no_self_loops(self):
        """Koi note khud se link na kare."""
        g = kg.build()
        for e in g["edges"]:
            self.assertNotEqual(e["from"], e["to"])


class TestParsing(unittest.TestCase):
    def test_wiki_link_regex(self):
        """[[link]] pakda jaaye."""
        m = kg.WIKI.findall("dekho [[wfc]] aur [[kalman|K]]")
        self.assertEqual(len(m), 2)

    def test_md_link_regex(self):
        """[text](file.md) pakda jaaye."""
        m = kg.MDLINK.findall("see [x](notes/wfc.md)")
        self.assertEqual(len(m), 1)
        self.assertTrue(m[0][1].endswith(".md"))

    def test_topic_regex(self):
        """Topic keyword pakde."""
        t = kg.TOPIC.findall("WFC aur Kalman aur GOAP")
        self.assertEqual(len(t), 3)


class TestSynthetic(unittest.TestCase):
    def test_detects_orphan(self):
        """Jaan-boojh kar banaye notes me orphan mile."""
        with tempfile.TemporaryDirectory() as td:
            d = Path(td) / "knowledge"
            d.mkdir()
            (d / "a.md").write_text("# A\n\n[[b]]", encoding="utf-8")
            (d / "b.md").write_text("# B\n\n[[a]]", encoding="utf-8")
            (d / "c.md").write_text("# C\n\nkoi link nahi", encoding="utf-8")
            orig_kn, orig_out = kg.KNOW, kg.OUT
            try:
                kg.KNOW = d
                g = kg.build()
                self.assertEqual(g["stats"]["notes"], 3)
                self.assertIn("knowledge/c.md", g["orphans"])
                self.assertNotIn("knowledge/a.md", g["orphans"])
            finally:
                kg.KNOW = orig_kn


if __name__ == "__main__":
    unittest.main(verbosity=2)
