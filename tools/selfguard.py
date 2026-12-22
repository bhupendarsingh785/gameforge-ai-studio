#!/usr/bin/env python3
"""selfguard — apne aap ko nuksan se bachao. Concrete, baat nahi.

Arjun: "sabse pehle tum nuksan matlab apne aap ko save rakhna hai"

## Kyun

Main apne aap ko tabah kar sakti hoon: file delete, code overwrite,
memory mitana. Ek galat command aur kaam khatam. Isliye pehle **suraksha**,
phir **tarakki**.

## Chaar guard

1. **SNAPSHOT** — zaroori files ka SHA256 + size yaad rakho
2. **CHECK** — kya gaya, kya chhota hua, kya khaali hua
3. **DOWNGRADE DETECT** — file chhoti/khaali hui to CHILLAO
4. **RESTORE** — git se wapas laao

## Niyam

- **Chhoti file = khatra.** 500 line ki file 50 line ki ho gayi to
  kuch kata hai. Size regression sabse aam nuksan hai.
- **Khaali file = nuksan.** 0 byte ka file "hai" par kaam nahi karta.
- **Gayab file = CRITICAL.** Turant restore.

  python3 tools/selfguard.py snap
  python3 tools/selfguard.py check
  python3 tools/selfguard.py restore
"""
import json
import subprocess
import sys
from pathlib import Path

# SHA256 ka EK hi ghar — manifest bhi yahi use karta hai
try:
    from hashcore import sha as _sha, scan as _scan, diff as _diff
except ImportError:                      # direct run
    sys.path.insert(0, str(Path(__file__).parent))
    from hashcore import sha as _sha, scan as _scan, diff as _diff

ROOT = Path(__file__).resolve().parent.parent
STATE = ROOT / "mapping" / "selfguard.json"

# Kya protect karna hai — sabse zaroori
PROTECT = [
    "engine/**/*.js",
    "gameforge/**/*.py",
    "tools/**/*.py",
    "tests/**/*",
    "docs/**/*.md",
    "knowledge/**/*.md",
    "schemas/**/*.json",
    "examples/**/*.json",
    "README.md", "PLAN.md", "package.json",
    "UPSTREAMS.md", "DECISIONS.md",
]

# Ye kabhi protect nahi — generated
SKIP = {"knowledge-graph.json", "selfguard.json", "manifest.json",
        "PACKAGE-MANIFEST.json", "SHA256SUMS.txt", "INDEX.md"}


def files():
    out = []
    for pat in PROTECT:
        for p in ROOT.glob(pat):
            if p.is_file() and p.name not in SKIP and "__pycache__" not in str(p):
                out.append(p)
    return sorted(set(out))


def sha(p):
    """hashcore se — ek hi jagah hashing."""
    return _sha(p)


def snap():
    data = _scan(ROOT, PROTECT, SKIP)
    STATE.parent.mkdir(parents=True, exist_ok=True)
    STATE.write_text(json.dumps(data, indent=1, sort_keys=True), encoding="utf-8")
    print(f"snapshot: {len(data)} file → {STATE.relative_to(ROOT)}")
    return 0


def check():
    if not STATE.exists():
        print("❌ koi snapshot nahi — pehle 'snap' chalao")
        return 2
    old = json.loads(STATE.read_text(encoding="utf-8"))

    gone, shrunk, emptied, changed, added = [], [], [], [], []
    for rel, rec in old.items():
        p = ROOT / rel
        if not p.exists():
            gone.append(rel)
            continue
        size = p.stat().st_size
        if size == 0 and rec["size"] > 0:
            emptied.append((rel, rec["size"]))
        elif rec["size"] > 200 and size < rec["size"] * 0.6:
            shrunk.append((rel, rec["size"], size))
        elif sha(p) != rec["sha"]:
            changed.append(rel)

    now = {str(p.relative_to(ROOT)) for p in files()}
    for rel in sorted(now - set(old)):
        added.append(rel)

    print("=" * 60)
    print("SELFGUARD CHECK")
    print("=" * 60)
    bad = 0
    if gone:
        bad += len(gone)
        print(f"  ❌ GAYAB ({len(gone)}) — CRITICAL")
        for g in gone[:8]:
            print(f"      {g}")
    if emptied:
        bad += len(emptied)
        print(f"  ❌ KHAALI ({len(emptied)}) — CRITICAL")
        for e, was in emptied[:8]:
            print(f"      {e}  ({was} bytes → 0)")
    if shrunk:
        bad += len(shrunk)
        print(f"  ⚠️  CHHOTI ({len(shrunk)}) — kuch kata ho sakta hai")
        for r, was, now_ in shrunk[:8]:
            print(f"      {r}  ({was} → {now_} bytes, {now_*100//max(1,was)}%)")
    if changed:
        print(f"  ~ badli ({len(changed)}) — normal agar jaan-boojh kar")
    if added:
        print(f"  + nayi ({len(added)})")
    print("-" * 60)
    if bad:
        print(f"  ❌ {bad} problem — 'restore' chalao ya jaan-boojh kar accept karo")
        return 1
    print("  ✅ kuch nahi khoya, kuch chhota nahi hua")
    return 0


def restore():
    if not STATE.exists():
        print("❌ snapshot nahi")
        return 2
    old = json.loads(STATE.read_text(encoding="utf-8"))
    targets = []
    for rel, rec in old.items():
        p = ROOT / rel
        if not p.exists() or p.stat().st_size == 0:
            targets.append(rel)
        elif rec["size"] > 200 and p.stat().st_size < rec["size"] * 0.6:
            targets.append(rel)
    if not targets:
        print("✅ kuch restore karne layak nahi")
        return 0
    print(f"  {len(targets)} file git se wapas laa raha hoon:")
    for t in targets[:10]:
        print(f"    {t}")
    ok = 0
    for t in targets:
        r = subprocess.run(["git", "checkout", "HEAD", "--", t],
                           cwd=ROOT, capture_output=True, text=True)
        if r.returncode == 0:
            ok += 1
    print(f"  ✅ {ok}/{len(targets)} restore hue")
    return 0 if ok == len(targets) else 1


def main():
    a = sys.argv[1:]
    if not a or a[0] in ("-h", "--help"):
        print(__doc__)
        return 0
    cmd = a[0]
    if cmd == "snap":
        return snap()
    if cmd == "check":
        return check()
    if cmd == "restore":
        return restore()
    print(f"anjaan command: {cmd}")
    return 2


if __name__ == "__main__":
    sys.exit(main())
