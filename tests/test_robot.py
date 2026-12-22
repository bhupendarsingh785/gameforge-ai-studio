"""test_robot.py — robot budget calculator."""
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tools"))

import robot_budget as rb


class TestDOF(unittest.TestCase):
    def test_total_matches_eveR2(self):
        """DOF sum = 59 — EveR-2 paper se verified."""
        self.assertEqual(rb.total_dof(), 59)

    def test_all_parts_present(self):
        """Saare hisse hain."""
        for p in ("face", "neck", "arm", "hand", "torso", "hip", "knee", "ankle"):
            self.assertIn(p, rb.DOF)

    def test_per_side_doubles(self):
        """per_side wale hisse do guna ginte hain."""
        arm = rb.DOF["arm"]
        self.assertTrue(arm.get("per_side"))
        self.assertEqual(arm["count"] * 2, 12)


class TestTorque(unittest.TestCase):
    def test_torque_formula(self):
        """Torque = mass × g × arm."""
        t = rb.joint_torque(10, 0.5)
        self.assertAlmostEqual(t, 10 * 9.81 * 0.5, places=6)

    def test_zero_mass(self):
        self.assertEqual(rb.joint_torque(0, 1.0), 0)

    def test_hip_strongest(self):
        """Hip sabse strong — pair poora uthana padta hai."""
        d = rb.design()
        j = {n: t for n, t, c in d["joints"]}
        self.assertGreater(j["hip"], j["shoulder"])
        self.assertGreater(j["hip"], j["knee"])
        self.assertGreater(j["hip"], j["ankle"])


class TestPower(unittest.TestCase):
    def test_power_formula(self):
        """Power = torque × speed / efficiency."""
        p = rb.power_w(10, 2, 0.7)
        self.assertAlmostEqual(p, 10 * 2 / 0.7, places=6)

    def test_efficiency_hurts(self):
        """Kam efficiency = zyada power."""
        self.assertGreater(rb.power_w(10, 2, 0.5), rb.power_w(10, 2, 0.9))

    def test_battery_life(self):
        """Life = capacity × (1-reserve) / power."""
        self.assertAlmostEqual(rb.battery_life(100, 500, 0.2), 4.0, places=6)

    def test_zero_power_infinite(self):
        """Zero power -> 0 se divide na ho."""
        self.assertEqual(rb.battery_life(0, 500), 0.0)


class TestDesign(unittest.TestCase):
    def test_default_design(self):
        d = rb.design()
        self.assertEqual(d["dof"], 59)
        self.assertEqual(d["height_cm"], 165)
        self.assertEqual(d["weight_kg"], 60)
        self.assertGreater(d["life_h"], 0)
        self.assertLess(d["life_h"], 24)

    def test_mass_fractions_sane(self):
        """Segment mass ~89% of weight — baaki internal (organs, blood).

        Fractions per-side hain: 2 arm + 2 leg milakar 0.89 nikalta hai.
        """
        d = rb.design(weight_kg=60)
        total = d["mass_total_kg"]     # dono taraf gina hua
        pct = total / 60 * 100
        self.assertGreater(pct, 85, f"{pct:.1f}% — bahut kam")
        self.assertLess(pct, 95, f"{pct:.1f}% — bahut zyada")

    def test_heavier_more_torque(self):
        """Bhaari robot -> zyada torque."""
        a = rb.design(weight_kg=50)
        b = rb.design(weight_kg=80)
        self.assertGreater(b["total_torque_nm"], a["total_torque_nm"])

    def test_taller_more_torque(self):
        """Lamba robot -> zyada torque (lamba arm)."""
        a = rb.design(height_cm=150)
        b = rb.design(height_cm=185)
        self.assertGreater(b["total_torque_nm"], a["total_torque_nm"])

    def test_all_finite(self):
        """Koi NaN/Inf nahi."""
        d = rb.design()
        for k in ("total_torque_nm", "walk_power_w", "life_h"):
            self.assertTrue(0 < d[k] < 1e9, k)
        for n, t, c in d["joints"]:
            self.assertTrue(0 <= t < 1e6, n)

    def test_extreme_inputs(self):
        """Nonsense input crash na kare."""
        for h, w in ((0, 0), (1000, 1000), (50, 5)):
            d = rb.design(h, w)
            self.assertGreaterEqual(d["dof"], 0)


if __name__ == "__main__":
    unittest.main(verbosity=2)
