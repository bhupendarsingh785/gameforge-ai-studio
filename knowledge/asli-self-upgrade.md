# Asli self-upgrade — sandbox patch, test, promote/rollback

Tareekh: 2026-12-23 | Source level: A (implemented + naapa)

## Kyun — yahi asli gap tha

Arjun: *"yah abhi use level ka nahi hua jo automatic ho sake... Bina
koi insan matlab mujhe meri jyada jarurat na pade."*

Pehle system **sirf report** karta tha aur **proposal** deta tha. Khud
kuch theek nahi karta tha. Ab poora loop hai.

## `asei/selfupgrade.js`

```
detect -> patch -> SANDBOX copy -> apply -> POORA test suite
  -> pass?  -> backup real -> promote -> verify -> log
  -> fail?  -> discard sandbox -> bisect -> log
```

### Kaun se fix KHUD lagte hain (safe)

| fix | risk | kya karta hai |
|---|---|---|
| **trailing-ws** | zero | line ke aakhir ka space hatao |
| **use-strict** | low | IIFE me `'use strict'` jodo |
| **tabs** | zero | tab → 2 space |
| **blank-lines** | zero | 4+ blank → 3 |
| **var-to-const** | low | `var` jo kabhi reassign nahi hota |

**Nahi lagta:** logic change, rename, refactor, delete. Woh insaan ka
faisla hai — spec §8 "Human Approval".

### Naapa — kaam karta hai

```
detect: 16 safe fix mila
13 applied · 3 rejected
```

Aur safety:
```
❌ chhode (safety):
  var-to-const engine/ai/pathfind.js — test fail
  var-to-const engine/core.js — real repo test fail — ROLLBACK
  var-to-const engine/ai/planner.js — test fail
```

**`core.js` ka rollback hua** — sandbox me pass hua par real repo me
fail, to backup se wapas. Yeh safety ka asli test hai.

## ASLI BUG jo maine khud banaya

**Pehla version 7 test tod diya.**

`testSandbox()` sirf **5 core test** chalata tha:
```js
for t in test_advanced test_feel test_broadphase test_asei test_ml
```

`var → const` ne 7 aur test tode jo is list me nahi the —
`test_determinism`, `test_kalman_viseme`, `test_platform_nav`,
`test_properties`, `test_pyramid_ransac`, `test_robust_vision`,
`test_crossplatform`.

Woh changes **real repo me chale gaye** — kyunki sandbox verification
ne unhe "pass" bol diya.

### Fix — do cheez

1. **POORA suite** sandbox me (`tests/test_*.js`, 30 files)
2. **BATCH + BISECT** — saare fix ek saath try karo, ek test run.
   Fail ho to aadha-aadha karke culprit dhoondo.

One-by-one karna 20 fix × 42s = **840s** leta. Batch se ek run.

## Sabak — sabse zaroori

**Adhoora verification jhooth bolta hai.** Mere 5-test sandbox ne
"pass" kaha — par 7 test toot gaye the. Yeh wahi cheez hai jo spec §0
kehta hai: *"Passing a small test suite is not proof of correctness."*

**Aur:** maine apna hi system toda. Rollback ne bachaya — kyunki backup
promote se pehle liya tha. **Backup ke bina yeh disaster hota.**

## Kya abhi bhi nahi

| cheez | halat |
|---|---|
| **Logic fix** | nahi — sirf formatting/safe |
| **Auto-commit** | nahi — insaan commit karta hai |
| **Naya feature** | nahi — sirf existing improve |
| **Mutation score sudhaarna** | nahi |
| **Test likhna khud** | nahi |
| **Sandbox me poora audit** | nahi — sirf tests |
