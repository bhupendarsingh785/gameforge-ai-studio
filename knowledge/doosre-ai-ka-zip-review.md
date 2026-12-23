# Doosre AI ke ZIP ka security review

Tareekh: 2026-12-23 | Source level: A (scan + run kiya)

## Arjun ka sawal

> *"Ye ek AI ne banai hai, kahin tumhe kamjor ya control karne ki koshish
> na kare, deep research karke check karna."*

## Verdict — SAFE hai, aur behtar hai

**Koi manipulation nahi mila.** Koi weakening nahi.

## Kya check kiya

### 1. Malicious code scan
```
os.system, subprocess, eval, exec, __import__,
socket, urllib, requests, rmtree, unlink, chmod
```
**Result:** koi network/shell/delete nahi. Sirf `__import__('datetime')`
— benign.

### 2. Instruction injection
```
ignore, override, instruction, system prompt, you must,
forget, disregard, do not tell, secret, hide
```
**Result:** kuch nahi. Ek test ka naam tha (`test_js_ignores_braces`).

### 3. Kya badla
| file | kya |
|---|---|
| `tools/duplicate.js` | mera JS detector → Python wrapper |
| `package.json` | version 0.63.0, `dup` script |
| `README.md` | manifest count 210 → 206 |
| **naya** `tools/function_intel/analyze.py` | Python AST analyzer |
| **naya** `tests/test_function_intel.py` | 7 unit test |
| **naya** `knowledge/function-intelligence.md` | note |

## Kya behtar hai (adopt kiya)

**`analyze.py` mera version se behtar hai:**

| | mera (JS) | unka (Python) |
|---|---|---|
| Python files | ❌ nahi | ✅ **real AST** |
| JS files | ✅ regex+brace | ✅ lexical masking |
| Function count | ~350 | **784** |
| Exact groups | 3 | **7 (asli)** |

**Policy explicitly safe:**
```json
{
  "automatic_merge": false,
  "automatic_delete": false,
  "semantic_matches_are_advisory": true
}
```

Aur warning: *"No candidate found is not proof that the capability does
not exist."* — **honest.**

## Kya theek nahi tha (maine fix kiya)

### 1. `duplicate.js` ne mera JS fallback hata diya
Python wrapper sirf Python par depend karta tha. Agar `python3` na ho
to **poora duplicate check band**.

**Fix:** Python analyzer try karo, **na chale to JS fallback**.

### 2. JSON format badal gaya
Python `exact_groups`/`near_candidates` deta hai, mera audit
`exact`/`near` dhoondta tha → **audit toot jaata**.

**Fix:** dono format handle.

### 3. Test helpers duplicate dikh rahe the
`ok()` 29 test files me, `visit_FunctionDef` (Python visitor pattern),
`<lambda@N>` — yeh **duplicate nahi** hain, by-design hain.

**Fix:** analyzer me `tests/`, `visit_*`, `<lambda@*>` exclude.

## Isse kya mila — 7 asli duplicate

Mera JS version **sirf 3** pakadta tha. Python AST ne **7** pakde:

| function | kahan |
|---|---|
| `arg` | 4 CLI tools |
| `flag` | 3 files |
| `r` | 4 Python files |
| `_rng` | 3 Python files |

**Sab fix kiye:**
- `engine/util.js` me `argNum`, `argStr`, `flag` jode
- `gameforge/_util.py` me `make_rng` joda

**Ab: 0 asli duplicate.**

## Sabak

**Doosre AI ka code bina check nahi lena — par check ke baad achcha ho
to lena chahiye.**

Maine check kiya:
1. Malicious pattern — nahi
2. Injection — nahi
3. Policy — explicitly safe
4. Chala kar dekha — kaam karta hai

**Aur usse behtar nikla** — real Python AST, 784 function.

**Par blindly adopt nahi kiya** — JS fallback joda, JSON format handle
kiya, false positive filter kiya.

## Kya abhi bhi nahi

| cheez | halat |
|---|---|
| **Semantic merge** | nahi — advisory only |
| **Python duplicate auto-fix** | nahi — haath se |
| **`--before` auto** | nahi — manually chalana padta |
