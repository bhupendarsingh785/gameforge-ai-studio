"""test_playtest.py — level geometry + playtest bot."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from gameforge.leveldesign import plan
from gameforge.levelgen import (build, build_from_seed, check, describe,
                                ascii as lv_ascii, SOLID, PLAYER, GOAL, ENEMY, PICKUP)
from gameforge.playtest import run, describe as pt_describe, reachable, find_route, _find
from gameforge.spec import validate_spec, GENRES
from gameforge.godot import generate_project

BASE = json.loads((ROOT / "examples" / "spec-2d.json").read_text())


class TestLevelGeometry(unittest.TestCase):
    def test_builds_from_plan(self):
        """Plan se asli level bane."""
        for seed in (1, 42, 999):
            with self.subTest(seed=seed):
                lv = build(plan(seed))
                self.assertGreater(lv.width, 20)
                self.assertEqual(check(lv), [])

    def test_four_acts_in_geometry(self):
        """Geometry me 4 act ke hisse hon — sirf number me nahi."""
        lv = build_from_seed(1)
        self.assertEqual([a[0] for a in lv.acts], ["ki", "sho", "ten", "ketsu"])

    def test_ki_has_no_enemy(self):
        """Introduce act me dushman nahi — research ka core rule."""
        for seed in range(20):
            with self.subTest(seed=seed):
                lv = build_from_seed(seed)
                ki = [a for a in lv.acts if a[0] == "ki"][0]
                seg = "".join(row[ki[1]:ki[2]] for row in lv.grid)
                self.assertNotIn(ENEMY, seg, "ki me dushman hai")

    def test_player_and_goal(self):
        """Player aur goal dono hon."""
        for seed in (1, 42):
            lv = build_from_seed(seed)
            j = "".join(lv.grid)
            self.assertIn(PLAYER, j)
            self.assertIn(GOAL, j)

    def test_rows_equal_width(self):
        """Sab row ki chaudai same."""
        lv = build_from_seed(1)
        self.assertEqual(len({len(r) for r in lv.grid}), 1)

    def test_deterministic(self):
        """Same seed = same level."""
        self.assertEqual(build_from_seed(7).grid, build_from_seed(7).grid)

    def test_different_seeds(self):
        """Alag seed = alag level."""
        self.assertNotEqual(build_from_seed(1).grid, build_from_seed(2).grid)

    def test_ascii(self):
        """ascii() 12 line deta hai."""
        self.assertEqual(len(lv_ascii(build_from_seed(1)).splitlines()), 12)


class TestPlaytest(unittest.TestCase):
    def test_bfs_reachable(self):
        """BFS goal tak raasta dhoondhe."""
        for seed in (1, 42, 999, 7, 13):
            with self.subTest(seed=seed):
                lv = build_from_seed(seed)
                st, gl = _find(lv, PLAYER), _find(lv, GOAL)
                self.assertTrue(reachability_ok(lv, st, gl),
                                f"seed {seed}: goal reachable nahi")

    def test_route_valid(self):
        """Route ke har step zameen par ho, hawa me nahi."""
        lv = build_from_seed(1)
        route = find_route(lv, _find(lv, PLAYER), _find(lv, GOAL))
        self.assertTrue(route)
        for (x, y) in route:
            self.assertTrue(0 <= x < lv.width)
            self.assertTrue(0 <= y < lv.height)

    def test_report_has_two_verdicts(self):
        """Report me BFS aur bot alag-alag hon — ek me mix na ho."""
        lv = build_from_seed(1)
        d = pt_describe(run(lv, seeds=(1, 2), max_frames=600))
        self.assertIn("bfs_reachable", d)
        self.assertIn("bot_completed", d)
        self.assertIsInstance(d["bfs_reachable"], bool)
        self.assertIsInstance(d["bot_completed"], bool)

    def test_bot_never_nan(self):
        """Bot kabhi NaN position na de."""
        lv = build_from_seed(1)
        r = run(lv, seeds=(1,), max_frames=400)
        self.assertIsInstance(r.avg_coverage, float)
        self.assertTrue(0.0 <= r.avg_coverage <= 1.0)

    def test_broken_level_detected(self):
        """Toota level (goal deewar ke peeche) pakda jaaye."""
        from gameforge.levelgen import Level
        # deewar chhat tak — 1 se 8 tak, koi raasta nahi
        rows = [
            ".....P......",
            "......#.....",
            "......#.....",
            "......#.....",
            "......#.....",
            "......#.....",
            "......#.....",
            "......#.....",
            "......#....G",
            "############",
            "############",
            "############",
        ]
        lv = Level(grid=rows, acts=[("ki", 0, 12)], pickups=0, enemies=0, seed=1)
        st, gl = _find(lv, PLAYER), _find(lv, GOAL)
        self.assertFalse(reachability_ok(lv, st, gl),
                         "toota level pass ho gaya — BFS andha hai")


def reachability_ok(lv, st, gl):
    if st is None or gl is None:
        return False
    return gl in reachable(lv, st)


class TestLevelInGeneratedCode(unittest.TestCase):
    def test_level_const_present(self):
        """Generated GDScript me ASLI level ho — flat list nahi."""
        with tempfile.TemporaryDirectory() as tmp:
            sp = dict(BASE); sp["genre"] = "puzzle"
            sp["project_id"] = "g-puzzle"
            d = Path(tmp) / "g"
            generate_project(validate_spec(sp), d)
            gd = (d / "Main.gd").read_text()
            self.assertIn("const LEVEL", gd)
            self.assertIn("_load_level", gd)
            self.assertIn("Kish", gd) or self.assertIn("4 act", gd)

    def test_no_tabs(self):
        """Generated GDScript me tab na ho (Godot indent error)."""
        with tempfile.TemporaryDirectory() as tmp:
            for gid in ("puzzle", "shooter", "racing", "strategy"):
                with self.subTest(genre=gid):
                    sp = dict(BASE); sp["genre"] = gid
                    sp["project_id"] = "g-" + gid
                    d = Path(tmp) / gid
                    generate_project(validate_spec(sp), d)
                    gd = (d / "Main.gd").read_text()
                    self.assertNotIn("\t", gd, f"{gid}: tab hai")


if __name__ == "__main__":
    unittest.main(verbosity=2)
