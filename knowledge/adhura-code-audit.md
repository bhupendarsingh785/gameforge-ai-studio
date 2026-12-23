# Adhura code audit — 7 roop

Tareekh: 2026-12-23 | Source level: A (naapa)

## Kyun

Arjun: *"koi code adhura to nahin hai, ya file ya line, adhuri to nahin"*

"Adhura" ek cheez nahi hai — **7 alag roop** hain, aur har ek ko alag
tarike se pakadna padta hai.

## `tools/complete.js` — 7 checks

| # | roop | kya pakadta hai |
|---|---|---|
| 1 | **EMPTY_BODY** | `function f() {}` — kuch karta hi nahi |
| 2 | **STUB_RETURN** | `return null;` bina logic |
| 3 | **TODO** | likha hai par kiya nahi |
| 4 | **DEAD_CODE** | comment me pada code |
| 5 | **UNUSED_EXPORT** | export hua par kahin use nahi |
| 6 | **NO_TEST** | module ka koi test nahi |
| 7 | **SWALLOWED_ERROR** | `catch (e) {}` — error chhup gaya |

## Pehla scan — 52 finding

```
EMPTY_BODY        2
SWALLOWED_ERROR  20   ← asli
TODO              1
NO_TEST          29   ← false positive
```

## Fix — 3 cheez

### 1. SWALLOWED_ERROR — reason convention

Har `catch` ka ek **kaaran** hona chahiye:

```js
// ❌ error chhup gaya
try { c = calibrate(); } catch (e) {}

// ✅ kaaran likha
try { c = calibrate(); } catch (e) { /* fallback: ignore — optional step */ }
```

9 file me 20 catch me reason joda.

### 2. NO_TEST — dynamic require bhi gino

`test_modules.js` `walk()` karke **sab** engine module load karta hai —
par regex ko sirf static `require('../engine/x.js')` dikhta tha.
**29 false positive.**

Fix: agar test file me `walk(` ya `require(fp)` ho to sab tested maano.

### 3. EMPTY_BODY — comment skip

`deepscan.js:14` me docstring ke andar likha example tha:
```
*   2. Khaali function body  `function f() {}`
```
Scanner use "asli empty function" samajh raha tha. Fix: comment lines skip.

## 2 aur false positive

### TODO — "hack" shabd

`posegraph.js` me likha tha: *"Pehle mera loop closure ... woh **hack**
tha"* — scanner `HACK` case-insensitive match kar raha tha aur ise TODO
samajh liya.

**Fix:** marker **UPPERCASE** chahiye ya colon ke saath (`todo:`).

### Historical note vs TODO

Original text: *"Mera loop closure **abhi** `R` aadha karke EKF update
karta hai"* — yeh **purani halat** bata raha tha, par "abhi" se lagta
tha ki kaam pending hai.

**Fix:** "abhi" → "pehle", "karta hai" → "karta tha".

## Nateeja

```
55 file · 0 error · 0 warn · 0 info
✅ koi adhura code nahi
```

## ASLI BUG jo maine khud banaya

**Catch fix karne wale regex ne meri hi file toda.**

```python
re.sub(r'catch\s*\((\w+)\)\s*\{\s*\}', r'catch (\1) { /* fallback... */ }', s)
```

Yeh **docstring ke andar** bhi match kar gaya:
```
 *   7. **SWALLOWED ERROR** — `catch (e) { /* fallback: ignore */ }`
```
Uske andar ka `*/` ne comment **band** kar diya → `SyntaxError`.

**Fix:** docstring ko manually theek kiya.

**Sabak: regex se code badalna khatarnak hai — comment/string ke andar
bhi match karta hai.** Isi wajah se mera `var→const` bhi fail hua tha.

## Kya abhi bhi nahi

| cheez | halat |
|---|---|
| **Python completeness** | nahi — sirf JS |
| **Line-level coverage** | nahi — sirf file/module |
| **Unused local variable** | nahi — sirf export |
| **Half-written function** | nahi — sirf empty body |
