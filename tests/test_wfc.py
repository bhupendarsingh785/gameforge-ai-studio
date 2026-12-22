"""test_wfc.py — Wave Function Collapse + utility AI."""
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from gameforge.wfc import (Wave, Tile, TILES, generate, check,
                           Contradiction, _rng)
from gameforge.levelgen import build_wfc, build_from_seed, check as lv_check


class TestWFC(unittest.TestCase):
    def test_generates(self):
        """WFC level banata hai."""
        for seed in range(1, 6):
            with self.subTest(seed=seed):
                g = generate(40, 10, seed)
                self.assertEqual(len(g), 10)
                self.assertTrue(all(len(r) == 40 for r in g))

    def test_valid_level(self):
        """Har generated level valid ho."""
        for seed in range(1, 8):
            with self.subTest(seed=seed):
                self.assertEqual(check(generate(40, 10, seed)), [])

    def test_one_player_one_goal(self):
        """Theek ek player aur ek goal — WFC weight se kai bana deta tha."""
        for seed in range(1, 8):
            g = generate(40, 10, seed)
            j = "".join(g)
            self.assertEqual(j.count("P"), 1, f"seed {seed}")
            self.assertEqual(j.count("G"), 1, f"seed {seed}")

    def test_no_undecided(self):
        """Koi cell '?' na bache."""
        for seed in range(1, 6):
            self.assertNotIn("?", "".join(generate(40, 10, seed)))

    def test_floor_solid(self):
        """Zameen solid ho."""
        g = generate(40, 10, 1)
        self.assertTrue(all(ch == "#" for ch in g[-1]))

    def test_deterministic(self):
        """Same seed = same level."""
        self.assertEqual(generate(40, 10, 7), generate(40, 10, 7))

    def test_different_seeds(self):
        """Alag seed = alag level."""
        self.assertNotEqual(generate(40, 10, 1), generate(40, 10, 2))

    def test_entropy_ordering(self):
        """Kam options = kam entropy. Decided cell skip hota hai (1e9)."""
        w = Wave(4, 4)
        w.data[0][0] = {"air"}                      # decided
        w.data[1][1] = {"air", "ground"}            # 2 option
        w.data[2][2] = {"air", "ground", "pickup", "enemy"}   # 4 option
        self.assertGreaterEqual(w.entropy(0, 0), 1e8)   # skip sentinel
        self.assertLess(w.entropy(1, 1), w.entropy(2, 2))
        self.assertGreater(w.entropy(1, 1), 0)

    def test_contradiction_raised(self):
        """Namumkin constraint par Contradiction aaye."""
        w = Wave(3, 3)
        for y in range(3):
            for x in range(3):
                w.data[y][x] = {"ground"}
        w.data[1][1] = {"goal"}       # goal ke upar air chahiye, par sab ground
        with self.assertRaises(Contradiction):
            w.propagate(1, 1)

    def test_adjacency_symmetric(self):
        """Adjacency rules symmetric hon — air.right me sab ho."""
        self.assertIn("player", TILES["air"].right)
        self.assertIn("goal", TILES["air"].right)
        self.assertIn("ground", TILES["air"].right)


class TestWFCLevel(unittest.TestCase):
    def test_build_wfc_valid(self):
        """build_wfc se valid Level bane."""
        for seed in range(1, 6):
            with self.subTest(seed=seed):
                lv = build_wfc(seed)
                self.assertEqual(lv_check(lv), [])

    def test_build_wfc_has_acts(self):
        """4 act spans hon."""
        lv = build_wfc(1)
        self.assertEqual([a[0] for a in lv.acts], ["ki", "sho", "ten", "ketsu"])

    def test_both_generators_agree_on_validity(self):
        """Hand-coded aur WFC dono valid levels dein."""
        for seed in range(1, 6):
            with self.subTest(seed=seed):
                self.assertEqual(lv_check(build_from_seed(seed)), [])
                self.assertEqual(lv_check(build_wfc(seed)), [])


if __name__ == "__main__":
    unittest.main(verbosity=2)
