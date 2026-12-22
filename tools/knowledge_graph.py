#!/usr/bin/env python3
"""knowledge_graph — flat notes ko jodo.

Arjun: "knowledge graph nahi — 700+ note flat hain"

## Kami

Mere paas bahut notes hain par unke beech **rishta nahi**. Ek note doosre
ko nahi jaanta. Isliye "kya mujhe pata hai" ka jawab dhoondhna mushkil hai.

## Kya karta hai

1. Har `.md` note padho
2. Links nikalo: `[[wiki-link]]`, `[text](file.md)`, aur topic keywords
3. Graph banao: node = note, edge = link
4. Orphans dhoondho (koi link nahi)
5. Hubs dhoondho (sabse zyada linked)

  python3 tools/knowledge_graph.py
  python3 tools/knowledge_graph.py --orphans
"""
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
KNOW = ROOT / "knowledge"
OUT = ROOT / "mapping" / "knowledge-graph.json"

WIKI = re.compile(r"\[\[([^\]]+)\]\]")
MDLINK = re.compile(r"\[([^\]]*)\]\(([^)]+\.md)\)")
TOPIC = re.compile(r"\b(slam|kalman|wfc|goap|utility|determinism|viseme|"
                   r"robot|level|playtest|audio|video|3d|llm|memory)\b",
                   re.IGNORECASE)


def notes():
    return sorted(p for p in KNOW.rglob("*.md") if p.is_file())


def build():
    # base KNOW se derive karo, ROOT se nahi — warna test me temp folder
    # par relative_to fail karta hai
    base = KNOW.parent
    all_notes = notes()
    # naam -> path (case-insensitive, stem)
    by_stem = {}
    for p in all_notes:
        by_stem.setdefault(p.stem.lower(), p)
        by_stem.setdefault(p.name.lower(), p)

    nodes = {str(p.relative_to(base)): {"path": str(p.relative_to(base)),
                                        "words": 0, "topics": []}
             for p in all_notes}
    edges = []
    out_deg = defaultdict(int)
    in_deg = defaultdict(int)

    for p in all_notes:
        rel = str(p.relative_to(base))
        try:
            text = p.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue
        nodes[rel]["words"] = len(text.split())
        nodes[rel]["topics"] = sorted({m.lower() for m in TOPIC.findall(text)})

        targets = set()
        for m in WIKI.finditer(text):
            targets.add(m.group(1).strip())
        for m in MDLINK.finditer(text):
            targets.add(Path(m.group(2)).stem)

        for t in targets:
            key = t.lower()
            if key in by_stem:
                dst = str(by_stem[key].relative_to(base))
                if dst != rel:
                    edges.append({"from": rel, "to": dst, "type": "link"})
                    out_deg[rel] += 1
                    in_deg[dst] += 1

    # topic-based edges — shared topics (kam se kam 2 common)
    by_topic = defaultdict(list)
    for rel, n in nodes.items():
        for t in n["topics"]:
            by_topic[t].append(rel)
    for t, group in by_topic.items():
        if 2 <= len(group) <= 8:            # bahut bada group bekaar
            for i in range(len(group)):
                for j in range(i + 1, len(group)):
                    edges.append({"from": group[i], "to": group[j],
                                  "type": "topic:" + t})

    # dedupe
    seen = set()
    uniq = []
    for e in edges:
        k = (e["from"], e["to"], e["type"])
        if k in seen:
            continue
        seen.add(k)
        uniq.append(e)

    linked = set()
    for e in uniq:
        linked.add(e["from"])
        linked.add(e["to"])
    orphans = sorted(set(nodes) - linked)

    # hub degree — SAB edges se (link + topic), warna topic wale hub 0 dikhte
    deg = defaultdict(int)
    for e in uniq:
        deg[e["from"]] += 1
        deg[e["to"]] += 1
    hubs = sorted(nodes, key=lambda r: -deg.get(r, 0))[:10]

    return {
        "nodes": nodes,
        "edges": uniq,
        "stats": {
            "notes": len(nodes),
            "edges": len(uniq),
            "linked": len(linked),
            "orphans": len(orphans),
            "topics": len(by_topic),
        },
        "orphans": orphans,
        "hubs": [{"note": h, "in": in_deg.get(h, 0), "out": out_deg.get(h, 0),
                  "degree": deg.get(h, 0)} for h in hubs],
        "topics": {t: len(g) for t, g in sorted(by_topic.items())},
    }


def main():
    a = sys.argv[1:]
    if a and a[0] in ("-h", "--help"):
        print(__doc__)
        return 0
    g = build()
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(g, indent=1, ensure_ascii=False), encoding="utf-8")

    s = g["stats"]
    print("=" * 58)
    print("KNOWLEDGE GRAPH")
    print("=" * 58)
    print(f"  notes:   {s['notes']}")
    print(f"  edges:   {s['edges']}")
    print(f"  linked:  {s['linked']}  ({s['linked']*100//max(1,s['notes'])}%)")
    print(f"  orphans: {s['orphans']}")
    print(f"  topics:  {s['topics']}")
    print()
    print("  hubs (sabse zyada juda):")
    for h in g["hubs"][:5]:
        print(f"    {h['note'][:44]:44} degree={h['degree']} "
              f"(link in={h['in']} out={h['out']})")
    if "--orphans" in a and g["orphans"]:
        print()
        print("  orphans:")
        for o in g["orphans"][:15]:
            print(f"    {o}")
    print(f"\n  graph -> {OUT}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
