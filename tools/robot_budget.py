#!/usr/bin/env python3
"""robot_budget — humanoid robot ka DOF, torque, power budget nikalo.

Arjun: "ek robot ko kya-kya chahiye, khud research karo"

## Research base

EveR-2 (KITECH 2008): 59 DOF, 165 cm, 60 kg
ERICA (ERATO 2016): 44 DOF (19 controllable), pneumatic
Yui (arXiv 2312.06310): 28 actuation points, wire-driven

## Kya nikaltа hai

- DOF ka hisaab (kaun sa hissa kitna)
- Har joint ka torque (mass × arm)
- Total power (torque × speed)
- Battery life
- Heat

  python3 tools/robot_budget.py                 # default female humanoid
  python3 tools/robot_budget.py --height 165 --weight 60
"""
import sys

G = 9.81

# ── DOF template — EveR-2 se (verified: sum = 59) ────────────────────
DOF = {
    "face":   {"count": 22, "note": "eyes 6, lids 4, brows 4, mouth 4, jaw 1, tongue 1"},
    "neck":   {"count": 3,  "note": "yaw, pitch, roll"},
    "arm":    {"count": 6,  "per_side": True, "note": "shoulder 3, elbow 1, wrist 2"},
    "hand":   {"count": 4,  "per_side": True, "note": "thumb 2, fingers 2 (middle+ring saath)"},
    "torso":  {"count": 2,  "note": "waist yaw, waist pitch"},
    "hip":    {"count": 3,  "per_side": True, "note": "3-axis"},
    "knee":   {"count": 1,  "per_side": True, "note": "hinge"},
    "ankle":  {"count": 2,  "per_side": True, "note": "pitch, roll"},
}


def total_dof():
    n = 0
    for k, v in DOF.items():
        n += v["count"] * (2 if v.get("per_side") else 1)
    return n


def joint_torque(mass_kg, arm_m):
    """Static holding torque — mass × g × arm. Nm."""
    return mass_kg * G * arm_m


def power_w(torque_nm, speed_rad_s, efficiency=0.7):
    """Mechanical power / efficiency."""
    return torque_nm * speed_rad_s / efficiency


def battery_life(power_w, capacity_wh, reserve=0.2):
    """Ghante — 20% reserve chhod kar."""
    if power_w <= 0:
        return 0.0
    return capacity_wh * (1 - reserve) / power_w


def design(height_cm=165, weight_kg=60, capacity_wh=500):
    """Poora budget."""
    # Segment mass fractions — standard anthropometry, PER SIDE.
    # Do arm + do pair milakar ~89% nikalta hai; baaki 11% internal
    # (organs, blood, skeleton ka bacha hissa) — woh segment mass me nahi.
    frac = {"head": 0.08, "torso": 0.35, "arm": 0.05, "leg": 0.16,
            "hand": 0.006, "foot": 0.014}
    m = {k: weight_kg * v for k, v in frac.items()}
    # segment lengths (fraction of height)
    h = height_cm / 100.0
    L = {"arm": 0.44 * h, "leg": 0.53 * h, "torso": 0.30 * h}

    rows = []
    # har joint ka torque — segment ka aadha mass, aadha arm
    rows.append(("shoulder", joint_torque(m["arm"], L["arm"] * 0.5), 2))
    rows.append(("elbow", joint_torque(m["arm"] * 0.4, L["arm"] * 0.25), 2))
    rows.append(("hip", joint_torque(m["leg"], L["leg"] * 0.5), 2))
    rows.append(("knee", joint_torque(m["leg"] * 0.6, L["leg"] * 0.3), 2))
    rows.append(("ankle", joint_torque(m["leg"] * 0.2, L["leg"] * 0.15), 2))
    rows.append(("waist", joint_torque(m["torso"] * 0.5, L["torso"] * 0.3), 1))
    rows.append(("neck", joint_torque(m["head"], 0.05), 3))
    rows.append(("face", 0.05, 22))          # chhote motor, ~0.05 Nm

    total_torque = sum(t * n for _, t, n in rows)
    # typical walking speed 1.1 m/s -> joint speed ~2 rad/s
    total_power = sum(power_w(t, 2.0) * n * 0.05 for _, t, n in rows)
    idle_power = 40.0                        # compute + sensors
    peak_power = total_power + idle_power

    return {
        "height_cm": height_cm, "weight_kg": weight_kg,
        "dof": total_dof(),
        "joints": [(n, round(t, 2), c) for n, t, c in rows],
        "total_torque_nm": round(total_torque, 1),
        "walk_power_w": round(peak_power, 0),
        "battery_wh": capacity_wh,
        "life_h": round(battery_life(peak_power, capacity_wh), 2),
        # per-segment (ek taraf). Do taraf ka total alag se.
        "mass": {k: round(v, 2) for k, v in m.items()},
        "mass_total_kg": round(sum(
            v * (2 if k in ("arm", "leg", "hand", "foot") else 1)
            for k, v in m.items()), 2),
        "lengths_m": {k: round(v, 3) for k, v in L.items()},
    }


def main():
    a = sys.argv[1:]
    if a and a[0] in ("-h", "--help"):
        print(__doc__)
        return 0
    h, w = 165, 60
    if "--height" in a:
        h = float(a[a.index("--height") + 1])
    if "--weight" in a:
        w = float(a[a.index("--weight") + 1])

    d = design(h, w)
    print("=" * 58)
    print(f"ROBOT BUDGET — {d['height_cm']} cm, {d['weight_kg']} kg")
    print("=" * 58)
    print(f"  DOF: {d['dof']}  (EveR-2 = 59, verified)")
    print()
    print("  joint          torque   count")
    print("  " + "-" * 40)
    for n, t, c in d["joints"]:
        print(f"  {n:12} {t:7.2f} Nm  ×{c}")
    print()
    print(f"  total torque:  {d['total_torque_nm']} Nm")
    print(f"  walk power:    {d['walk_power_w']} W")
    print(f"  battery:       {d['battery_wh']} Wh")
    print(f"  life:          {d['life_h']} h")
    print()
    print("  segment mass (kg):", d["mass"])
    print("  segment len  (m): ", d["lengths_m"])
    return 0


if __name__ == "__main__":
    sys.exit(main())
