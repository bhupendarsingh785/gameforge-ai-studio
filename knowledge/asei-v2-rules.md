# ASEI V2.0 — 20 rules ko automated gate banaya

Tareekh: 2026-12-23 | Source level: A (implemented + naapa)

## Spec kaisa hai — meri honest raay

Blueprint V2.0 **V1 se kaafi behtar** hai. Quality high hai.

### Jo sahi hai

1. **"No claim without evidence"** — trust rule. Bilkul sahi.
2. **"Do not claim frontier-scale pretraining on ordinary CPU hardware"**
   — yeh **honest** hai. Bahut specs yeh jhooth bolte hain.
3. **"Indexing documents is not model training. Passing a small test
   suite is not proof of correctness."** — yahi asli distinction hai.
4. **MUST/SHOULD/MAY/FUTURE** — normative terms define kiye.
5. **Roadmap phases** — realistic progression (Phase 3 = "small model",
   Phase 8 = distributed).
6. **20 engineering rules** — sab practical hain.

### Jo maine check kiya

| claim | verdict |
|---|---|
| "core workflows without external AI APIs" | **Realistic** — chhote models CPU par possible |
| "Do not claim frontier-scale on CPU" | **Sahi** — spec khud limit maanta hai |
| Roadmap Phase 3 "small architecture" | **Feasible** |
| Roadmap Phase 8 "distributed training" | **Hardware chahiye** — spec kehta hai |

### Ek mismatch (galti nahi)

Spec **Python-centric** hai (`common/types.py`, `core/application.py`).
Mera system **JavaScript** hai. Yeh translation ka farak hai, error nahi.

## Sabse valuable kaam — rules ko executable banaya

**Spec ke 20 rules prose me the. Prose me padi rules rot ho jaati hain.**

`tools/rules.js` — har rule machine-checkable:

| # | rule | kaise naapa |
|---|---|---|
| 1 | Ek file = ek zimmedari | 600L se zyada |
| 2 | Import se hidden side effect | top-level call (CLI chhod kar) |
| 3 | Public interface typed | JSDoc @param/@returns |
| 4 | Trust boundary validate | external input ke baad check |
| 5 | Stable error codes | throw me code string |
| 6 | No hardcoded secrets/paths | regex scan |
| 7 | Config schema validated | package.json |
| 8 | Side effects explicit | comment present |
| 9 | Functions split by role | 80L se zyada (documented exceptions) |
| 10 | Public function documented | JSDoc ratio |
| 11 | Structured logs | JSON.stringify |
| 12 | Cancellation/timeout | async file me guard |
| 13 | Path scope + atomicity | path.join |
| 14 | Network timeout/retry | timeout present |
| 15 | Model ID/version | seed/version |
| 16 | Provenance preserved | source field |
| 17 | Seeds/config/manifests | training file me seed |
| 18 | Bug fix = regression test | bug note + test file |
| 19 | Feature -> requirement ID | §N / REQ-N |
| 20 | No placeholder marked done | TODO+done, stub |

**Naapa: 20/20 pass.**

## 6 FALSE POSITIVE jo fix karne pade

Checker jo jhoot bolta hai, woh bekaar hai. Har false positive ne
checker ka ek asli gap dikhaya.

### 1. CLI entry points (rule 2)
`tools/mutate.js` me `restoreLeftovers();` top-level call hai — **sahi
hai** kyunki woh CLI script hai. Fix: shebang wali file skip.

### 2. Comments (rule 5, 20)
`tools/rules.js` ka apna detection regex `throw new Error('not
implemented')` — comment me likha pattern "asli stub" nahi hai.
Fix: comment lines skip.

### 3. Regex literals (rule 5)
Fix: apni file skip + comment strip.

### 4. `.update()` ko training samajhna (rule 17)
`slam.js`, `brain.js` me `.update()` hai — par woh **model training
nahi** hai. Fix: sirf `trainMSE|trainCE|trainGrad|replay_step`.

### 5. Brace counting (rule 9) — **sabse mushkil**
Strings/comments/regex ke andar ke `{}` gine ja rahe the.
- Pehla try: regex se strip → newlines hat gaye, line shift
- Doosra try: mask (spaces) → phir bhi galat
- Teesra try: state machine → depth 2 par atak gaya
- **Final: indent-based** — reliable hai consistent formatting par

### 6. `findPath 205L` — maine socha false positive hai
Maine pathfind.js check kiya — 78L, sahi. Par **`jps.js` me bhi
`findPath` hai** — woh 205L hai. **Detector sahi tha, main galat.**

## Sabak

**Spec ke rules ko code me daalo, prose me nahi.** 20 rules the — ab
20 automated checks hain jo har run par chalte hain.

**Checker ka false positive checker ko bekaar banata hai.** 6 fix ke
baad hi 20/20 sahi hai.

**"Yeh false positive hoga" mat socho — verify karo.** `findPath` ke
case me maine socha detector galat hai, par do functions the.

## Kya abhi bhi nahi

| cheez | halat |
|---|---|
| **Function spec template (§20.1)** | nahi — 20 fields ka template |
| **Code-line template (§20.2, Block A-H)** | nahi |
| **Python tokenizer** | nahi — sirf JS |
| **Requirement ID registry** | nahi — sirf comment me §N |
| **Block A-H enforcement** | nahi |
