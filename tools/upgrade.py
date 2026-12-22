#!/usr/bin/env python3
"""upgrade — khud ko har baar behtar karo. Ek loop, na ki random kaam.

Arjun: "aise set karna apne aap ko ki tum advance, upgrade raho, rate badhta
chale jao — jaise GPT, Claude, Kimi, DeepSeek, Sarvam"

## Bade models kaise aage jaate hain — dekha hua pattern

1. **Naapo, andaza mat lagao.** Benchmark har release me.
2. **Sabse kamzor hissa pehle.** Jo sabse neeche hai wahi overall roktа hai.
3. **Ek baar me ek badlav.** 10 cheezein ek saath badlo to pata nahi
   kaun sa kaam kiya.
4. **Regression se bacho.** Naya feature purana na tode.
5. **Rate naapo.** Kitne din me kitna sudhra — wahi asli tarakki hai.

## Yeh tool kya karta hai

1. Sab metric naapo (test, audit, intelligence, coverage)
2. Pichhle run se tulna karo
3. **Sabse kamzor** cheez dhoondo
4. Agla kadam batao — ek, saaf
5. Rate nikalo — har run me kitna sudhra

Har run `mapping/upgrade-log.json` me judta hai. Isse **rate** dikhta hai.

  python3 tools/upgrade.py            # naapo, agla kadam batao
  python3 tools/upgrade.py --history  # rate dekho
"""
import json
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOG = ROOT / "mapping" / "upgrade-log.json"


def run(cmd, timeout=280):
    try:
        r = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True,
                           timeout=timeout)
        return r.returncode, (r.stdout or "") + (r.stderr or "")
    except subprocess.TimeoutExpired:
        return -1, "TIMEOUT"
    except Exception as e:
        return -2, type(e).__name__


def measure():
    """Sab metric — naapo, andaza nahi."""
    m = {}

    # 1. tests
    rc, o = run([sys.executable, "-m", "unittest", "discover", "-s", "tests",
                 "-p", "test_*.py"], 280)
    import re
    mm = re.search(r"Ran (\d+) test", o or "")
    m["py_tests"] = int(mm.group(1)) if mm else 0
    m["py_ok"] = rc == 0

    js_files = list((ROOT / "tests").glob("test_*.js"))
    ok = 0
    for f in js_files:
        r, _ = run(["node", str(f)], 90)
        if r == 0:
            ok += 1
    m["js_test_files"] = len(js_files)
    m["js_ok"] = ok

    # 2. intelligence
    rc, o = run([sys.executable, "tools/intelligence_map.py", "--gaps"], 60)
    mm = re.search(r"(\d+)/(\d+)", o or "")
    scores = re.findall(r"max (\d+)/10", o or "")
    if scores:
        m["intel_ceiling"] = sum(int(s) for s in scores) / len(scores)
    m["intel_ok"] = rc == 0

    # 3. selfguard
    rc, _ = run([sys.executable, "tools/selfguard.py", "check"], 60)
    m["safe"] = rc == 0

    # 4. knowledge graph
    rc, o = run([sys.executable, "tools/knowledge_graph.py"], 60)
    mm = re.search(r"edges:\s+(\d+)", o or "")
    m["graph_edges"] = int(mm.group(1)) if mm else 0

    # 5. code size — kaam ka naap
    lines = 0
    for pat in ("engine/**/*.js", "gameforge/**/*.py", "tools/**/*.py"):
        for p in ROOT.glob(pat):
            try:
                lines += len(p.read_text(encoding="utf-8",
                                         errors="ignore").splitlines())
            except OSError:
                pass
    m["code_lines"] = lines

    return m


def weakest(m):
    """Sabse kamzor — wahi overall roktа hai."""
    # PRIORITY — suraksha sabse pehle. Agar file khoya/chhota hai to
    # test theek karne ka koi matlab nahi — pehle bachao.
    if not m["safe"]:
        return ("selfguard", -1, "file khoya/chhota — PEHLE bachao")

    cands = []
    if not m["py_ok"]:
        cands.append(("python tests", 0, "test fail ho rahe hain"))
    if m["js_ok"] < m["js_test_files"]:
        cands.append(("js tests", m["js_ok"],
                      f"{m['js_test_files']-m['js_ok']} file fail"))
    if not m["intel_ok"]:
        cands.append(("intelligence_map", 0, "map nahi chala"))
    if not cands:
        return None
    return sorted(cands, key=lambda c: c[1])[0]


NEXT_STEPS = {
    "python tests": "fail test theek karo — baaki sab rukа hai",
    "js tests": "fail JS test theek karo",
    "selfguard": "python3 tools/selfguard.py restore",
    "intelligence_map": "python3 tools/intelligence_map.py se dekho",
}


def load_log():
    if LOG.exists():
        try:
            return json.loads(LOG.read_text(encoding="utf-8"))
        except Exception:
            return []
    return []


def main():
    a = sys.argv[1:]
    if a and a[0] in ("-h", "--help"):
        print(__doc__)
        return 0

    log = load_log()
    if "--history" in a:
        if not log:
            print("koi history nahi — pehle 'upgrade.py' chalao")
            return 0
        print("=" * 62)
        print("UPGRADE HISTORY — rate dekho")
        print("=" * 62)
        for e in log[-12:]:
            print(f"  {e['when'][:16]}  py={e['py_tests']:3}  "
                  f"js={e['js_ok']}/{e['js_test_files']}  "
                  f"lines={e['code_lines']:5}  edges={e['graph_edges']:3}")
        if len(log) >= 2:
            first, last = log[0], log[-1]
            d_lines = last["code_lines"] - first["code_lines"]
            d_tests = last["py_tests"] - first["py_tests"]
            print("-" * 62)
            print(f"  {len(log)} run me: +{d_lines} line, +{d_tests} test")
            if len(log) >= 3:
                per = d_lines / len(log)
                print(f"  rate: ~{per:.0f} line/run")
        return 0

    m = measure()
    w = weakest(m)

    print("=" * 62)
    print("UPGRADE — naapo, phir ek kadam")
    print("=" * 62)
    print(f"  python test:  {m['py_tests']:3}  {'✅' if m['py_ok'] else '❌'}")
    print(f"  js test:      {m['js_ok']:3}/{m['js_test_files']} "
          f"{'✅' if m['js_ok']==m['js_test_files'] else '❌'}")
    print(f"  selfguard:    {'✅ saaf' if m['safe'] else '❌ problem'}")
    print(f"  graph edges:  {m['graph_edges']}")
    print(f"  code lines:   {m['code_lines']}")
    if "intel_ceiling" in m:
        print(f"  intel ceiling: {m['intel_ceiling']:.1f}/10 (average)")
    print("-" * 62)

    if w:
        print(f"  ⚠️  SABSE KAMZOR: {w[0]} — {w[2]}")
        print(f"  → AGLA KADAM: {NEXT_STEPS.get(w[0], '?')}")
    else:
        print("  ✅ sab theek — ab gehrai badhao (PLAN.md dekho)")

    # log
    entry = dict(m)
    entry["when"] = time.strftime("%Y-%m-%d %H:%M:%S")
    log.append(entry)
    LOG.parent.mkdir(parents=True, exist_ok=True)
    LOG.write_text(json.dumps(log, indent=1), encoding="utf-8")
    print(f"\n  log: {LOG.relative_to(ROOT)} ({len(log)} run)")
    return 0 if not w else 1


if __name__ == "__main__":
    sys.exit(main())
