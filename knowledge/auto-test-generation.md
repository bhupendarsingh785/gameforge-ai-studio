# Test generation — system khud test likhta hai

Tareekh: 2026-12-23 | Source level: A (implemented + naapa)

## Kyun — sabse bada bacha hua gap

System problem **dhoond** sakta tha (deepscan), **theek** kar sakta tha
(selfupgrade), par **test likh nahi sakta** tha. Naya code aaye to uske
liye test koi nahi likhta.

Ab `asei/testgen.js` khud likhta hai.

## Research — property-based testing

**Claessen & Hughes 2000 — QuickCheck.** Idea: example-based test ki
jagah **property** likho, aur machine khud inputs generate kare.

| property | kya check |
|---|---|
| **no crash** | 6 valid input se crash na ho |
| **deterministic** | same input = same output |
| **type stable** | return type badal na jaye |
| **no NaN** | arithmetic na toote |

## Sabse mushkil — sahi INPUT dena

**Pehla version fail hua.** Random input deta tha (number, string,
array) — par `posegraph.solve` ko graph object chahiye,
`slam.inverse` ko matrix. Random garbage se **15/108 "crash"** aaye —
woh bug nahi, **galat test** the.

### Fix — input shape inference

Function ke **source** se samjho use kya chahiye:

```
p.x / p.y          -> {x, y}
pairs.length       -> [{x1,y1,x2,y2}, ...]
M[i].slice         -> 2D matrix
graph.edges        -> graph object
naam "w"/"h"/"n"   -> positive integer
naam "grid"        -> 2D 0/1 grid
naam "img"         -> Uint8ClampedArray
```

**Aur skip:** agar shape confidently infer na ho, test **likho hi nahi**.
Jhooth se behtar khamoshi.

## Naapa

```
31 module · 108 function · 35 checked
35 pass · 0 fail
```

## 4 ASLI BUG jo testgen ne pakde

### 1. `slam.chi2(-4.5)` → NaN

```js
var t = 1 - 2 / (9 * d) + z * Math.sqrt(2 / (9 * d));
// d negative -> Math.sqrt(negative) -> NaN
```
**Fix:** `if (d <= 0) return 0;`

### 2. `ransac.pointError({}, {})` → NaN

```js
var q = apply(M, p.x1, p.y1);   // p.x1 undefined -> NaN
```
**Fix:** missing fields par `Infinity` (deliberate sentinel).

### 3. `features.icAngle` — 5 NaN

Mera **pehla guard hi galat tha** — `img`, `x`, `y` likha jabki asli
params `g`, `w`, `h`, `kp` hain. **Undefined reference.**
Test ne turant pakda.

### 4. `features.icAngle` — fractional coordinates

```js
var I = g[y * w + x];   // x = 2.7 -> g[2.7] = undefined -> NaN
```
**Fix:** `Math.round(kp.x)`, `Math.round(kp.y)`.

## Ek aur bug — import side effect

`testgen --json` ka output **RL BENCHMARK** se shuru ho raha tha.

**Wajah:** `engine/ml/bench.js` aur `train.js` `require()` karte hi poora
benchmark/training chala dete the.

**Yeh spec §20 rule 2 ka violation hai:** *"Imports must not trigger
hidden side effects."* Mera apna `rules.js` yeh nahi pakad paya kyunki
woh CLI files skip karta hai.

**Fix:** `if (require.main === module) { ... }`

## Sabak

**Test likhna test chalane se zyada mushkil hai.** Sahi input generate
karna asli kaam hai — warna test jhooth bolta hai.

**Skip karna imandaari hai.** 108 function me se 35 hi test kiye — baaki
ki shape pata nahi thi. "35 checked, 73 skipped" sach hai; "108 checked,
0 fail" jhooth hota.

**Apna guard bhi galat ho sakta hai.** `icAngle` ka guard `img`/`x`/`y`
reference kar raha tha jo exist hi nahi karte — test ne pakda.

## Kya abhi bhi nahi

| cheez | halat |
|---|---|
| **Test file likhna disk par** | nahi — sirf chala kar report |
| **Edge case generation** | nahi — sirf random |
| **Assertion generation** | nahi — sirf property |
| **Coverage-driven** | nahi |
| **Regression test auto-add** | nahi |
