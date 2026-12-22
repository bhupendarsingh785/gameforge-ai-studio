#!/usr/bin/env python3
"""VERIFY UPSTREAMS — license claim ko check karo, maano nahi.

Arjun: "yah dusre ai se bane hain is per yakin mat karna, apne hisab se karo"

Sahi baat. Maine ek starter dekha jisme `UPSTREAMS.md` thi. Usme likha tha
"Ozz Animation — MIT". GitHub API ne `NOASSERTION` bola — mujhe laga woh
galat hai. Phir asli LICENSE.md padhi: **MIT hi thi**. GitHub ka detector
file ka naam `LICENSE.md` hone se fail hua.

**Sabak:** GitHub ka SPDX badge **authoritative nahi** hai. Asli license file
padhni padti hai.

Isliye yeh tool: repo -> license file padho -> SPDX guess karo -> batayo.

  python3 tools/verify_upstreams.py           sab check karo
  python3 tools/verify_upstreams.py --md      UPSTREAMS.md banao
"""
import sys
import json
import urllib.request
import re

# naam -> (repo, mera claim)
UPSTREAMS = [
    ("Godot 4",           "godotengine/godot",                  "MIT"),
    ("Blender",           "blender/blender",                    "GPL"),
    ("ffmpeg",            "FFmpeg/FFmpeg",                      "LGPL-2.1+"),
    ("Kokoro",            "hexgrad/kokoro",                     "Apache-2.0"),
    ("Jolt Physics",      "jrouwe/JoltPhysics",                 "MIT"),
    ("Recast Navigation", "recastnavigation/recastnavigation",  "Zlib"),
    ("Ozz Animation",     "guillaumeblanc/ozz-animation",       "MIT"),
    ("meshoptimizer",     "zeux/meshoptimizer",                 "MIT"),
]

# license file me yeh text mile to yeh license
PATTERNS = [
    ("MIT",          r"Permission is hereby granted, free of charge"),
    ("Apache-2.0",   r"Apache License,?\s*Version 2\.0"),
    ("LGPL-2.1+",    r"GNU Lesser General Public License version 2\.1"),
    ("LGPL-3.0",     r"GNU Lesser General Public License.*version 3"),
    ("GPL",          r"GNU General Public License"),
    ("Zlib",         r"This software is provided 'as-is'"),
    ("BSD-3",        r"Redistribution and use in source and binary forms"),
    ("MPL-2.0",      r"Mozilla Public License Version 2\.0"),
]

LICENSE_NAMES = ["LICENSE", "LICENSE.md", "LICENSE.txt", "COPYING",
                 "COPYING.txt", "COPYING.md", "LICENCE"]


def fetch(url, timeout=20):
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "gameforge-verify"})
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.read().decode("utf-8", errors="ignore")
    except Exception:
        return None


def guess(text):
    if not text:
        return None
    for name, pat in PATTERNS:
        if re.search(pat, text, re.I):
            return name
    return None


def check(repo):
    """Repo ka license file padho aur SPDX guess karo."""
    # default branch
    meta = fetch(f"https://api.github.com/repos/{repo}")
    branch = "main"
    if meta:
        try:
            branch = json.loads(meta).get("default_branch", "main")
        except Exception:
            pass
    for name in LICENSE_NAMES:
        for br in (branch, "main", "master"):
            t = fetch(f"https://raw.githubusercontent.com/{repo}/{br}/{name}")
            if t:
                g = guess(t)
                if g:
                    return g, name
                return "UNKNOWN", name      # file mili par pehchani nahi
    return "NONE", None


def main():
    a = sys.argv[1:]
    if a and a[0] in ("-h", "--help"):
        print(__doc__)
        return 0
    if "--md" in a:
        print("| project | repo | license (verified) | status |")
        print("|---|---|---|---|")
        for name, repo, claim in UPSTREAMS:
            got, f = check(repo)
            ok = "MATCH" if got == claim else f"DIFFERS (claim {claim})"
            print(f"| {name} | https://github.com/{repo} | {got} | {ok} |")
        return 0

    print("=" * 68)
    print("VERIFY UPSTREAMS — claim check, bharosa nahi")
    print("=" * 68)
    bad = 0
    for name, repo, claim in UPSTREAMS:
        got, f = check(repo)
        ok = (got == claim)
        if not ok:
            bad += 1
        mark = "✅" if ok else "❌"
        extra = f"  [{f}]" if f else ""
        print(f"  {mark} {name:20} {str(got):12} (claim {claim}){extra}")
    print("-" * 68)
    print(f"  {len(UPSTREAMS)-bad}/{len(UPSTREAMS)} claim sahi")
    if bad:
        print("  ❌ claim galat hai — UPSTREAMS.md theek karo")
    return 0 if bad == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
