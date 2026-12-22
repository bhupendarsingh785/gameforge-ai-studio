#!/usr/bin/env python3
"""ghcollect — GitHub se multi-domain knowledge collect karo.

Arjun: "pura GitHub padh kar daal do, sirf gaming nahi, har tarike ka data"

## Sach pehle

GitHub par 400M+ repos hain — unhe "poora padhna" mumkin nahi. Jo mumkin
hai woh yeh: **systematic collection** — har domain me sabse zyada stars
wale repos dhoondho, unka license/description/language record karo, aur
ek reusable knowledge base banao. Ise jitni baar chaho dobara chala sakte ho.

## Kaise

GitHub Search API (free, bina token ke 60 req/hour). Har domain ke liye
top repos, stars ke hisaab se. Output: JSON + Markdown index.

  python3 tools/ghcollect.py                 # sab domain
  python3 tools/ghcollect.py --domain vision # ek domain
  python3 tools/ghcollect.py --list          # domain list
"""
import json
import urllib.parse
import sys
import time
import urllib.request
import urllib.error
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "knowledge" / "github-collected"

# ── domains — har ek me 2-3 query ────────────────────────────────────
DOMAINS = {
    "video": ["video generation diffusion", "video editing ffmpeg pipeline",
              "text to video model"],
    "audio": ["text to speech neural", "voice cloning TTS",
              "audio synthesis music generation"],
    "3d": ["3d generation mesh", "text to 3d model", "gaussian splatting 3d"],
    "vision": ["image generation diffusion", "object detection yolo",
               "image segmentation"],
    "llm": ["large language model inference", "llm agent framework",
            "rag retrieval augmented generation"],
    "training": ["deep learning training framework", "reinforcement learning library",
                 "fine tuning llm lora"],
    "data": ["data pipeline etl", "vector database", "dataset tools"],
    "decision": ["decision making planning algorithm", "optimization solver",
                 "reinforcement learning planning"],
    "memory": ["memory system ai agent", "knowledge graph", "embedding search"],
    "game": ["game engine open source", "procedural generation",
             "game ai behavior tree"],
    "robotics": ["robot simulation", "motion planning", "slam"],
    "science": ["physics simulation", "computational chemistry", "bioinformatics"],
}

API = "https://api.github.com/search/repositories"


def fetch(query, per_page=8):
    url = (f"{API}?q={urllib.parse.quote(query)}"
           f"&sort=stars&order=desc&per_page={per_page}")
    req = urllib.request.Request(url, headers={
        "Accept": "application/vnd.github+json",
        "User-Agent": "seetal-ghcollect",
    })
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        if e.code == 403:
            return {"error": "rate limit — 1 hour baad try karo"}
        return {"error": f"HTTP {e.code}"}
    except Exception as e:
        return {"error": type(e).__name__}


def collect(domain, queries):
    """Ek domain ke liye repos collect karo."""
    found = {}
    for q in queries:
        d = fetch(q)
        if "error" in d:
            return {"error": d["error"]}
        for r in d.get("items", []):
            full = r["full_name"]
            if full in found:
                continue
            found[full] = {
                "repo": full,
                "stars": r["stargazers_count"],
                "lang": r.get("language"),
                "license": (r.get("license") or {}).get("spdx_id", "NONE"),
                "desc": (r.get("description") or "")[:160],
                "url": r["html_url"],
                "topics": r.get("topics", [])[:6],
                "query": q,
            }
        time.sleep(0.7)          # rate limit se bacho
    return {"repos": sorted(found.values(),
                            key=lambda x: -x["stars"])}


def main():
    a = sys.argv[1:]
    if "--list" in a:
        for k, v in DOMAINS.items():
            print(f"  {k:12} {len(v)} query")
        return 0

    domain = None
    if "--domain" in a:
        i = a.index("--domain")
        domain = a[i + 1] if i + 1 < len(a) else None

    OUT.mkdir(parents=True, exist_ok=True)
    todo = {domain: DOMAINS[domain]} if domain in DOMAINS else DOMAINS

    results = {}
    for name, queries in todo.items():
        print(f"  {name}...", end=" ", flush=True)
        r = collect(name, queries)
        results[name] = r
        if "error" in r:
            print("❌", r["error"])
        else:
            print(f"✅ {len(r['repos'])} repo")

    # save
    stamp = time.strftime("%Y-%m-%d")
    jf = OUT / f"github-{stamp}.json"
    existing = {}
    if jf.exists():
        try:
            existing = json.loads(jf.read_text(encoding="utf-8"))
        except Exception:
            existing = {}
    existing.update(results)
    jf.write_text(json.dumps(existing, indent=1, ensure_ascii=False),
                  encoding="utf-8")

    # markdown index
    lines = [f"# GitHub collected — {stamp}", "",
             "Multi-domain collection. Har domain me top repos, stars ke hisaab se.",
             ""]
    total = 0
    for name in sorted(existing):
        r = existing[name]
        if "error" in r:
            lines.append(f"## {name} — ❌ {r['error']}")
            continue
        repos = r["repos"]
        total += len(repos)
        lines.append(f"## {name} ({len(repos)})")
        lines.append("")
        lines.append("| stars | repo | lang | license | kya |")
        lines.append("|---|---|---|---|---|")
        for x in repos[:10]:
            lic = x["license"] if x["license"] != "NONE" else "**NONE**"
            lines.append(f"| {x['stars']:,} | `{x['repo']}` | {x['lang'] or '-'} "
                         f"| {lic} | {x['desc'][:70]} |")
        lines.append("")
    lines.insert(3, f"**Total: {total} repos**\n")
    (OUT / "INDEX.md").write_text("\n".join(lines), encoding="utf-8")

    print(f"\n  {total} repo → {jf}")
    print(f"  index → {OUT / 'INDEX.md'}")
    return 0


if __name__ == "__main__":
    import urllib.parse
    sys.exit(main())
