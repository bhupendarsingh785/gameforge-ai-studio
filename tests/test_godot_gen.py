"""test_godot_gen.py — generated GDScript complete hai?

Godot install nahi hai, isliye asli import/build test nahi kar sakte.
Par generated code ki **structure** verify kar sakte hain: constants,
functions, no obvious syntax breakage.
"""
import json
import re
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from gameforge.spec import validate_spec
from gameforge.godot import generate_project, verify_generated_project

ROOT = Path(__file__).resolve().parent.parent


class TestGodotGeneration(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.spec = validate_spec(json.loads((ROOT / "examples" / "spec-2d.json").read_text()))
        cls.tmp = Path(tempfile.mkdtemp()) / "game"
        generate_project(cls.spec, cls.tmp)
        cls.gd = (cls.tmp / "Main.gd").read_text(encoding="utf-8")

    def test_files_exist(self):
        """Sab zaroori file bani."""
        for f in ("Main.gd", "Main.tscn", "project.godot", "gameforge.spec.json"):
            self.assertTrue((self.tmp / f).exists(), f)

    def test_static_clean(self):
        """Static verification me koi error nahi."""
        self.assertEqual(verify_generated_project(self.tmp), [])

    def test_project_godot_valid(self):
        """project.godot me zaroori section."""
        p = (self.tmp / "project.godot").read_text(encoding="utf-8")
        self.assertIn("config_version=5", p)
        self.assertIn("[application]", p)
        self.assertIn("run/main_scene=", p)

    def test_extends_node2d(self):
        """Main.gd Node2D extend karta hai (2D spec)."""
        self.assertTrue(self.gd.startswith("extends Node2D"))

    def test_game_feel_constants(self):
        """Game feel ke saare constant generated code me hain."""
        for c in ("COYOTE_TIME", "JUMP_BUFFER", "JUMP_CUT",
                  "APEX_HANG", "APEX_THRESHOLD"):
            self.assertIn(c, self.gd, f"{c} missing")

    def test_game_feel_logic(self):
        """Coyote/buffer/apex ki asli logic hai, sirf constant nahi."""
        self.assertIn("coyote_timer", self.gd)
        self.assertIn("buffer_timer", self.gd)
        self.assertIn("jump_held", self.gd)
        # asymmetric gravity
        self.assertRegex(self.gd, r"GRAVITY \* \(1\.7")
        # variable height cut
        self.assertIn("player_velocity.y *= JUMP_CUT", self.gd)

    def test_functions_present(self):
        """Zaroori functions hain."""
        for fn in ("_physics_process", "_draw", "_input", "_ready",
                   "is_on_ground", "_touch_axis"):
            self.assertRegex(self.gd, rf"func {fn}\(", f"{fn} missing")

    def test_coin_and_win(self):
        """Coin aur jeet ka logic hai."""
        self.assertIn("coin_positions", self.gd)
        self.assertIn("coins += 1", self.gd)
        self.assertIn("game_over", self.gd)

    def test_touch_support(self):
        """Phone par touch chalta hai."""
        self.assertIn("InputEventScreenTouch", self.gd)
        self.assertIn("touch_jump_queued", self.gd)

    def test_spec_embedded(self):
        """Spec project me embed hui — reproducibility."""
        sp = json.loads((self.tmp / "gameforge.spec.json").read_text())
        self.assertEqual(sp["project_id"], self.spec["project_id"])
        self.assertEqual(sp["seed"], self.spec["seed"])

    def test_3d_variant(self):
        """3D spec se 3D scene bane."""
        spec3 = validate_spec(json.loads((ROOT / "examples" / "spec-3d.json").read_text()))
        d = Path(tempfile.mkdtemp()) / "g3"
        generate_project(spec3, d)
        gd = (d / "Main.gd").read_text(encoding="utf-8")
        self.assertTrue(gd.startswith("extends Node3D"), gd.splitlines()[0])
        self.assertEqual(verify_generated_project(d), [])

    def test_no_python_leftover(self):
        """Generated GDScript me Python syntax ka leftover na ho."""
        # f-string braces, Python None/True, def/import
        self.assertNotIn("None", self.gd)
        self.assertNotIn("def ", self.gd)
        self.assertNotIn("import ", self.gd)
        self.assertNotRegex(self.gd, r"\{[a-z_]+\}")   # {var} leftover


if __name__ == "__main__":
    unittest.main(verbosity=2)
