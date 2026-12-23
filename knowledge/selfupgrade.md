# Self-upgrade — Chromium se khud ko naapo aur sudharo

Tareekh: 2026-12-23 | Source level: A

## Kyun

Ab tak main test chalata tha aur **khud** faisla karta tha ki kya upgrade
karna hai. Yeh galat hai — mujhe apni kamzori **naap** se dhoondhni chahiye.

## 1. `tools/selfupgrade.js` — Chromium se khud ko naapo

Chromium kholo, har page chalao, har suite ka score naapo, kamzori
dhoondho, upgrade plan likho, rate track karo.

```
-- pages --
  ✅ demo           60 fps
  ✅ robot-lab      6 panel
  ✅ system-check   16 module, 16 pass
  ✅ system-test    79/79
     perf: 60 fps, p95 17.3ms, 0 long

-- suites --
  17 suite, sab 100%
```

Output: `mapping/selfupgrade.json` (snapshot + plan),
`mapping/upgrade-history.json` (rate).

## 2. ASLI SABAK — 100/100 jhooth tha

Pehle selfupgrade ne **SCORE: 100/100** diya. Sab pass tha.

**Par iska matlab yeh nahi ki test kuch pakadte hain.** Agar main code me
`>` ko `>=` kar doon aur test phir bhi pass ho — test bekaar hai.

## 3. `tools/mutate.js` — mutation testing

**Research:** DeMillo, Lipton, Sayward 1978 ("Hints on Test Data
Selection"), Jia & Harman 2011 (survey).

```
1. Code me chhota badlav karo (mutant)
2. Test chalao
3. Test FAIL -> mutant "killed" (achha test)
4. Test PASS -> mutant "survived" (kamzor test)

Mutation score = killed / total
```

15 mutation operators: `>`↔`>=`, `+`↔`-`, `*`↔`/`, `&&`↔`||`,
`true`↔`false`, `0`↔`1`, `===`↔`!==` ...

### Nateeja — pehla run

```
23/72 mutant killed = 32%
```

**Mere test 68% mutations nahi pakadte the.** Yeh asli naap hai.

### Kya galat tha

| # | problem |
|---|---|
| 1 | **Comments me bhi mutate ho raha tha** — woh code nahi, test pakad hi nahi sakta. Sirf score giraata tha. Fix: `inCommentOrString()` |
| 2 | **Global cap** — `--max 12` × 6 file = 72 par ruk jaata, isliye aakhri 3 files ko **0 mutant** mila (0/0 = bekaar naap). Fix: per-file cap |

### Killer tests likhe

`test_coverage_gaps.js` me exact-value assertions:

```
Box.right() === 13          (na ki "> 0")
touching overlap === false  (boundary — `>` vs `>=` pakadta)
penetration.x === 1         (exact)
Body default w === 0.6      (`||` vs `&&` pakadta)
solid default === true      (`!==` vs `===` pakadta)
Kalman default x === 0      (`=== undefined ? 0` pakadta)
negative q -> 0             (`q < 0` pakadta)
maxDepth 2 me 4-step nahi   (`>= maxDepth` pakadta)
```

### Sudhaar

| run | score |
|---|---|
| pehla | **32%** |
| mutator fix ke baad | 53% |
| killer tests ke baad | **56-63%** |

Planner 10% → 20%, Kalman 15% → 80%, physics 80%.

### Self-upgrade score ab honest

```
pehle:  100/100   (mutation include nahi tha)
ab:      87/100   (mutation 56% — weight 30%)
```

**Mutation sabse important weight hai** — kyunki test pass hona kaafi
nahi, unhe **kuch pakadna** bhi chahiye.

## 4. Upgrade plan (machine-readable)

```json
{
  "weak": [{ "kind": "mutation", "name": "test quality",
             "pct": 56, "detail": "20/36 mutant killed — test kamzor" }],
  "plan": [{ "target": "tests", "priority": 44,
             "action": "surviving mutations ke liye exact-value assertion likho" }]
}
```

## Kya abhi bhi nahi — saach

| cheez | halat |
|---|---|
| **Mutation score 70%+** | 56% — baaki kaam bacha hai |
| **Planner mutation** | 20% — sabse kamzor |
| **Browser mutation** | DOM code ka mutation nahi |
| **Auto-fix** | plan likhta hai, khud fix nahi karta |

## Kya pakka, kya nahi

- **Pakka:** mutation testing chalta hai, 56% score
- **Pakka:** 32% → 56% sudhaar naapa hua
- **Pakka:** self-upgrade score ab 87/100 (honest)
- **Nahi pakka:** 70% tak pahunchne me kitna kaam
