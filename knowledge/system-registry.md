# System registry — sab kuch ek jagah

Tareekh: 2026-12-23 | Source level: A (naapa)

## Arjun ka sawal

> *"Ise connect karo, sorry — proposed you ka hisaab rakhna, kaun-kaun si
> report connect hai kya kya hai sab kuchh, computer tarike se hona
> chahiye."*

Matlab: **ek hi jagah** dikhe ki kya-kya hai, kahan juda hai, kahan
nahi. Haath se list nahi — **automated**.

## `tools/registry.js`

Char cheez track karta hai:

### 1. REPOS
```
33 GitHub · 2 connected
  ✅ seetal-llm              PUBLIC   2026-12-23
  ✅ gameforge-ai-studio     PUBLIC   2026-12-23
     seetal-trader           PUBLIC   2026-12-23
     seetal-memory           PRIVATE  2026-12-23
     ...
```

`--connect <repo>` se naya repo jodta hai — clone karke dekhta hai kya hai.

### 2. REPORTS — kaun si report, kaun banata hai
```
24 report (mapping/ me)
  mapping/acceptance.json     ← accept.js
  mapping/deepscan.json       ← deepscan.js
  mapping/duplicate.json      ← duplicate.js
  mapping/risk.json           ← risk.js
  ...
```

**Yeh woh hisaab hai jo Arjun maang raha tha** — kaun si report kahan se
aati hai.

### 3. TOOLS
```
37 tool · audit 28 · auto 13 · helper 7
```

### 4. ORPHAN — jo kisi se juda nahi
```
✅ koi orphan nahi — sab juda hua
```

## HELPERS ka farak

7 tool **helper** hain — standalone nahi, dusre tool se chalte hain:

| helper | kaun chalata hai |
|---|---|
| `coverage.py` | `coverage_check.py` |
| `hashcore.py` | `hashcore` tool |
| `knowledge_graph.py` | graph builder |
| `ghcollect.py` | network collector |
| `verify_upstreams.py` | license check |
| `safety.js` | `selfupgrade.js`, `orchestrator.js` |
| `astreport.js` | manual CLI |

**Inhe "orphan" ginna galat tha** — pehle list me aa rahe the. Ab alag.

## Naapa

```
33 repo · 2 connected · 24 report · 37 tool
28 audit me · 13 auto me · 7 helper · 0 orphan
```

## Ekikrit — kahan juda

| jagah | kaise |
|---|---|
| `tools/audit.py` | "registry (sab juda?)" row |
| `asei/auto.js` | 14th step |
| `mapping/registry.json` | poora ledger |

## Naya repo kaise jode

```bash
node tools/registry.js --connect seetal-llm
```

Yeh:
1. Repo clone karta hai (temp me)
2. File count, README summary nikalta hai
3. `mapping/registry.json` me likhta hai

## Kya abhi bhi nahi

| cheez | halat |
|---|---|
| **Auto-connect naye repo** | nahi — manually `--connect` |
| **Repo ke andar ka code scan** | nahi — sirf metadata |
| **Cross-repo dependency** | nahi — kaun kis par depend |
| **seetal-llm me content** | khaali hai (README + LICENSE) |
