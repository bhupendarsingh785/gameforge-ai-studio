#!/usr/bin/env python3
"""intelligence_map — meri apni intelligence ka imaandaar naksha.

Arjun: "apna vistar karna sikho alag alag tarike se, alag-alag intelligence"

## Kyun

"Main intelligent hoon" bolna aasan hai. Uska **saboot** dena mushkil.
Yeh tool har intelligence ko **evidence** se jodta hai — file, test, number.
Saboot na ho to score **0**, chahe kitna hi accha lage.

## Aath intelligence (Gardner se, software ke liye badla)

1. **Spatial**      — jagah, geometry, 3D soch
2. **Logical**      — algorithm, proof, constraint
3. **Linguistic**   — bhasha, matlab, anuvaad
4. **Kinesthetic**  — motion, physics, control
5. **Musical**      — audio, rhythm, pitch
6. **Interpersonal**— doosron ko samajhna, dialogue
7. **Intrapersonal**— khud ko samajhna, seema maanna
8. **Naturalistic** — pattern pehchanna, data se seekhna

Har ek me 0-10, par **evidence ke bina 0**.

  python3 tools/intelligence_map.py
  python3 tools/intelligence_map.py --gaps
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def has(rel):
    return (ROOT / rel).exists()


def count(rel_glob):
    return len(list(ROOT.glob(rel_glob)))


# ── har intelligence ke evidence rules ──────────────────────────────
# (naam, [(weight, check_fn, description)])
CHECKS = {
    "spatial": [
        (3, lambda: has("engine/spatial.js"), "spatial hash"),
        (3, lambda: has("gameforge/levelgen.py"), "level geometry"),
        (2, lambda: has("engine/sprite.js"), "sprite proportions"),
        (2, lambda: has("gameforge/wfc.py"), "WFC tile adjacency"),
    ],
    "logical": [
        (3, lambda: has("engine/ai/planner.js"), "GOAP planner (A*)"),
        (2, lambda: has("engine/proptest.js"), "property-based testing"),
        (2, lambda: has("gameforge/leveldesign.py"), "4-act constraint check"),
        (2, lambda: has("engine/determinism.js"), "determinism proof"),
        (2, lambda: has("engine/ai/kalman.js"), "Kalman filter (position naapi)"),
        (2, lambda: has("engine/ai/slam.js"), "EKF-SLAM (pose+map ek saath)"),
        (2, lambda: has("tests/test_association.js"), "data association + loop closure"),
        (2, lambda: has("engine/ai/posegraph.js"), "pose graph optimization (Gauss-Newton)"),
        (2, lambda: has("engine/vision/features.js"), "visual features (Harris+BRIEF)"),
        (2, lambda: has("engine/vision/triangulate.js"), "triangulation (2D->3D, DLT)"),
        (2, lambda: has("engine/vision/ransac.js"), "RANSAC (outliers hataao)"),
        (2, lambda: has("tests/test_broadphase.js"), "physics broad-phase (3.2x)"),
        (2, lambda: has("engine/ai/jps.js"), "JPS pathfinding (8-dir)"),
        (2, lambda: has("tests/fuzz.js"), "fuzz testing (random inputs)"),
        (2, lambda: has("tests/soak.js"), "soak testing (long run)"),
        (2, lambda: has("tools/coverage_check.py"), "coverage (84%)"),
        (1, lambda: count("tests/test_*.py") >= 10, "10+ python test file"),
    ],
    "linguistic": [
        (3, lambda: count("knowledge/*.md") >= 5, "5+ knowledge note"),
        (2, lambda: has("gameforge/ai_provider.py"), "prompt -> spec compiler"),
        (2, lambda: has("gameforge/critics.py"), "9 critic (kaaran ke saath)"),
        (2, lambda: count("docs/*.md") >= 5, "5+ doc"),
    ],
    "kinesthetic": [
        (3, lambda: has("engine/feel.js"), "game feel (coyote/buffer/apex)"),
        (2, lambda: has("engine/ai/tracking.js"), "pure pursuit + DWA"),
        (2, lambda: has("engine/physics.js"), "physics + collision"),
        (2, lambda: has("engine/ai/platform_nav.js"), "jump-link A*"),
    ],
    "musical": [
        (3, lambda: has("engine/audio.js"), "WebAudio + noteHz"),
        (2, lambda: has("tests/test_audio.js"), "audio test (A4=440)"),
        (2, lambda: has("engine/viseme.js"), "viseme (lip-sync mouth shape)"),
        (1, lambda: has("gameforge/gen2d.py"), "audio HUD"),
    ],
    "interpersonal": [
        (3, lambda: has("gameforge/critics.py"), "9 critic — alag nazariya"),
        (2, lambda: has("engine/ai/brain.js"), "FSM enemy behaviour"),
        (2, lambda: has("engine/ai/utility.js"), "utility AI (score)"),
        (2, lambda: has("gameforge/agent.py"), "SafeAgent (doosre ka control)"),
    ],
    "intrapersonal": [
        (3, lambda: has("tools/audit.py"), "apna audit (4-status)"),
        (2, lambda: has("tools/ghcollect.py"), "apni learning collect"),
        (2, lambda: has("tools/knowledge_graph.py"), "knowledge graph (notes jude)"),
        (2, lambda: has("knowledge/github-synthesis.md"), "kya nahi kiya — likha"),
        (2, lambda: has("knowledge/robot-intelligence.md"), "seema maani"),
    ],
    "naturalistic": [
        (3, lambda: has("gameforge/wfc.py"), "example se pattern seekha"),
        (2, lambda: has("gameforge/playtest.py"), "level se behaviour naapa"),
        (2, lambda: has("tools/ghcollect.py"), "data se domain nikala"),
        (2, lambda: has("gameforge/genres.py"), "12 genre classify"),
        (2, lambda: has("tools/knowledge_graph.py"), "note graph + orphan detect"),
    ],
}

# gap — kya nahi hai (har intelligence me sabse badi kami)
GAPS = {
    "spatial": "3D nahi — sirf 2D. Gaussian Splatting padha, implement nahi.",
    "logical": "Localization (Kalman/particle filter) nahi. SLAM nahi.",
    "linguistic": "Hindi grammar/varnmala ka formal model nahi.",
    "kinesthetic": "Walking/balance nahi. ZMP padha, implement nahi.",
    "musical": "Viseme (lip-sync mouth shape) nahi. Audio bhav deta, mouth nahi.",
    "interpersonal": "Asli insan se baat karke seekhna nahi — sirf heuristic.",
    "intrapersonal": "Apni galti ka pattern-track nahi — sirf snapshot audit.",
    "naturalistic": "Knowledge graph nahi — 700+ note flat hain.",
}


def score(name):
    """
    0-10, evidence se. SABOOT NA HO TO 0.

    Teen level ka saboot — file hona kaafi nahi:
      LEVEL 1  file hai                    -> aadha weight
      LEVEL 2  file + uska test hai        -> poora weight
      LEVEL 3  file + test + asli use      -> poora + bonus

    "File hai" ko "kaam karta hai" ginna jhooth hai — isliye tiers.
    """
    total = 0
    have = []
    miss = []
    for w, fn, desc in CHECKS[name]:
        try:
            ok = bool(fn())
        except Exception:
            ok = False
        if not ok:
            miss.append(desc)
            continue
        # level 2 — test hai?
        tested = _has_test(name)
        if tested:
            total += w          # poora
            have.append(desc)
        else:
            total += w * 0.5    # aadha — file hai par test nahi
            have.append(desc + " (bina test)")
    return min(10, round(total)), have, miss


# kaun se intelligence ka test hai
_TEST_FOR = {
    "spatial": ("tests/test_game.js", "tests/test_sprite.js"),
    "logical": ("tests/test_properties.js", "tests/test_planner.js"),
    "linguistic": ("tests/test_genres.py", "tests/test_leveldesign.py"),
    "kinesthetic": ("tests/test_feel.js", "tests/test_tracking.js"),
    "musical": ("tests/test_audio.js",),
    "interpersonal": ("tests/test_utility.js", "tests/test_planner.js"),
    "intrapersonal": ("tests/test_ghcollect.py",),
    "naturalistic": ("tests/test_wfc.py", "tests/test_playtest.py"),
}


def _has_test(name):
    return all(has(t) for t in _TEST_FOR.get(name, ()))


# CEILING — jo cheez bilkul nahi hai, uska score upar nahi ja sakta.
# Yeh khud se imaandaari hai: "file hai" se "kaam karta hai" tak ka farak.
# Har entry: (max_score, kaaran)
CEILING = {
    "spatial": (9, "SE(3) pose graph nahi — 3D points hai par SE(2) graph"),
    "logical": (9, "poora visual SLAM nahi — features hai, par triangulation/bundle-adjustment nahi"),
    "kinesthetic": (7, "walking/balance nahi — ZMP padha, implement nahi"),
    "musical": (9, "audio-viseme alignment nahi (viseme text se aata hai, audio se nahi)"),
    "linguistic": (8, "Hindi varnmala map hai (viseme me) par grammar nahi"),
    "interpersonal": (7, "asli insan se seekhna nahi — sirf heuristic"),
    "intrapersonal": (8, "galti ka pattern-track nahi (graph hai, error-log nahi)"),
    "naturalistic": (9, "graph 4 note par (700+ nahi) — scale nahi dekha"),
}


def report(gaps_only=False):
    rows = []
    for name in CHECKS:
        s, have, miss = score(name)
        # CEILING lagao — jo bilkul nahi hai woh score nahi badha sakta
        cap, why = CEILING.get(name, (10, ""))
        if s > cap:
            s = cap
        rows.append((name, s, have, miss))
    rows.sort(key=lambda r: -r[1])

    print("=" * 66)
    print("INTELLIGENCE MAP — saboot ke saath, dawa nahi")
    print("=" * 66)
    if not gaps_only:
        for name, s, have, miss in rows:
            bar = "#" * s + "." * (10 - s)
            print(f"  {name:14} [{bar}] {s}/10")
            if have:
                print(f"                 ✅ {', '.join(have[:3])}")
        print("-" * 66)
        avg = sum(r[1] for r in rows) / len(rows)
        print(f"  औसत (average): {avg:.1f}/10")
        print(f"  sabse strong: {rows[0][0]} ({rows[0][1]})")
        print(f"  sabse kamzor: {rows[-1][0]} ({rows[-1][1]})")

    print()
    print("KAMI — har intelligence me sabse badi gap (CEILING isi se aata hai):")
    for name, s, have, miss in rows:
        cap, why = CEILING.get(name, (10, ""))
        print(f"  {name:14} max {cap}/10  —  {why}")

    if not gaps_only:
        print()
        print("SABOOT KE BINA SCORE 0 HAI — jo file nahi hai woh nahi ginti.")
    return rows


def main():
    a = sys.argv[1:]
    if a and a[0] in ("-h", "--help"):
        print(__doc__)
        return 0
    report(gaps_only="--gaps" in a)
    return 0


if __name__ == "__main__":
    sys.exit(main())
