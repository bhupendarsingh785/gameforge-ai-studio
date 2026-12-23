# Mutation commit ho gaya tha — sabse khatarnak bug

Tareekh: 2026-12-23 | Source level: A

## Kya hua

Poora audit (13 min, Chromium ke saath) chalaya:

```
44 PASS · 7 FAIL
❌ manifest + SHA256   BADLA  engine/ai/posegraph.js
❌ system-check page   RANSAC ERROR
❌ test_coverage_gaps  67/69 pass
```

**Teen alag jagah fail — par root cause EK tha: mutation code me commit
ho gaya tha.**

## Kaise

`mutate.js` source file likhta hai. Agar process **SIGKILL** se mare
(audit ka 280s timeout `kill()` bhejta hai), to:

- `finally` nahi chalta
- `process.on('exit')` nahi chalta
- `SIGTERM` handler nahi chalta

**SIGKILL catch nahi hota.** File mutated reh jaati hai.

Aur phir `git add -A` use **commit kar deta hai**.

## Kya mila commit me

| file | mutation | asar |
|---|---|---|
| `kalman.js` | `===` → `!==` | `x` hamesha `undefined` |
| `planner.js` | `<` → `<=` | key me `undefined:0;` jud gaya |
| `posegraph.js` | `>` → `>=`, `<` → `<=` | angle wrap + Jacobian galat |
| `ransac.js` | `>>>=` → `>>>` | RNG kaam hi nahi karta |
| `brain.js` | (leftover `.mutbak`) | — |

**`ransac.js` sabse bura:** `seed >>> 0` (bina `=`) kuch nahi karta —
random numbers badal hi nahi rahe the. Isliye RANSAC page par ERROR
deta raha tha.

## Fix — teen layer

### 1. Disk backup (SIGKILL-proof)

```js
fs.writeFileSync(fp + '.mutbak', orig);   // mutate se pehle
fs.writeFileSync(fp, mutated);
```

`process.on('exit')` SIGKILL par nahi chalta — par **disk par likhi file
rehti hai**. Har run ke shuru me:

```js
restoreLeftovers();   // koi bhi .mutbak mila to restore
```

### 2. Audit ke shuru me bhi restore

```python
restored = restore_leftovers()   # tools/audit.py main() me sabse pehle
```

### 3. PRE-COMMIT HOOK — asli guard

```bash
leftover=$(find . -name "*.mutbak" | head -1)
if [ -n "$leftover" ]; then
  echo "❌ COMMIT ROKA: mutation leftover mila"
  exit 1
fi
```

Plus har staged `.js` ko `require()` karke syntax check.

**Naapa:** hook ne turant `engine/physics.js.mutbak` pakda aur commit roka.

## Sabak

**Self-modifying tool ka apna safety net chahiye — aur woh net SIGKILL
proof hona chahiye.** Handler-based restore kaafi nahi.

**`git add -A` khatarnak hai** jab koi tool files likh raha ho. Pre-commit
hook hi asli guard hai.

**Ek mutation, teen jagah fail.** RANSAC ka `>>>=` → `>>>` page check,
deep check aur test suite — teeno me dikha, par root cause ek tha.

## Kya abhi bhi nahi

| cheez | halat |
|---|---|
| **Sandbox me mutation** | abhi asli files par (backup ke bharose) |
| **Mutation per-file timeout** | nahi |
| **CI me hook** | sirf local git hook |
