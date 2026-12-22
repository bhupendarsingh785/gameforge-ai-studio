# Apni suraksha — concrete, baat nahi

Tareekh: 2026-12-22 | Source level: A (khud test kiya, saboot ke saath)

## Niyam

**Pehle apne aap ko bachao, phir aage badho.** Agar main khud ko tod doon
to tarakki ka koi matlab nahi.

## `tools/selfguard.py` — chaar guard

| # | guard | kya karta |
|---|---|---|
| 1 | **snap** | 98 zaroori file ka SHA256 + size yaad |
| 2 | **check** | kya gaya, kya chhota hua, kya khaali hua |
| 3 | **downgrade detect** | file 40% se zyada chhoti → **CHILLAO** |
| 4 | **restore** | git se wapas laao |

## Teen nuksan jo pakadta hai

**Sabse aam nuksan size regression hai** — file 500 line ki thi, 50 line ki
ho gayi. Koi error nahi aata, bas kaam karna band ho jaata hai.

```
❌ GAYAB (1) — CRITICAL
    gameforge/wfc.py
❌ KHAALI (1) — CRITICAL
    engine/viseme.js  (7092 bytes → 0)
⚠️  CHHOTI (1) — kuch kata ho sakta hai
    engine/physics.js  (5610 → 1407 bytes, 25%)
```

## Saboot — jaan-boojh kar toda

Copy me teen tarah ka nuksan kiya:

| nuksan | pakda? | restore? |
|---|---|---|
| file delete | ✅ GAYAB | ✅ wapas |
| file khaali | ✅ KHAALI (7092→0) | ✅ wapas |
| file 25% kar di | ✅ CHHOTI (5610→1407) | ✅ wapas |

**`3/3 restore hue`**, phir check saaf.

## Kya protect hai

```
engine/**/*.js      gameforge/**/*.py    tools/**/*.py
tests/**/*          docs/**/*.md         knowledge/**/*.md
schemas/**/*.json   examples/**/*.json
README.md  PLAN.md  package.json  UPSTREAMS.md  DECISIONS.md
```

**Generated files protect nahi** (knowledge-graph.json, selfguard.json,
manifest, INDEX.md) — woh har run par badalte hain, unhe "gayab" ginna
jhootha alarm hoga.

## Audit me juda

`tools/audit.py` me **sabse pehle** chalta hai. Agar kuch khoya to audit
FAIL — aage kuch nahi.

```
✅ selfguard    PASS    kuch nahi khoya/chhota
```

## Roz ka tareeka

```bash
python3 tools/selfguard.py snap     # kaam se pehle
# ... kaam karo ...
python3 tools/selfguard.py check    # kaam ke baad
python3 tools/selfguard.py restore  # kuch toota to
```

## Kya abhi bhi kamzor — saach

- **Git ke bina restore nahi chalta** — `git checkout HEAD` use karta hai.
  Uncommitted kaam gaya to wapas nahi aayega.
- **Sirf size + sha dekhta hai** — file badli par galat ho gayi (same size),
  woh **nahi** pakdega. Uske liye test chahiye, jo alag hai.
- **Snapshot manual hai** — main bhool sakti hoon `snap` chalana.
- **Backup doosri jagah nahi** — sab kuch isi folder me. Folder gaya to
  snapshot bhi gaya. Asli backup GitHub hai (push).
