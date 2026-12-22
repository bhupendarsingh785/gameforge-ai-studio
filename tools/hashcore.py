"""hashcore — SHA256 ka EK hi ghar.

## Kyun

`manifest.py` aur `selfguard.py` dono file hash karte the — **wahi kaam
do jagah**. Arjun ne kaha: "bahut tools ek hi kaam par lage hue hain,
alag-alag tarike se."

Ab hashing ek hi jagah hai. Dono yahan se lete hain. Agar hashing me bug
ho to **ek jagah** theek karna padega, do nahi.

## Kya deta hai

- `sha(path)`        — file ka SHA256 hex
- `scan(root, globs, skip)` — [{path, size, sha}]
- `diff(old, new)`   — gaya / chhota / khaali / badla / naya
"""
import hashlib
from pathlib import Path

CHUNK = 65536


def sha(path):
    """File ka SHA256 — chunked, badi file bhi chalti hai."""
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(CHUNK), b""):
            h.update(chunk)
    return h.hexdigest()


def scan(root, globs, skip_names=(), skip_dirs=("__pycache__", ".git",
                                                "node_modules", ".pytest_cache")):
    """
    Files ka snapshot — path, size, sha.

    @returns {rel_path: {sha, size}}
    """
    root = Path(root)
    out = {}
    seen = set()
    for pat in globs:
        for p in root.glob(pat):
            if not p.is_file():
                continue
            if p.name in skip_names:
                continue
            if any(d in p.parts for d in skip_dirs):
                continue
            rel = str(p.relative_to(root))
            if rel in seen:
                continue
            seen.add(rel)
            try:
                out[rel] = {"sha": sha(p), "size": p.stat().st_size}
            except OSError:
                continue
    return dict(sorted(out.items()))


def diff(old, new, shrink_ratio=0.6, min_size=200):
    """
    Do snapshot tulna karo.

    @returns {gone, emptied, shrunk, changed, added}
      gone    — file gayab (CRITICAL)
      emptied — 0 byte ho gayi (CRITICAL)
      shrunk  — 60% se zyada chhoti (WARN — sabse aam nuksan)
      changed — badli par size theek
      added   — nayi
    """
    gone, emptied, shrunk, changed = [], [], [], []
    for rel, rec in old.items():
        if rel not in new:
            gone.append(rel)
            continue
        size = new[rel]["size"]
        if size == 0 and rec["size"] > 0:
            emptied.append((rel, rec["size"]))
        elif rec["size"] > min_size and size < rec["size"] * shrink_ratio:
            shrunk.append((rel, rec["size"], size))
        elif new[rel]["sha"] != rec["sha"]:
            changed.append(rel)
    added = sorted(set(new) - set(old))
    return {"gone": gone, "emptied": emptied, "shrunk": shrunk,
            "changed": changed, "added": added}


def is_bad(d):
    """Koi CRITICAL ya WARN hai?"""
    return bool(d["gone"] or d["emptied"] or d["shrunk"])
