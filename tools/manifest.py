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
import re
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
    # hashcore se — ek hi ghar. selfguard bhi yahi use karta hai.
    try:
        from hashcore import sha as _s
        return _s(path)
    except ImportError:
        pass
    h = hashlib.sha256()
    h.update(path.read_bytes())
    return h.hexdigest()


def cmd_build():
    files = collect()
    package = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    data = {
        "project": "gameforge-ai-studio",
        "version": package.get("version", "0.0.0"),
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
    try:
        data = json.loads(MANIFEST.read_text(encoding="utf-8"))
        files = collect()
        if data.get("project") != "gameforge-ai-studio":
            raise ValueError("wrong project name")
        listed_list = data.get("files")
        if not isinstance(listed_list, list) or len(listed_list) != len(set(listed_list)):
            raise ValueError("manifest files must be a unique list")
        listed = set(listed_list)
        actual = set(files)
        missing = listed - actual
        extra = actual - listed
        sums = {}
        for line in SUMS.read_text(encoding="utf-8").splitlines():
            if not line.strip():
                continue
            want, rel = line.split("  ", 1)
            if not re.fullmatch(r"[0-9a-f]{64}", want):
                raise ValueError(f"invalid SHA-256 for {rel}")
            if rel in sums:
                raise ValueError(f"duplicate checksum entry: {rel}")
            candidate = (ROOT / rel).resolve()
            if ROOT.resolve() not in candidate.parents:
                raise ValueError(f"path escapes project root: {rel}")
            sums[rel] = want
        sum_paths = set(sums)
        bad = 0
        for rel in sorted(actual):
            if rel not in sums:
                print(f"  CHECKSUM GAYAB  {rel}")
                bad += 1
            elif sha(ROOT / rel) != sums[rel]:
                print(f"  BADLA  {rel}")
                bad += 1
        for rel in sorted(sum_paths - actual):
            print(f"  CHECKSUM EXTRA  {rel}")
            bad += 1
        if missing or extra or bad:
            for m in sorted(missing)[:10]:
                print(f"  manifest me hai, disk par nahi: {m}")
            for e in sorted(extra)[:10]:
                print(f"  disk par hai, manifest me nahi: {e}")
            print(f"❌ manifest mismatch ({len(missing)} missing, {len(extra)} extra, {bad} checksum issues)")
            return 1
        if data.get("file_count") != len(actual):
            print(f"❌ file_count mismatch: {data.get('file_count')} != {len(actual)}")
            return 1
        print(f"✅ {len(files)} file, SHA256 sab match, junk 0")
        return 0
    except (ValueError, KeyError, json.JSONDecodeError) as exc:
        print(f"❌ invalid manifest/checksum: {exc}")
        return 2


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
