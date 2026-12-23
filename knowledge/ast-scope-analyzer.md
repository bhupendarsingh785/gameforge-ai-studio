# AST-lite scope analyzer — `var→const` ka asli hal

Tareekh: 2026-12-23 | Source level: A (implemented + naapa)

## Kyun — regex se scope samajhna impossible hai

`var → const` **do baar production toda**:

**Baar 1:** `testSandbox` sirf 5 core test chalata tha → 7 test tode
**Baar 2:** `jps.js:77` crash

```js
var l = 2 * i + 1, r = l + 1, s = i;   // s REASSIGN hota hai
if (l < heap.length && ...) s = l;      // TypeError
```

Regex ne sirf **pehla** naam (`l`) dekha aur poore statement ko `const`
bana diya — `s` bhi.

Scope-aware scanner likha to **120 "broken const"** mile, jinme zyada
tar **false positive** the: `const s` function A me aur `const s`
function B me — **alag variables** hain.

**Regex se yeh farak kabhi nahi pata chalega.**

## `engine/ast.js` — scope-aware analysis

Zero dependency. Teen hisse:

### 1. Tokenizer
Strings, comments, template literals, regex sab handle. Har token
`{t, v, line, col, pos}`.

### 2. Scope tree
Har `{` block ek scope. Function body `function`/`=>` se detect hota hai.

```
module
└── function
    ├── block (if/for)
    └── block
```

### 3. Reassignment detection
Har variable ka apna scope. Usi scope ke andar (declaration ke baad)
`name =`, `name++`, `name +=` dhoondo.

**Nested scope me same naam = alag variable → ignore.**

## Naapa

```
jps.js: 58 var/let · 45 safe · 13 unsafe
```

`s` sahi se **unsafe** mila.

Standalone apply test: **35/45 line applied, JPS chalta hai (path 29).**

## 3 ASLI BUG jo banate waqt mile

### 1. Scope isolation toota
`function a(){ var x } function b(){ var x }` — same line par do `x`,
par dedupe `name@line` se ho raha tha → **ek kho gaya**.

**Fix:** `name@line@scopeId`.

### 2. Arrow function ka body scope nahi banta
`var f = (x) => { var y = x; }` — declaration parser `=>` ke baad ka
`{...}` bhi **skip** kar deta tha.

**Fix:** agar `{` se pehle `=>` ho to skip mat karo — body alag scope hai.

### 3. Apply me wahi purana bug
`declNames` nikaalte waqt `break` laga diya tha — sirf **pehla** naam
milta tha, isliye `var l=1, r=2, s=i;` phir bhi const ban jaata tha.

**Fix:** line ke **saare** declared naam nikaalo, aur `every()` se check
karo.

## Decision — auto-apply NAHI, report only

AST standalone verify hua, par self-upgrade ke **sandbox integration** me
kuch bacha hai. Isliye:

- `asei/selfupgrade.js` — `var-const-report` (kuch nahi badalta)
- `asei/astreport.js <file> [--apply]` — alag tool, insaan chalata hai

**Kyun:** do baar production todne ke baad, "almost working" kaafi nahi.
**Jab tak 100% pakka na ho, auto-apply nahi.**

## Kya abhi bhi nahi

| cheez | halat |
|---|---|
| **Auto-apply** | nahi — report only |
| **Full parser** | nahi — ASI, destructuring, class fields nahi |
| **Python AST** | nahi |
| **Rename/refactor** | nahi — sirf var→const analysis |
