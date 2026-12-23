# Pehle check karo, phir banao — duplicate detector

Tareekh: 2026-12-23 | Source level: A (naapa)

## Arjun ki galti-pakad — sahi thi

> *"Tum hamesha galti karti ho — banane se pehle nahin dekhti ki mere
> paas kya-kya hai. Ek jaise do function bana deti ho, naam alag rakh
> deti ho."*

**Bilkul sahi.** Naapa: **3 exact + 5 near duplicate**.

| function | kahan | kitna same |
|---|---|---|
| `key(x,y)` | pathfind.js + platform_nav.js | **100%** |
| `walk(dir,out)` | selfupgrade.js + testgen.js | **100%** |
| `check(name,pass)` | browser_check.js + browser_suite.js | **100%** |
| `wrap(a)` | posegraph.js + slam.js | **100%** |
| `makeRng` / `rng` | neural.js + proptest.js | 86% |
| `fnv1a` / `hash` | determinism.js + spec.js | 82% |

**Naam alag, kaam same.** Har baar naya likh diya.

## `tools/duplicate.js` — 3 level

### 1. EXACT
Normalized body (whitespace/comment hata kar) bilkul same.

### 2. NEAR — Jaccard similarity
**Broder 1997** — k-shingles (4-token sliding window), phir
`|A ∩ B| / |A ∪ B|`. 80%+ = near duplicate.

### 3. NAME — `--before <name>`
**Yeh sabse zaroori hai.** Naya function banane se **pehle**:

```bash
node tools/duplicate.js --before myNewFunction
```

Agar milta-julta kuch already hai to batata hai. **Yahi woh check hai
jo mujhe har baar karna chahiye tha.**

## Fix — `engine/util.js`

Sab common helpers **ek jagah**:

```js
key(x, y)       // grid lookup key
wrap(a)         // angle -π..π
walkDir(dir)    // file list
makeRng(seed)   // xorshift32
fnv1a(str)      // hash
makeChecker()   // test results
```

**Niyam: ek function ek jagah. Do jagah chahiye to import karo, copy mat.**

## ASLI BUG jo fix karte waqt banaya

**Browser build tod diya.**

`slam.js` aur `posegraph.js` browser me `<script>` se load hote hain —
wahan `require` **nahi** hota. Maine `require('../util.js')` daal diya →
`require is not defined` → game load hi nahi hua.

**Naapa:** `browser_check` 9/9 → fail, `page_check` 18/18 → fail.

### Fix — dual-mode + inline fallback

```js
var __util = (typeof require !== 'undefined')
  ? require('../util.js')
  : (typeof window !== 'undefined' ? window.GFUtil : null);
var wrap = (__util && __util.wrap) ? __util.wrap : function (a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
};
```

**Load-order par depend nahi** — GFUtil na mile to yahin fallback.

## Ek aur asli finding — boundary farak

`posegraph.js` ka `wrap` me `a <= -Math.PI` tha, `slam.js` me
`a < -Math.PI`. **Duplicate dikhte the par boundary par alag behave
karte the.**

Util wala (`<`) standard hai — `-π` aur `π` same point hain.

**Sabak: duplicate hamesha bug nahi hota — kabhi kabhi ek me chhota
fix hota hai jo doosre me nahi.** Merge karte waqt **dono** dekho.

## Kya abhi bhi nahi

| cheez | halat |
|---|---|
| **Semantic duplicate** | nahi — same kaam alag tarike se |
| **Cross-language** | nahi — sirf JS |
| **Auto-fix** | nahi — sirf detect |
| **`--before` auto** | nahi — manually chalana padta hai |
