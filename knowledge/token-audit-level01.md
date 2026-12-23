# Level 01 — Character / Token / Symbol audit

Tareekh: 2026-12-23 | Source level: A (khud implement + naapa)

## Kyun — spec §3 ka sabse nichla star

Master Blueprint §3: "Sabse nichla star. Code ke andar maujood
chhote-se-chhote syntax element ko samajhna chahiye."

Line-based scanner se yeh nahi pakadta. Isliye **asli tokenizer** banaya
— regex nahi.

## `tools/tokenaudit.js`

### Tokenizer

Har token: `{type, value, line, col, pos}`. Types: `ident`, `keyword`,
`op`, `punct`, `string`, `number`, `regex`, `comment`, `invalid`.

**7 checks:**

| # | check | kya pakadta hai |
|---|---|---|
| 1 | **Bracket balance** | `( [ {` ka jod, kis line par toota |
| 2 | **Invisible Unicode** | zero-width space, BOM, soft hyphen, U+2028 |
| 3 | **Homoglyph** | Cyrillic 'а' jo Latin 'a' jaisa dikhta hai |
| 4 | **Number literal** | `1e999` = Infinity, leading zero |
| 5 | **Operator confusion** | `=-` bina space, `a+++b` |
| 6 | **Unused identifier** | declare hua par use nahi |
| 7 | **Invalid token** | jo tokenizer pehchanta nahi |

### Naapa

```
50 file · 76,874 token · 0 error · 0 warn
```

## ASLI BUG jo isne pakda

**`engine/ml/train.js:4`** me maine galti se **Cyrillic 'о'** (U+043E)
type kar diya tha — "khilaо". Dikhta Latin 'o' jaisa hi hai.

Yeh **wahi cheez** hai jiske liye homoglyph check banaya. Agar code me
`var` ki jagah Cyrillic `vаr` chala jaye, JavaScript use identifier
samajhta hai aur `ReferenceError` deta hai — par dikhata kuch nahi.
Debugging me ghante lag jaate hain.

## 3 FALSE POSITIVE jo fix karne pade

### 1. Regex literal (57 → 20 error)

`tools/mutate.js:41` me:
```js
re: /([\w)\]])\s*\+\s*([\w(\[])/g
```
Tokenizer `/` ko division samajh raha tha, isliye regex ke andar ke
`)` `]` galti se bracket-mismatch bane.

**Fix:** regex literal support. Heuristic: `/` regex hai agar pichhla
token operator/keyword/`(` `[` `,` `;` `{` hai.

### 2. `x = -5` (76 → 14 warn)

`=-` check bina whitespace dekhe flag kar raha tha. `x = -5` bilkul
theek hai (unary minus). `x =- 5` suspicious hai.

**Fix:** `pos` se gap naapo — 0 gap = suspicious.

### 3. Template literal (14 → 0 warn)

```js
const avgX = ...;
console.log(`avg ${avgX.toFixed(1)}`);   // avgX use hua!
```
Tokenizer template ke `${...}` ke andar nahi dekhta tha, isliye `avgX`
"unused" lagta tha.

**Fix:** `${...}` ke andar ka expression recursively tokenize karo.

## Sabak

**Tokenizer likhna regex se likhna nahi hai.** Har false positive ne
tokenizer ka ek asli gap dikhaya — regex, whitespace, template. Teen
fix ke baad 0/0.

Aur: **apni file ko skip karna zaroori hai.** Homoglyph table me hi
Cyrillic characters hain (jaayaz — woh detection data hai), isliye
`tools/tokenaudit.js` khud par 20 false error de raha tha.

## Kya abhi bhi nahi

| cheez | halat |
|---|---|
| **Python tokenizer** | nahi — sirf JS |
| **Full parser (AST)** | nahi — sirf token level |
| **Type compatibility** | nahi — sirf hint |
| **Semantic analysis** | nahi — Level 02+ chahiye |
