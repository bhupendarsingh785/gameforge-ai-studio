"""test_godot_runtime.py — ASLI Godot me project import + run.

Godot binary mile to chalta hai, warna **skip** (fail nahi — kyunki binary
repo me nahi hai, 63 MB ka hai).

Godot dhoondhne ke kram:
  1. GAMEFORGE_GODOT env var
  2. PATH me `godot`
  3. /scratch/work/godot/Godot_v*_linux.x86_64
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from gameforge.spec import validate_spec
from gameforge.godot import generate_project


def find_godot():
    v = os.environ.get("GAMEFORGE_GODOT")
    if v and Path(v).exists():
        return v
    w = shutil.which("godot")
    if w:
        return w
    for pat in ("/scratch/work/godot/Godot_v*_linux.x86_64",
                "/opt/godot/godot", str(Path.home() / "godot")):
        hits = sorted(Path("/").glob(pat.lstrip("/"))) if "*" in pat else []
        for h in hits:
            if h.exists():
                return str(h)
        p = Path(pat)
        if "*" not in pat and p.exists():
            return str(p)
    return None


GODOT = find_godot()


def run_godot(args, cwd, timeout=180):
    env = dict(os.environ)
    env["GODOT_SILENCE_ROOT_WARNING"] = "1"
    return subprocess.run([GODOT] + args, cwd=cwd, capture_output=True,
                          text=True, timeout=timeout, env=env)


@unittest.skipUnless(GODOT, "Godot binary nahi mila — runtime test skip")
class TestGodotRuntime(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp())
        cls.spec2d = validate_spec(json.loads((ROOT / "examples" / "spec-2d.json").read_text()))
        cls.dir2d = cls.tmp / "g2d"
        generate_project(cls.spec2d, cls.dir2d)

    def test_version(self):
        """Godot binary chalta hai."""
        r = run_godot(["--version"], self.tmp, timeout=60)
        self.assertEqual(r.returncode, 0)
        self.assertIn("4.", r.stdout)

    def test_import_clean(self):
        """Project import hota hai — koi ERROR nahi."""
        r = run_godot(["--headless", "--quit", "--path", str(self.dir2d)], self.dir2d)
        out = (r.stdout or "") + (r.stderr or "")
        self.assertEqual(r.returncode, 0, out[-300:])
        # SCRIPT ERROR / Parse Error / ERROR: (root warning chhod kar)
        bad = [ln for ln in out.splitlines()
               if ("SCRIPT ERROR" in ln or "Parse Error" in ln
                   or ln.startswith("ERROR:"))
               and "root" not in ln.lower()]
        self.assertEqual(bad, [], "Godot errors: " + "\n".join(bad[:5]))

    def test_runs_frames(self):
        """Game 120 frame chalta hai bina crash."""
        r = run_godot(["--headless", "--quit-after", "120", "--path", str(self.dir2d)],
                      self.dir2d, timeout=180)
        out = (r.stdout or "") + (r.stderr or "")
        self.assertEqual(r.returncode, 0, out[-300:])
        self.assertNotIn("SCRIPT ERROR", out)
        self.assertNotIn("Cannot open file", out)

    def test_3d_import_clean(self):
        """3D project bhi import hota hai."""
        spec3 = validate_spec(json.loads((ROOT / "examples" / "spec-3d.json").read_text()))
        d3 = self.tmp / "g3d"
        generate_project(spec3, d3)
        r = run_godot(["--headless", "--quit", "--path", str(d3)], d3)
        out = (r.stdout or "") + (r.stderr or "")
        self.assertEqual(r.returncode, 0, out[-300:])
        bad = [ln for ln in out.splitlines()
               if ("SCRIPT ERROR" in ln or "Parse Error" in ln) ]
        self.assertEqual(bad, [], "Godot errors: " + "\n".join(bad[:5]))

    def test_3d_runs_frames(self):
        """3D scene bhi chalta hai."""
        spec3 = validate_spec(json.loads((ROOT / "examples" / "spec-3d.json").read_text()))
        d3 = self.tmp / "g3d_run"          # alag dir — dobara generate na ho
        generate_project(spec3, d3)
        r = run_godot(["--headless", "--quit-after", "60", "--path", str(d3)], d3)
        out = (r.stdout or "") + (r.stderr or "")
        self.assertEqual(r.returncode, 0, out[-300:])
        self.assertNotIn("SCRIPT ERROR", out)


if __name__ == "__main__":
    if not GODOT:
        print("Godot nahi mila — runtime test skip (yeh FAIL nahi hai)")
    unittest.main(verbosity=2)
