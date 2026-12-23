# var→const ne production toda — do baar

Tareekh: 2026-12-23 | Source level: A (naapa)

## Kya hua

Self-upgrade me `var → const` auto-fix joda. **Do baar production toda.**

### Baar 1 — 7 test

`testSandbox()` sirf 5 core test chalata tha. `var → const` ne 7 aur
tode jo list me nahi the, aur woh real repo me chale gaye.

### Baar 2 — jps.js crash

```js
const l = 2 * i + 1, r = l + 1, s = i;   // ❌ s reassign hota hai
if (l < heap.length && heap[l].f < heap[s].f) s = l;
// TypeError: Assignment to constant variable
```

**Detector sirf PEHLA naam check karta tha** (`l` — safe), aur poore
statement ko `const` bana deta tha — `s` bhi, jo reassign hota hai.

## Kaise pakda

- Baar 1: **poora test suite** chalaya (30 file) — 7 fail
- Baar 2: **system-test.html** Chromium me — 79/79 → 77/79

Node tests **nahi** pakde — kyunki koi bhi test JPS ko actually nahi
chalata tha.

## Fix — teen layer

### 1. Module smoke test

`tests/test_modules.js` — **har engine module load + basic operation**.
41 assertion. Ab JPS ka crash turant pakda jayega.

### 2. Poore suite sandbox me

`testSandbox()` ab `tests/test_*.js` — 31 file.

### 3. var→const HATA DIYA

```js
// 4. var -> const — HATA DIYA
// Naapa: jps.js crash, system-test 79/79 -> 77/79
// SABAK: fayda STYLE, nuksan PRODUCTION CRASH. Risk-reward ulta.
```

## Sabak — sabse important

**Style fix ke liye production crash ka risk nahi lena chahiye.**

`var → const` se code "better" dikhta hai. Par:
- Fayda: style, immutability hint
- Nuksan: production crash, 2 test fail, debugging time

**Reward bahut chhota, risk bahut bada.**

## Aur — regex se scope samajhna impossible hai

Maine scope-aware scanner likhne ki koshish ki — **120 "broken const"**
mile, jinme se zyada tar **false positive** the (alag function me same
naam).

`const s` function A me aur `const s` function B me — **alag variables**
hain. Regex se yeh farak nahi pata chalta.

**Proper AST parser chahiye** — regex se nahi hota.

## Kya abhi bhi nahi

| cheez | halat |
|---|---|
| **var→const** | hata diya — AST parser ke bina safe nahi |
| **AST parser** | nahi |
| **Scope-aware analysis** | nahi |
| **Logic fix** | nahi — sirf formatting |
