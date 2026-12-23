# Deep scan + truth check — har file, har line

Tareekh: 2026-12-23 | Source level: A

## Kyun

Test chalta hai, mutation score hai — par **adhura code** koi nahi pakadta.
`TODO`, khaali function, unused variable, duplicate function, purana
comment — yeh sab chup-chaap rehte hain.

## 1. `tools/deepscan.js`

Har file, har line. 12 checks:

| # | check | kya dhoondhta |
|---|---|---|
| 1 | TODO | `TODO`/`FIXME`/`XXX`/`HACK` |
| 2 | EMPTY_FN | `function f() {}` — khaali body |
| 3 | NOT_IMPL | `not implemented` |
| 4 | CONSOLE | production code me `console.log` |
| 5 | LOOSE_EQ | `==` ki jagah `===` |
| 6 | LONG_FN | 120+ line ka function |
| 7 | DUP_FN | ek file me do baar same naam |
| 8 | UNUSED | declare hua, use nahi |

### Pehla run: 3 error · 13 warn

**Asli issues jo mile:**

| file:line | issue |
|---|---|
| `planner.js:141` | `self` declare hua, use nahi |
| `posegraph.js:273` | `JtO` declare hua, use nahi |
| `posegraph.js:395` | `r00` declare hua, use nahi |
| `spatial.js:102` | `self` declare hua, use nahi |
| `feel.js:154` | `released` declare hua, use nahi |
| `feel.js:229` | `prevVy` declare hua, use nahi |
| `browser_check.js:60` | `hud0` declare hua, use nahi |
| `browser_matrix.js:332` | `before` declare hua, use nahi |
| `test_broadphase.js` | `run()` do baar |

**`feel.js` ka `released`** sabse interesting tha — variable-height jump
ke liye declare hua tha par use hi nahi hota. Jump cut `jumpNow` se hota
hai. Matlab variable **mar chuka** tha.

**Sab fix kiye → 0 error · 0 warn.**

### Scanner ka apna bug

Pehle scanner **apne aap ko** scan kar raha tha — uske comment me
`not implemented` likha tha, jo "NOT_IMPL error" ban gaya. Fix: khud ko
skip karo.

## 2. `tools/truthcheck.js`

README ke numbers **asli naap** se compare.

**2 jhooth mile:**

| claim | doc | asli |
|---|---|---|
| file count | 6 | **167** |
| coverage | 84% | **81%** |

### Auto-fix

Har baar haath se README update karna silly hai. `--fix` flag README ko
**khud** asli numbers se update karta hai.

```
node tools/truthcheck.js --fix
  🔧 1 claim auto-fix kiye README me
```

Fix ke baad: **3 sach · 0 jhooth**.

### Checker ka apna bug

Pehle `(\d+)\s*module` pattern kisi bhi "N module" ko pakad leta tha —
`system-check` ka "16 module" bhi (jo sahi hai). Fix: specific pattern
(`N module (.js)`).

## Kya seekha

1. **Scanner khud galat ho sakta hai** — apne aap ko scan kar raha tha,
   aur pattern galat context pakad raha tha.
2. **Docs drift karte hain** — file count 6 → 167 ho gaya, README me
   6 hi likha tha. Auto-fix hi hal hai.
3. **Unused variable mara hua feature batata hai** — `released` unused
   tha matlab variable-height jump ka woh hissa kabhi bana hi nahi.

## Kya abhi bhi nahi

| cheez | halat |
|---|---|
| **Python deep scan** | sirf JS check karta hai |
| **Type checking** | `undefined` property access nahi pakadta |
| **Dead code** | unreachable branch nahi dhoondhta |
| **Auto-fix deepscan** | sirf truthcheck me hai |
