#!/usr/bin/env python3
"""MANIFEST — package ka sach, bina junk.

Arjun ne ek starter dikhaya jisme PACKAGE-MANIFEST.json tha — accha idea.
Par usme **11 junk entry** thi (`__pycache__`, `.pytest_cache`) jo `.gitignore`
me excluded hain. Matlab manifest **jhooth** bol raha tha: woh files package
me hain jo package me honi hi nahi chahiye.

Isliye yahan: `.gitignore` padho, junk chhodo, phir manifest + SHA256 banao.

  python3 tools/manifest.py           banao
  python3 tools/manifest.py --check   verify karo
"""
import sys
import json
import hashlib
import fnmatch
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = ROOT / "PACKAGE-MANIFEST.json"
SUMS = ROOT / "SHA256SUMS.txt"


def ignored():
    """`.gitignore` se patterns — inhe kabhi manifest me na daalo."""
    pats = []
    gi = ROOT / ".gitignore"
    if gi.exists():
        for ln in gi.read_text(encoding="utf-8", errors="ignore").splitlines():
            ln = ln.strip()
            if ln and not ln.startswith("#"):
                pats.append(ln.rstrip("/"))
    return pats


def is_junk(rel, pats):
    parts = Path(rel).parts
    for p in pats:
        if "/" in p:
            if fnmatch.fnmatch(rel, p) or rel.startswith(p + "/"):
                return True
        else:
            for part in parts:
                if fnmatch.fnmatch(part, p):
                    return True
    # hamesha junk
    if any(x in parts for x in ("__pycache__", ".pytest_cache", ".git",
                                "node_modules", ".venv")):
        return True
    return rel.endswith((".pyc", ".pyo"))


def collect():
    pats = ignored()
    out = []
    for p in sorted(ROOT.rglob("*")):
        if not p.is_file():
            continue
        rel = str(p.relative_to(ROOT))
        if is_junk(rel, pats):
            continue
        if rel in ("PACKAGE-MANIFEST.json", "SHA256SUMS.txt"):
            continue          # khud ko list na karo
        out.append(rel)
    return out


def sha(path):
    h = hashlib.sha256()
    h.update(path.read_bytes())
    return h.hexdigest()


def cmd_build():
    files = collect()
    data = {
        "project": "gameforge-ai-studio",
        "version": "0.1.0",
        "file_count": len(files),
        "files": files,
    }
    MANIFEST.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    lines = []
    for rel in files:
        lines.append(f"{sha(ROOT / rel)}  {rel}")
    SUMS.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"manifest: {len(files)} file (junk 0)")
    return 0


def cmd_check():
    if not MANIFEST.exists() or not SUMS.exists():
        print("manifest nahi — pehle banao")
        return 2
    data = json.loads(MANIFEST.read_text(encoding="utf-8"))
    files = collect()
    listed = set(data["files"])
    actual = set(files)
    missing = listed - actual
    extra = actual - listed
    bad = 0
    for ln in SUMS.read_text(encoding="utf-8").splitlines():
        if not ln.strip():
            continue
        want, rel = ln.split("  ", 1)
        p = ROOT / rel
        if not p.exists():
            print(f"  GAYAB  {rel}")
            bad += 1
        elif sha(p) != want:
            print(f"  BADLA  {rel}")
            bad += 1
    if missing or extra or bad:
        for m in list(missing)[:5]:
            print(f"  manifest me hai, disk par nahi: {m}")
        for e in list(extra)[:5]:
            print(f"  disk par hai, manifest me nahi: {e}")
        print(f"❌ manifest jhooth bol raha hai ({len(missing)} missing, "
              f"{len(extra)} extra, {bad} badla)")
        return 1
    print(f"✅ {len(files)} file, SHA256 sab match, junk 0")
    return 0


def main():
    a = sys.argv[1:]
    if a and a[0] in ("-h", "--help"):
        print(__doc__)
        return 0
    if "--check" in a:
        return cmd_check()
    return cmd_build()


if __name__ == "__main__":
    sys.exit(main())
