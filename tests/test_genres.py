"""test_genres.py — genre engine aur critic ensemble."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from gameforge.spec import validate_spec
from gameforge.godot import generate_project, verify_generated_project
from gameforge.genres import GENRES, get, all_ids, describe
from gameforge.critics import CRITICS, review

BASE = json.loads((ROOT / "examples" / "spec-2d.json").read_text())


def make(genre_id, tmp):
    sp = dict(BASE)
    sp["genre"] = genre_id
    sp["project_id"] = "g-" + genre_id.replace("_", "-")
    spec = validate_spec(sp)
    d = Path(tmp) / genre_id
    generate_project(spec, d)
    art = {"script": (d / "Main.gd").read_text(encoding="utf-8"),
           "readme": (d / "README.md").read_text(encoding="utf-8")}
    return spec, d, art


class TestGenreRegistry(unittest.TestCase):
    def test_all_genres_present(self):
        """Spec ke saare genre registry me hain."""
        from gameforge.spec import GENRES as SPEC_GENRES
        self.assertEqual(set(SPEC_GENRES), set(all_ids()))

    def test_genre_fields_valid(self):
        """Har genre ke field valid hain."""
        for g in GENRES.values():
            self.assertIn(g.goal, ("collect_all", "reach_exit", "survive", "score", "none"))
            self.assertIn(g.hazard, ("enemy", "pit", "timer", "none"))
            self.assertIn(g.camera, ("follow", "scroll", "fixed"))
            self.assertTrue(g.axes)
            self.assertTrue(set(g.axes) <= {"x", "y"})

    def test_unknown_genre_falls_back(self):
        """Anjaan genre -> prototype (crash nahi)."""
        self.assertEqual(get("nonsense").id, "prototype")

    def test_describe(self):
        """describe() JSON-safe dict deta hai."""
        d = describe("runner")
        self.assertEqual(d["id"], "runner")
        self.assertTrue(d["auto_run"])
        json.dumps(d)          # serialisable


class TestGenreGeneration(unittest.TestCase):
    def test_every_genre_generates(self):
        """Har genre ka project bane aur 0 static error."""
        with tempfile.TemporaryDirectory() as tmp:
            for gid in all_ids():
                with self.subTest(genre=gid):
                    spec, d, art = make(gid, tmp)
                    self.assertEqual(verify_generated_project(d), [],
                                     f"{gid} me static error")

    def test_genre_changes_code(self):
        """Genre badalne se CODE badalna chahiye — sirf naam nahi."""
        with tempfile.TemporaryDirectory() as tmp:
            _, _, a = make("platformer", tmp)
            _, _, b = make("top_down", tmp)
            _, _, c = make("runner", tmp)
            self.assertNotEqual(a["script"], b["script"])
            self.assertNotEqual(a["script"], c["script"])
            self.assertNotEqual(b["script"], c["script"])

    def test_top_down_has_no_gravity(self):
        """Top-down me gravity nahi honi chahiye."""
        with tempfile.TemporaryDirectory() as tmp:
            _, _, art = make("top_down", tmp)
            self.assertNotIn("GRAVITY", art["script"])
            self.assertIn("keys_collected", art["script"])
            self.assertIn("Input.get_vector", art["script"])

    def test_runner_auto_runs(self):
        """Runner me khud chalna chahiye, jump hi input."""
        with tempfile.TemporaryDirectory() as tmp:
            _, _, art = make("runner", tmp)
            self.assertIn("distance += speed", art["script"])
            self.assertIn("obstacles", art["script"])
            self.assertIn("COYOTE_TIME", art["script"])

    def test_platformer_has_jump(self):
        """Platformer me jump + coin."""
        with tempfile.TemporaryDirectory() as tmp:
            _, _, art = make("platformer", tmp)
            self.assertIn("JUMP_VELOCITY", art["script"])
            self.assertIn("coin_positions", art["script"])


class TestCritics(unittest.TestCase):
    def test_9_critics(self):
        """9 critic — 9 alag lens (design baad me joda)."""
        self.assertEqual(len(CRITICS), 9)

    def test_review_shape(self):
        """review() poora result deta hai."""
        with tempfile.TemporaryDirectory() as tmp:
            spec, _, art = make("platformer", tmp)
            r = review(spec, art)
            self.assertEqual(len(r["verdicts"]), 9)
            self.assertIn(r["grade"], "ABCDF")
            self.assertTrue(0 <= r["pct"] <= 100)
            self.assertIsInstance(r["blockers"], list)

    def test_every_genre_scores_well(self):
        """Har genre B ya usse upar — koi blocker nahi."""
        with tempfile.TemporaryDirectory() as tmp:
            for gid in all_ids():
                with self.subTest(genre=gid):
                    spec, _, art = make(gid, tmp)
                    r = review(spec, art)
                    self.assertGreaterEqual(r["pct"], 70, f"{gid}: {r['pct']}%")
                    self.assertEqual(r["blockers"], [],
                                     f"{gid} blockers: " +
                                     "; ".join(f"{b.critic}={b.score}" for b in r["blockers"]))

    def test_critic_catches_broken_game(self):
        """Critic ko toota game pakadna chahiye — warna bekaar."""
        spec = validate_spec(dict(BASE))
        broken = {"script": "extends Node2D\n", "readme": "AAA production-ready complete game"}
        r = review(spec, broken)
        self.assertFalse(r["ok"], "toota game pass ho gaya")
        self.assertGreater(len(r["blockers"]), 0)
        names = [b.critic for b in r["blockers"]]
        self.assertIn("scope", names, "jhootha dawa nahi pakda")

    def test_critic_crash_does_not_kill_review(self):
        """Ek critic crash ho to review chalta rahe."""
        spec = validate_spec(dict(BASE))
        art = {"script": None, "readme": ""}      # critic crash karega
        r = review(spec, art)
        self.assertEqual(len(r["verdicts"]), 9)   # sab 8 phir bhi


if __name__ == "__main__":
    unittest.main(verbosity=2)
