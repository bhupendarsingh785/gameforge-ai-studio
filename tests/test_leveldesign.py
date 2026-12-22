"""test_leveldesign.py — Kishōtenketsu 4-act structure."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from gameforge.leveldesign import plan, check, describe, ascii_curve, ACTS
from gameforge.spec import validate_spec, GENRES
from gameforge.godot import generate_project
from gameforge.genres import get
from gameforge.gen2d import generate_generic

BASE = json.loads((ROOT / "examples" / "spec-2d.json").read_text())


class TestLevelPlan(unittest.TestCase):
    def test_four_acts(self):
        """4 act — ki, sho, ten, ketsu."""
        p = plan(1)
        self.assertEqual([b.act for b in p.beats], list(ACTS))

    def test_ki_is_safe(self):
        """Introduce me hazard 0 aur safe — research ka core rule."""
        for seed in (1, 7, 42, 999, 123456):
            with self.subTest(seed=seed):
                p = plan(seed)
                ki = p.beats[0]
                self.assertTrue(ki.safe, "ki safe nahi")
                self.assertEqual(ki.hazards, 0, "ki me hazard hai")

    def test_sawtooth(self):
        """Difficulty girke chadhe — sawtooth."""
        for seed in (1, 7, 42, 999):
            with self.subTest(seed=seed):
                p = plan(seed)
                self.assertTrue(p.is_sawtooth(), f"curve {p.curve()}")

    def test_ketsu_hardest(self):
        """Finale sabse mushkil."""
        for seed in (1, 42, 999):
            p = plan(seed)
            self.assertEqual(p.peak, p.beats[3].difficulty)

    def test_no_problems(self):
        """check() khaali — koi kami nahi."""
        for seed in range(50):
            with self.subTest(seed=seed):
                self.assertEqual(check(plan(seed)), [], f"seed {seed}")

    def test_deterministic(self):
        """Same seed = same plan."""
        self.assertEqual(plan(42).curve(), plan(42).curve())

    def test_different_seeds_differ(self):
        """Alag seed = alag plan (par shape same)."""
        a, b = plan(1), plan(2)
        self.assertNotEqual(a.curve(), b.curve())
        self.assertTrue(a.is_sawtooth() and b.is_sawtooth())

    def test_intensity(self):
        """Intensity badhane se mushkil."""
        easy, hard = plan(1, 0.5), plan(1, 1.5)
        self.assertLess(easy.peak, hard.peak)
        self.assertEqual(check(easy), [])
        self.assertEqual(check(hard), [])

    def test_bad_intensity_clamped(self):
        """Nonsense intensity crash na kare."""
        for v in (0, -5, None, "x", 1e9):
            with self.subTest(v=v):
                p = plan(1, v)
                self.assertEqual(check(p), [])

    def test_describe_json(self):
        """describe() JSON-safe."""
        json.dumps(describe(plan(1)))

    def test_ascii_curve(self):
        """ascii_curve 4 line deta hai."""
        out = ascii_curve(plan(1))
        self.assertEqual(len(out.splitlines()), 4)
        self.assertIn("ki", out)
        self.assertIn("ketsu", out)


class TestGenreExpansion(unittest.TestCase):
    def test_twelve_genres(self):
        """12 genre — 6 se badhaya."""
        self.assertEqual(len(GENRES), 12)

    def test_all_generate_clean(self):
        """Har genre bane aur static error 0."""
        with tempfile.TemporaryDirectory() as tmp:
            for gid in sorted(GENRES):
                with self.subTest(genre=gid):
                    sp = dict(BASE); sp["genre"] = gid
                    sp["project_id"] = "g-" + gid.replace("_", "-")
                    spec = validate_spec(sp)
                    d = Path(tmp) / gid
                    generate_project(spec, d)
                    from gameforge.godot import verify_generated_project
                    self.assertEqual(verify_generated_project(d), [])

    def test_no_python_leak(self):
        """Generic generator me Python True/False leak na ho."""
        sp = dict(BASE); sp["genre"] = "puzzle"
        sp["project_id"] = "g-puzzle"
        spec = validate_spec(sp)
        code = generate_generic(spec, get("puzzle"))
        for bad in (" True", " False", "None", "def ", "import "):
            self.assertNotIn(bad, code, f"Python leak: {bad}")

    def test_no_native_shadow(self):
        """Node2D ke native naam shadow na hon (position, scale, rotation)."""
        for gid in ("puzzle", "shooter", "racing", "strategy", "tower_defense", "card"):
            with self.subTest(genre=gid):
                sp = dict(BASE); sp["genre"] = gid
                sp["project_id"] = "g-" + gid.replace("_", "-")
                code = generate_generic(validate_spec(sp), get(gid))
                for native in ("var position", "var scale", "var rotation",
                               "var visible", "var modulate"):
                    self.assertNotIn(native, code, f"{gid}: native shadow {native}")

    def test_gravity_matches_genre(self):
        """Gravity wale genre me GRAVITY, baaki me nahi."""
        for gid in sorted(GENRES):
            with self.subTest(genre=gid):
                sp = dict(BASE); sp["genre"] = gid
                sp["project_id"] = "g-" + gid.replace("_", "-")
                g = get(gid)
                if gid in ("platformer", "adventure", "prototype", "runner"):
                    continue      # purane dedicated generator
                code = generate_generic(validate_spec(sp), g)
                if g.gravity:
                    self.assertIn("GRAVITY", code)
                else:
                    self.assertNotIn("const GRAVITY", code)


class TestDesignCritic(unittest.TestCase):
    def test_design_critic_present(self):
        """9 critic — design joda."""
        from gameforge.critics import CRITICS
        self.assertEqual(len(CRITICS), 9)
        self.assertIn("design", [c.__name__ for c in CRITICS])

    def test_design_scores_all_genres(self):
        """Har genre design critic pass kare."""
        from gameforge.critics import design
        with tempfile.TemporaryDirectory() as tmp:
            for gid in sorted(GENRES):
                with self.subTest(genre=gid):
                    sp = dict(BASE); sp["genre"] = gid
                    sp["project_id"] = "g-" + gid.replace("_", "-")
                    spec = validate_spec(sp)
                    d = Path(tmp) / gid
                    generate_project(spec, d)
                    art = {"script": (d / "Main.gd").read_text(),
                           "readme": (d / "README.md").read_text()}
                    v = design(spec, art)
                    self.assertGreaterEqual(v.score, 6, v.reason)


if __name__ == "__main__":
    unittest.main(verbosity=2)
