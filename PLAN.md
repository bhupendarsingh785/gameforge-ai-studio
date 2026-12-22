# Plan — kya sudharna, majbut karna, complete karna

Tareekh: 2026-12-22 | Base: intelligence_map 6.8/10, sab ceiling 7

## Abhi ki halat

```
spatial 7  logical 7  kinesthetic 7  interpersonal 7
intrapersonal 7  naturalistic 7  linguistic 7  musical 6
```

Har intelligence 7 par **ceiling** ki wajah se atki hai. Ceiling hatane
ke liye woh cheez **banani** padegi jo missing hai.

## Teen kaam — sabse bada asar

| # | kaam | kaun sa ceiling hatega | kitna kaam |
|---|---|---|---|
| **1** | **Kalman filter localization** | logical (SLAM/localization) | medium |
| **2** | **Viseme generator** (lip-sync) | musical (viseme) | small |
| **3** | **Knowledge graph** | naturalistic + intrapersonal | medium |

## 1. Kalman filter — position MAANNA band karo

**Abhi:** engine maan leta hai ki position pata hai. Asli robot me woh
**naapni** padti hai — noise ke saath.

**Karna:**
- `engine/ai/kalman.js` — 1D aur 2D Kalman filter
- Predict step: `x = Fx + Bu`, `P = FPF' + Q`
- Update step: `K = PH'(HPH'+R)^-1`, `x = x + K(z-Hx)`, `P = (I-KH)P`
- Test: noisy sensor se sach wapas mile

**Saboot:** position error girna chahiye (noisy -> smooth).

## 2. Viseme — audio se mouth shape

**Abhi:** audio bhav deta hai, par **mouth shape** nahi nikalta.
Robot lip-sync ke liye yeh chahiye (EveR-2 me 8 shape: a,e,i,o,u,eo,
consonant, firm-set).

**Karna:**
- `engine/viseme.js` — text/audio se viseme sequence
- Hindi varnamala ka map: स्वर (a, aa, i, ii, u, uu, e, ai, o, au),
  vyanjan (consonant — mouth closed/partial)
- Test: "namaste" -> n-a-m-a-s-t-e viseme

**Saboot:** har akshar ka viseme, duration ke saath.

## 3. Knowledge graph — flat notes ko jodo

**Abhi:** 700+ note hain par unke beech **rishta nahi**.

**Karna:**
- `tools/knowledge_graph.py` — notes padho, links nikalo
- Node = note, edge = `[[link]]` ya topic match
- Output: graph JSON + orphans list
- Test: orphan detect, cycle detect

**Saboot:** kitne node, kitne edge, kitne orphan.

## Kya NAHI karunga — saaf

- **3D (spatial ceiling)** — Gaussian Splatting implement karna bada kaam
  hai, is baar nahi
- **Walking (kinesthetic)** — ZMP sim me bhi mushkil, is baar nahi
- **Ethical/existential/aesthetic** — nayi intelligence, abhi nahi

Yeh teen **agle** plan me.

## Re-verify — kaise check karunga

1. Sab test chalao (JS + Python)
2. `intelligence_map.py` dobara — ceiling hata to score badha?
3. `audit.py` — 4-status
4. `manifest.py --check`
5. Godot me 12 genre
6. Sach likho: kya hua, kya nahi
