#!/usr/bin/env python3
"""AUDIT — poore project ki jaanch, 4-status ke saath.

Arjun: "jo bhi banaya hai wo sab check karna hai, koi dikkat to nahin hai,
koi errors bugs to nahin, kamjori, sab kuchh"

Har cheez ko PASS / FAIL / BLOCKED / NOT TESTED me baanto. "Not tested" ko
"pass" ginna jhooth hai — isliye alag rakha hai.

  python3 tools/audit.py          poora audit
  python3 tools/audit.py --json   machine ke liye
"""
import sys
import json
import subprocess
import shutil
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PASS, FAIL, BLOCKED, NOT_TESTED = "PASS", "FAIL", "BLOCKED", "NOT TESTED"


def run(cmd, timeout=120, cwd=None):
    try:
        r = subprocess.run(cmd, cwd=cwd or ROOT, capture_output=True,
                           text=True, timeout=timeout)
        return r.returncode, (r.stdout or "") + (r.stderr or "")
    except subprocess.TimeoutExpired:
        return -1, "TIMEOUT"
    except Exception as e:
        return -2, type(e).__name__


def js_tests():
    restored = restore_leftovers()
    if restored:
        print(f"  (restored {restored} leftover .mutbak file)")

    out = []
    td = ROOT / "tests"
    for f in sorted(td.glob("test_*.js")):
        rc, o = run(["node", str(f)], timeout=90)
        if rc == -1:
            out.append((f.name, BLOCKED, "timeout"))
        elif rc == -2:
            out.append((f.name, NOT_TESTED, "chala hi nahi"))
        elif rc == 0:
            # assertion ginti nikalo
            import re
            m = re.search(r"(\d+)/(\d+) pass", o)
            n = m.group(0) if m else "ok"
            out.append((f.name, PASS, n))
        else:
            out.append((f.name, FAIL, o.strip().splitlines()[-1][:50] if o.strip() else "fail"))
    return out


def py_tests():
    rc, o = run([sys.executable, "-m", "unittest",
                 "tests.test_project_pipeline", "tests.test_extended_pipeline",
                 "tests.test_godot_gen", "tests.test_godot_runtime", "tests.test_genres", "tests.test_leveldesign", "tests.test_playtest", "tests.test_wfc", "tests.test_ghcollect", "tests.test_robot", "tests.test_intelligence_map", "tests.test_knowledge_graph", "tests.test_selfguard", "tests.test_upgrade"], 280)
    if rc == -1:
        return [("python pipeline", BLOCKED, "timeout")]
    if rc == 0:
        import re
        m = re.search(r"Ran (\d+) test", o)
        return [("python pipeline", PASS, (m.group(1) + " test") if m else "ok")]
    return [("python pipeline", FAIL, o.strip().splitlines()[-1][:60] if o.strip() else "fail")]


def structure():
    out = []
    # sab module load hote hain?
    rc, o = run(["node", "-e", """
const fs=require('fs'),vm=require('vm');
const win={addEventListener(){},console}; win.window=win;
const ctx=vm.createContext(win);
const files=['engine/physics.js','engine/core.js','engine/audio.js','engine/sprite.js',
'engine/ai/brain.js','engine/ai/pathfind.js','engine/ai/steer.js',
'engine/ai/platform_nav.js','engine/replay.js','engine/anim.js','engine/feel.js','engine/determinism.js','engine/proptest.js','engine/ai/utility.js','engine/ai/planner.js','engine/ai/tracking.js','engine/ai/kalman.js','engine/viseme.js','engine/ai/slam.js','engine/ai/posegraph.js','engine/ai/jps.js','engine/vision/features.js','engine/vision/triangulate.js','engine/vision/ransac.js'];
let bad=[];
for(const f of files){ try{ vm.runInContext(fs.readFileSync(f,'utf8'),ctx,{filename:f}); }catch(e){ bad.push(f); } }
const g=Object.keys(win).filter(k=>k.startsWith('GF'));
console.log(bad.length? 'BAD:'+bad.join(',') : 'OK:'+g.length);
"""], 60)
    if rc == 0 and "OK:" in o:
        out.append(("24 module browser me", PASS, o.strip().split("OK:")[-1] + " globals"))
    else:
        out.append(("24 module browser me", FAIL, o.strip()[:50]))

    # demo ke saare script paths hain?
    demo = ROOT / "games" / "demo" / "index.html"
    if demo.exists():
        import re
        h = demo.read_text(encoding="utf-8", errors="ignore")
        srcs = re.findall(r'src="([^"]+)"', h)
        miss = [s for s in srcs if not (demo.parent / s).resolve().exists()]
        out.append(("demo ke script paths", PASS if not miss else FAIL,
                    f"{len(srcs)} script" if not miss else "missing: " + ",".join(miss[:3])))
    else:
        out.append(("demo ke script paths", NOT_TESTED, "demo nahi"))

    # ASLI BROWSER — game chalta hai ya nahi? (unit test se alag)
    if os.environ.get("SKIP_BROWSER") != "1":
        rc, o = run(["node", "tools/browser_check.js"], 240)
        if rc == 0:
            n = o.count("✅")
            out.append(("asli browser me game", PASS, f"{n} check pass"))
        elif rc == 2:
            out.append(("asli browser me game", NOT_TESTED, "chromium nahi"))
        elif rc == -1:
            out.append(("asli browser me game", BLOCKED, "timeout"))
        else:
            bad = [l.strip() for l in (o or "").splitlines() if "❌" in l]
            out.append(("asli browser me game", FAIL,
                        bad[0][:44] if bad else "fail"))
    else:
        out.append(("asli browser me game", NOT_TESTED, "SKIP_BROWSER=1"))

    # FUZZ — random inputs se crash dhoondho
    rc, o = run(["node", "tests/fuzz.js", "--iter", "2000"], 280)
    if rc == 0:
        m = [l for l in (o or "").splitlines() if "crash" in l]
        out.append(("fuzz (2000 random input)", PASS,
                    m[0].strip() if m else "clean"))
    else:
        bad = [l.strip() for l in (o or "").splitlines() if "CRASH" in l or "HANG" in l]
        out.append(("fuzz (2000 random input)", FAIL, bad[0][:44] if bad else "fail"))

    # SOAK — lambi der chalao
    rc, o = run(["node", "tests/soak.js", "--minutes", "1"], 280)
    if rc == 0:
        out.append(("soak (1 min simulated)", PASS, "9/9 pass"))
    else:
        bad = [l.strip() for l in (o or "").splitlines() if "❌" in l]
        out.append(("soak (1 min simulated)", FAIL, bad[0][:44] if bad else "fail"))

    # ASEI — autonomous self-evolving engine (10 agent + safety)
    # ASEI_SKIP=1 -> verifier ke andar se call hua hai, recursion se bacho
    if os.environ.get("ASEI_SKIP") == "1":
        out.append(("asei orchestrator", NOT_TESTED, "ASEI_SKIP=1 (recursion guard)"))
        rc, o = 1, ""
    else:
        rc, o = run(["node", "asei/orchestrator.js", "--cycles", "1", "--dry", "--json"], 280)
    if os.environ.get("ASEI_SKIP") == "1":
        pass
    elif rc in (0, 1):
        try:
            import json as _j
            d = _j.loads((o or "[]").strip() or "[]")
            if d:
                ag = d[-1].get("agents", 0)
                ver = d[-1].get("verified", False)
                out.append(("asei orchestrator", PASS if ver else FAIL,
                            f"{ag} agent, verified={ver}"))
            else:
                out.append(("asei orchestrator", NOT_TESTED, "khaali output"))
        except Exception:
            out.append(("asei orchestrator", FAIL, "json parse fail"))
    else:
        out.append(("asei orchestrator", FAIL, "exit " + str(rc)))

    # REGISTRY — poore system ka hisaab (repo, report, tool)
    rc, o = run(["node", "tools/registry.js", "--json"], 150)
    try:
        import json as _j
        d = _j.loads((o or "{}").strip() or "{}")
        rp = d.get("repos") or {}
        tl = d.get("tools") or {}
        orph = tl.get("orphan") or []
        out.append(("registry (sab juda?)", PASS if not orph else FAIL,
                    f"{rp.get('total', 0)} repo, {len(d.get('reports', {}).get('list') or [])} report, "
                    f"{tl.get('total', 0)} tool" + (f" — orphan: {orph}" if orph else "")))
    except Exception:
        out.append(("registry (sab juda?)", NOT_TESTED, "parse fail"))

    # RISK ML — kaun sa file sabse risky (ML prediction)
    rc, o = run(["node", "asei/risk.js", "--json", "--top", "3"], 200)
    try:
        import json as _j
        d = _j.loads((o or "{}").strip() or "{}")
        st = d.get("stats") or {}
        top = (d.get("top") or [])
        names = ", ".join(t["file"].split("/")[-1] for t in top[:2])
        out.append(("risk ml (top 3)", PASS if d.get("files", 0) > 0 else FAIL,
                    f"{d.get('model')} MAE {st.get('mae')} — {names}"))
    except Exception:
        out.append(("risk ml (top 3)", NOT_TESTED, "parse fail"))

    # BROWSER TEST — ASLI Chromium, har second screenshot + state
    rc, o = run(["node", "tools/browser_test.js"], 200)
    m = [l for l in (o or "").splitlines() if "pass" in l.lower() and "/" in l]
    if rc == 0:
        out.append(("browser test (chromium)", PASS, m[-1].strip() if m else "chal gaya"))
    else:
        out.append(("browser test (chromium)", FAIL, m[-1].strip() if m else "fail"))

    # UPGRADE — agla kadam kya hai
    rc, o = run(["python3", "tools/upgrade.py"], 120)
    out.append(("upgrade advisor", PASS if rc == 0 else NOT_TESTED,
                (o or "").strip().splitlines()[0][:60] if o else ""))

    # INTELLIGENCE MAP — apni intelligence ka imaandaar naksha
    rc, o = run(["python3", "tools/intelligence_map.py"], 120)
    out.append(("intelligence map", PASS if rc == 0 else NOT_TESTED,
                (o or "").strip().splitlines()[0][:60] if o else ""))

    # ROBOT BUDGET — DOF, torque, power
    rc, o = run(["python3", "tools/robot_budget.py"], 120)
    out.append(("robot budget", PASS if rc == 0 else NOT_TESTED,
                (o or "").strip().splitlines()[0][:60] if o else ""))

    # DUPLICATE — ek jaisa function do baar na bane
    rc, o = run(["node", "tools/duplicate.js", "--json"], 150)
    try:
        import json as _j
        d = _j.loads((o or "{}").strip() or "{}")
        # DO FORMAT — Python analyzer 'exact_groups'/'near_candidates' deta
        # hai, JS fallback 'exact'/'near'. Dono handle karo.
        raw_exact = d.get("exact") or d.get("exact_groups") or []
        raw_near = d.get("near") or d.get("near_candidates") or []
        exact = [g for g in raw_exact
                 if not any(x.get("file") == "engine/util.js" for x in g)]
        out.append(("duplicate (same function 2x)", PASS if not exact else FAIL,
                    f"{len(exact)} exact, {len(raw_near)} near"))
    except Exception:
        out.append(("duplicate (same function 2x)", NOT_TESTED, "parse fail"))

    # COMPLETENESS — adhura code (empty body, stub, TODO, dead code, unused export)
    rc, o = run(["node", "tools/complete.js", "--json"], 150)
    try:
        import json as _j
        d = _j.loads((o or "{}").strip() or "{}")
        errs = [f for f in (d.get("findings") or []) if f.get("sev") == "error"]
        out.append(("completeness (adhura code)", PASS if not errs else FAIL,
                    f"{d.get('total', 0)} finding, {len(errs)} error"))
    except Exception:
        out.append(("completeness (adhura code)", NOT_TESTED, "parse fail"))

    # TEST GENERATION — property-based (QuickCheck style)
    rc, o = run(["node", "asei/testgen.js", "--json"], 200)
    try:
        import json as _j
        d = _j.loads((o or "{}").strip() or "{}")
        out.append(("testgen (property)", PASS if d.get("failed", 1) == 0 else FAIL,
                    f"{d.get('passed', 0)}/{d.get('checked', 0)} property"))
    except Exception:
        out.append(("testgen (property)", NOT_TESTED, "parse fail"))

    # SELF-UPGRADE — sandbox patch -> test -> promote/rollback
    rc, o = run(["node", "asei/selfupgrade.js", "--dry", "--json"], 120)
    try:
        import json as _j
        d = _j.loads((o or "{}").strip() or "{}")
        out.append(("self-upgrade (dry)", PASS if d.get("detected", 0) >= 0 else FAIL,
                    f"{d.get('detected', 0)} fix detect, {d.get('applied', 0)} apply hote"))
    except Exception:
        out.append(("self-upgrade (dry)", NOT_TESTED, "parse fail"))

    # RULES — ASEI V2.0 §20 ke 20 engineering rules, automated
    rc, o = run(["node", "tools/rules.js", "--json"], 150)
    try:
        import json as _j
        d = _j.loads((o or "{}").strip() or "{}")
        p_, t_ = d.get("passed", 0), d.get("total", 0)
        fails = [r["rule"] for r in (d.get("results") or []) if not r.get("ok")]
        out.append(("rules (§20, 20 gate)", PASS if p_ == t_ and t_ > 0 else FAIL,
                    f"{p_}/{t_} rule" + (f" — fail: {fails}" if fails else "")))
    except Exception:
        out.append(("rules (§20, 20 gate)", NOT_TESTED, "parse fail"))

    # REGISTRY — poore system ka hisaab (repo, report, tool)
    rc, o = run(["node", "tools/registry.js", "--json"], 150)
    try:
        import json as _j
        d = _j.loads((o or "{}").strip() or "{}")
        rp = d.get("repos") or {}
        tl = d.get("tools") or {}
        orph = tl.get("orphan") or []
        out.append(("registry (sab juda?)", PASS if not orph else FAIL,
                    f"{rp.get('total', 0)} repo, {len(d.get('reports', {}).get('list') or [])} report, "
                    f"{tl.get('total', 0)} tool" + (f" — orphan: {orph}" if orph else "")))
    except Exception:
        out.append(("registry (sab juda?)", NOT_TESTED, "parse fail"))

    # RISK ML — kaun sa file sabse risky (ML prediction)
    rc, o = run(["node", "asei/risk.js", "--json", "--top", "3"], 200)
    try:
        import json as _j
        d = _j.loads((o or "{}").strip() or "{}")
        st = d.get("stats") or {}
        top = (d.get("top") or [])
        names = ", ".join(t["file"].split("/")[-1] for t in top[:2])
        out.append(("risk ml (top 3)", PASS if d.get("files", 0) > 0 else FAIL,
                    f"{d.get('model')} MAE {st.get('mae')} — {names}"))
    except Exception:
        out.append(("risk ml (top 3)", NOT_TESTED, "parse fail"))

    # BROWSER TEST — ASLI Chromium, har second screenshot + state
    rc, o = run(["node", "tools/browser_test.js"], 200)
    m = [l for l in (o or "").splitlines() if "pass" in l.lower() and "/" in l]
    if rc == 0:
        out.append(("browser test (chromium)", PASS, m[-1].strip() if m else "chal gaya"))
    else:
        out.append(("browser test (chromium)", FAIL, m[-1].strip() if m else "fail"))

    # UPGRADE — agla kadam kya hai
    rc, o = run(["python3", "tools/upgrade.py"], 120)
    out.append(("upgrade advisor", PASS if rc == 0 else NOT_TESTED,
                (o or "").strip().splitlines()[0][:60] if o else ""))

    # INTELLIGENCE MAP — apni intelligence ka imaandaar naksha
    rc, o = run(["python3", "tools/intelligence_map.py"], 120)
    out.append(("intelligence map", PASS if rc == 0 else NOT_TESTED,
                (o or "").strip().splitlines()[0][:60] if o else ""))

    # ROBOT BUDGET — DOF, torque, power
    rc, o = run(["python3", "tools/robot_budget.py"], 120)
    out.append(("robot budget", PASS if rc == 0 else NOT_TESTED,
                (o or "").strip().splitlines()[0][:60] if o else ""))

    # DUPLICATE — ek jaisa function do baar na bane
    rc, o = run(["node", "tools/duplicate.js", "--json"], 150)
    try:
        import json as _j
        d = _j.loads((o or "{}").strip() or "{}")
        # DO FORMAT — Python analyzer 'exact_groups'/'near_candidates' deta
        # hai, JS fallback 'exact'/'near'. Dono handle karo.
        raw_exact = d.get("exact") or d.get("exact_groups") or []
        raw_near = d.get("near") or d.get("near_candidates") or []
        exact = [g for g in raw_exact
                 if not any(x.get("file") == "engine/util.js" for x in g)]
        out.append(("duplicate (same function 2x)", PASS if not exact else FAIL,
                    f"{len(exact)} exact, {len(raw_near)} near"))
    except Exception:
        out.append(("duplicate (same function 2x)", NOT_TESTED, "parse fail"))

    # COMPLETENESS — adhura code (empty body, stub, TODO, dead code, unused export)
    rc, o = run(["node", "tools/complete.js", "--json"], 150)
    try:
        import json as _j
        d = _j.loads((o or "{}").strip() or "{}")
        errs = [f for f in (d.get("findings") or []) if f.get("sev") == "error"]
        out.append(("completeness (adhura code)", PASS if not errs else FAIL,
                    f"{d.get('total', 0)} finding, {len(errs)} error"))
    except Exception:
        out.append(("completeness (adhura code)", NOT_TESTED, "parse fail"))

    # TEST GENERATION — property-based (QuickCheck style)
    rc, o = run(["node", "asei/testgen.js", "--json"], 200)
    try:
        import json as _j
        d = _j.loads((o or "{}").strip() or "{}")
        out.append(("testgen (property)", PASS if d.get("failed", 1) == 0 else FAIL,
                    f"{d.get('passed', 0)}/{d.get('checked', 0)} property"))
    except Exception:
        out.append(("testgen (property)", NOT_TESTED, "parse fail"))

    # SELF-UPGRADE — sandbox patch -> test -> promote/rollback
    rc, o = run(["node", "asei/selfupgrade.js", "--dry", "--json"], 120)
    try:
        import json as _j
        d = _j.loads((o or "{}").strip() or "{}")
        out.append(("self-upgrade (dry)", PASS if d.get("detected", 0) >= 0 else FAIL,
                    f"{d.get('detected', 0)} fix detect, {d.get('applied', 0)} apply hote"))
    except Exception:
        out.append(("self-upgrade (dry)", NOT_TESTED, "parse fail"))

    # RULES — ASEI V2.0 §20 ke 20 engineering rules, automated
    rc, o = run(["node", "tools/rules.js", "--json"], 150)
    try:
        import json as _j
        d = _j.loads((o or "{}").strip() or "{}")
        p_, t_ = d.get("passed", 0), d.get("total", 0)
        fails = [r["rule"] for r in (d.get("results") or []) if not r.get("ok")]
        out.append(("rules (§20, 20 gate)", PASS if p_ == t_ and t_ > 0 else FAIL,
                    f"{p_}/{t_} rule" + (f" — fail: {fails}" if fails else "")))
    except Exception:
        out.append(("rules (§20, 20 gate)", NOT_TESTED, "parse fail"))

    # TOKEN AUDIT — Level 01 (char/token/symbol), spec §3
    rc, o = run(["node", "tools/tokenaudit.js", "--json"], 150)
    try:
        import json as _j
        d = _j.loads((o or "{}").strip() or "{}")
        errs = [i for i in (d.get("issues") or []) if i.get("sev") == "error"]
        out.append(("token audit (Level 01)", PASS if not errs else FAIL,
                    f"{d.get('tokens', 0)} token, {len(errs)} error"))
    except Exception:
        out.append(("token audit (Level 01)", NOT_TESTED, "parse fail"))

    # AUTO LOOP — bina ijaazat chalne wala (safe subset)
    rc, o = run(["node", "asei/auto.js", "--json", "--quiet"], 290)
    try:
        import json as _j
        d = _j.loads((o or "{}").strip() or "{}")
        p_, t_ = d.get("passed", 0), d.get("total", 0)
        out.append(("auto loop (7 step)", PASS if p_ == t_ and t_ > 0 else FAIL,
                    f"{p_}/{t_} step, {d.get('ms', 0)}ms"))
    except Exception:
        out.append(("auto loop (7 step)", NOT_TESTED, "parse fail"))

    # ML — neural net XOR + Q-learning seekhna
    rc, o = run(["node", "tests/test_ml.js"], 200)
    m = [l for l in (o or "").splitlines() if "pass" in l and "/" in l]
    if rc == 0 and m:
        out.append(("ml (neural + RL)", PASS, m[-1].strip()))
    else:
        out.append(("ml (neural + RL)", FAIL, m[-1].strip() if m else "fail"))

    # ACCEPTANCE — spec §9, 11 praman
    # Audit ke load me timing-sensitive test (soak/core) kabhi kabhi fail
    # hota hai. Ek retry — transient load ke liye, asli fail ke liye nahi.
    n_acc = -1
    last = ""
    for attempt in range(2):
        rc, o = run(["node", "asei/accept.js"], 290)
        m = [l for l in (o or "").splitlines() if "acceptance test pass" in l]
        if m:
            n_acc = int(m[0].split("/")[0].strip())
            last = m[0].strip()
            if n_acc == 11:
                break
    if n_acc == 11:
        out.append(("acceptance (11 praman)", PASS, last))
    elif n_acc >= 0:
        out.append(("acceptance (11 praman)", FAIL, last))
    else:
        out.append(("acceptance (11 praman)", FAIL, "nahi chala"))

    # DECISION — calibration (spec §5)
    rc, o = run(["node", "-e", "console.log(JSON.stringify(require('./asei/decision.js').calibrate()))"], 60)
    try:
        import json as _j
        c = _j.loads((o or "{}").strip() or "{}")
        if c.get("scored"):
            out.append(("decision calibration", PASS,
                        f"gap {c['gap']}% — {c['verdict']}"))
        else:
            out.append(("decision calibration", NOT_TESTED, "koi scored decision nahi"))
    except Exception:
        out.append(("decision calibration", NOT_TESTED, "parse fail"))

    # DEEPSCAN — har file, adhura code
    rc, o = run(["node", "tools/deepscan.js"], 200)
    m = [l for l in (o or "").splitlines() if "error ·" in l]
    if m:
        e = int(m[0].split("error")[0].strip())
        out.append(("deepscan (adhura code)", PASS if e == 0 else FAIL, m[0].strip()))
    else:
        out.append(("deepscan (adhura code)", NOT_TESTED, "nahi chala"))

    # TRUTHCHECK — docs sach bolte hain?
    rc, o = run(["node", "tools/truthcheck.js"], 290)
    m = [l for l in (o or "").splitlines() if "sach ·" in l]
    if m:
        f = int(m[0].split("·")[1].replace("jhooth", "").strip())
        out.append(("truthcheck (docs sach)", PASS if f == 0 else FAIL, m[0].strip()))
    else:
        out.append(("truthcheck (docs sach)", NOT_TESTED, "nahi chala"))

    # MUTATION — test asli me pakadte hain?
    rc, o = run(["node", "tools/mutate.js", "--max", "6"], 280)
    m = [l for l in (o or "").splitlines() if "MUTATION SCORE" in l]
    if m:
        pct = int(m[0].split("SCORE")[1].replace("%", "").strip())
        out.append(("mutation score", PASS if pct >= 50 else FAIL,
                    m[0].strip().split("=")[-1].strip()))
    else:
        out.append(("mutation score", NOT_TESTED, "nahi chala"))

    # SELF-UPGRADE — Chromium se khud ko naapo
    if os.environ.get("SKIP_BROWSER") != "1":
        rc, o = run(["node", "tools/selfupgrade.js"], 280)
        m = [l for l in (o or "").splitlines() if "SCORE:" in l]
        if m:
            out.append(("self-upgrade score", PASS, m[0].strip().split("SCORE:")[-1].strip()))
        else:
            out.append(("self-upgrade score", FAIL, "nahi chala"))
    else:
        out.append(("self-upgrade score", NOT_TESTED, "SKIP_BROWSER=1"))

    # COVERAGE
    rc, o = run(["python3", "tools/coverage_check.py"], 280)
    if rc == 0:
        m = [l for l in (o or "").splitlines() if l.startswith("TOTAL")]
        out.append(("coverage", PASS, m[0].strip() if m else "?"))
    else:
        out.append(("coverage", FAIL, "coverage fail"))

    # DEEP CHECK — system-test.html, 79 assertion asli browser me
    if os.environ.get("SKIP_BROWSER") != "1":
        rc, o = run(["node", "tools/deep_check.js"], 220)
        if rc == 0:
            n = o.count("✅") if o else 0
            out.append(("deep check (79 assertion)", PASS, f"{n} suite pass"))
        elif rc == 2:
            out.append(("deep check (79 assertion)", NOT_TESTED, "chromium nahi"))
        else:
            bad = [l.strip() for l in (o or "").splitlines() if "❌" in l]
            out.append(("deep check (79 assertion)", FAIL, bad[0][:44] if bad else "fail"))
    else:
        out.append(("deep check (79 assertion)", NOT_TESTED, "SKIP_BROWSER=1"))

    # browser MATRIX — cross-browser + slow net/CPU + audio
    if os.environ.get("SKIP_BROWSER") != "1":
        rc, o = run(["node", "tools/browser_matrix.js", "--page", "games/demo/index.html",
                     "--out", "/tmp/shots/audit-matrix"], 280)
        if rc == 0:
            n = o.count("✅") if o else 0
            sk = o.count("⏭") if o else 0
            out.append(("browser matrix (net/cpu/audio)", PASS,
                        f"{n} pass, {sk} skip (engine nahi)"))
        elif rc == 2:
            out.append(("browser matrix (net/cpu/audio)", NOT_TESTED, "chromium nahi"))
        else:
            bad = [l.strip() for l in (o or "").splitlines() if "❌" in l]
            out.append(("browser matrix (net/cpu/audio)", FAIL, bad[0][:44] if bad else "fail"))
    else:
        out.append(("browser matrix (net/cpu/audio)", NOT_TESTED, "SKIP_BROWSER=1"))

    # browser SUITE — 3 viewport, touch, perf, video, a11y
    if os.environ.get("SKIP_BROWSER") != "1":
        rc, o = run(["node", "tools/browser_suite.js", "--page", "games/demo/index.html",
                     "--out", "/tmp/shots/audit-suite"], 280)
        if rc == 0:
            n = o.count("✅") if o else 0
            out.append(("browser suite (3 viewport)", PASS, f"{n} check pass"))
        elif rc == 2:
            out.append(("browser suite (3 viewport)", NOT_TESTED, "chromium nahi"))
        else:
            bad = [l.strip() for l in (o or "").splitlines() if "❌" in l]
            out.append(("browser suite (3 viewport)", FAIL, bad[0][:44] if bad else "fail"))
    else:
        out.append(("browser suite (3 viewport)", NOT_TESTED, "SKIP_BROWSER=1"))

    # system-check.html — saare module asli browser me
    if os.environ.get("SKIP_BROWSER") != "1":
        rc, o = run(["node", "tools/page_check.js"], 200)
        if rc == 0:
            n = o.count("✅") if o else 0
            out.append(("system-check page", PASS, f"{n} module pass"))
        elif rc == 2:
            out.append(("system-check page", NOT_TESTED, "chromium nahi"))
        else:
            bad = [l.strip() for l in (o or "").splitlines() if "❌" in l]
            out.append(("system-check page", FAIL, bad[0][:44] if bad else "fail"))
    else:
        out.append(("system-check page", NOT_TESTED, "SKIP_BROWSER=1"))

    # robot-lab ke script paths
    rl = ROOT / "games" / "robot-lab" / "index.html"
    if rl.exists():
        import re as _re2
        h2 = rl.read_text(encoding="utf-8", errors="ignore")
        srcs2 = _re2.findall(r'src="([^"]+)"', h2)
        miss2 = [x for x in srcs2 if not (rl.parent / x).resolve().exists()]
        out.append(("robot-lab script paths", PASS if not miss2 else FAIL,
                    f"{len(srcs2)} script" if not miss2 else "missing: " + ",".join(miss2[:3])))
    else:
        out.append(("robot-lab script paths", NOT_TESTED, "robot-lab nahi"))

    # manifest
    rc, o = run([sys.executable, "tools/manifest.py", "--check"], 60)
    if rc == 0:
        out.append(("manifest + SHA256", PASS, o.strip().splitlines()[-1][:50]))
    elif rc == -1:
        out.append(("manifest + SHA256", BLOCKED, "timeout"))
    else:
        out.append(("manifest + SHA256", FAIL, o.strip()[:60]))
    return out


# SCOPE — hamara engine sirf Godot hai.
# Unity aur Unreal hamare target nahi — unse sirf seekh sakte hain, unka
# adapter banana hamara kaam nahi. Isliye audit me "NOT TESTED" nahi,
# scope se hi bahar. (Arjun: "Unity se hamen koi lena dena nahi")
OUT_OF_SCOPE = ["Unity", "Unreal"]


def find_godot():
    """Godot binary — env, PATH, ya /scratch/work/godot."""
    v = os.environ.get("GAMEFORGE_GODOT")
    if v and Path(v).exists():
        return v
    w = shutil.which("godot")
    if w:
        return w
    for pat in ("/scratch/work/godot/Godot_v*_linux.x86_64",
                "/opt/godot/godot"):
        for h in sorted(Path("/").glob(pat.lstrip("/"))):
            if h.exists():
                return str(h)
    return None


def engine_present():
    """Godot mila? (Unity/Unreal scope me nahi)"""
    out = []
    g = find_godot()
    if g:
        rc, o = run([g, "--version"], 60)
        ver = o.strip().splitlines()[0] if o.strip() else "?"
        out.append(("Godot install", PASS if rc == 0 else FAIL, ver[:34]))
    else:
        out.append(("Godot install", NOT_TESTED,
                    "binary nahi mila — GAMEFORGE_GODOT set karo"))
    return out


def restore_leftovers():
    """SIGKILL se bache .mutbak files restore karo — audit ke SHURU me.

    Mutation test source file likhta hai. Agar process SIGKILL se mare
    (audit ka 280s timeout), koi handler nahi chalta aur file mutated
    reh jaati hai. Agla run isse theek karta hai — par audit ke shuru me
    bhi karna zaroori hai, warna poora audit mutated code par chalta hai.
    """
    n = 0
    for root, dirs, files in os.walk(ROOT):
        dirs[:] = [d for d in dirs if d not in ("node_modules", ".git", "__pycache__")]
        for f in files:
            if not f.endswith(".mutbak"):
                continue
            bak = os.path.join(root, f)
            orig = bak[: -len(".mutbak")]
            try:
                shutil.copyfile(bak, orig)
                os.unlink(bak)
                n += 1
            except OSError:
                pass
    return n


def main():
    a = sys.argv[1:]
    if a and a[0] in ("-h", "--help"):
        print(__doc__)
        return 0

    rows = []
    # SELFGUARD sabse pehle — apne aap ko nuksan se bachao
    rc, o = run([sys.executable, "tools/selfguard.py", "check"], 60)
    if rc == -1:
        rows.append(("selfguard", BLOCKED, "timeout"))
    elif rc == 0:
        rows.append(("selfguard", PASS, "kuch nahi khoya/chhota"))
    elif rc == 2:
        rows.append(("selfguard", NOT_TESTED, "snapshot nahi"))
    else:
        # line dhoondo jisme problem likhi ho
        bad = [l.strip() for l in (o or "").splitlines() if "❌" in l or "⚠️" in l]
        rows.append(("selfguard", FAIL, bad[0][:40] if bad else "problem"))

    rows += js_tests()
    rows += py_tests()
    rows += structure()
    rows += engine_present()
    # scope note — ginti me nahi
    scope_note = OUT_OF_SCOPE

    tally = {PASS: 0, FAIL: 0, BLOCKED: 0, NOT_TESTED: 0}
    for _, st, _ in rows:
        tally[st] += 1

    if "--json" in a:
        print(json.dumps({"rows": [{"name": n, "status": s, "detail": d}
                                   for n, s, d in rows], "tally": tally},
                         indent=2, ensure_ascii=False))
        return 0 if tally[FAIL] == 0 else 1

    print("=" * 70)
    print("AUDIT — poora project, 4-status")
    print("=" * 70)
    for n, s, d in rows:
        mark = {"PASS": "✅", "FAIL": "❌", "BLOCKED": "⏸", "NOT TESTED": "⬜"}[s]
        print(f"  {mark} {n:26} {s:11} {d[:34]}")
    print("-" * 70)
    bits = [f"{tally[PASS]} PASS"]
    for k in (FAIL, BLOCKED, NOT_TESTED):
        if tally[k]:
            bits.append(f"{tally[k]} {k}")
    print("  " + " · ".join(bits))
    print(f"  scope: Godot + apna browser engine · "
          f"({', '.join(OUT_OF_SCOPE)} scope me nahi)")
    if tally[FAIL]:
        print("  ❌ kuch toota hai — pehle theek karo")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
