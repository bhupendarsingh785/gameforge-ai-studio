# ML poore system me — risk prediction

Tareekh: 2026-12-23 | Source level: A (naapa)

## Arjun ka sawal

> *"Poore system ka bhi ML hona chahiye taki system kamjor na rahe.
> ML bana ke ekikrit karna hai, deep research karke."*

## Kya banaya

`engine/ml/features.js` + `engine/ml/risk.js` + `asei/risk.js`

**Kaam:** "is file me bug hone ki sambhavna kitni hai?" — ML se predict.

## Kyun rule se nahi hota

"Badi file = risky" — **galat rule** hai.
- `posegraph.js` 557 line, 18 test pass
- `core.js` 160 line, coverage kam thi

Risk kai cheezon ka **mix** hai. Wahi ML ka kaam hai.

## 11 features (Halstead + McCabe se)

| # | feature | kyun |
|---|---|---|
| 1 | LOC | badi file = zyada jagah bug |
| 2 | functions | zyada = zyada interaction |
| 3 | branches | har branch ek raasta |
| 4 | maxNesting | gehri nesting = samajhna mushkil |
| 5 | tryCatch | error handling |
| 6 | asyncOps | async = race risk |
| 7 | globals | module-scope leak |
| 8 | magicNumbers | jadoo number |
| 9 | commentRatio | kam = samajhna mushkil |
| 10 | hasTest | test hai ya nahi |
| 11 | dupScore | duplicate code |

## Labels — asli signals se, jhooth se nahi

```
label = 0.5·churn + 0.3·bugs + 0.2·(1−coverage)
```

- **churn** — git me kitni baar badli (Hassan 2009: churn = fault)
- **bugs** — knowledge/ me us file ka bug likha hai?
- **coverage** — kam coverage = risk

Coverage na mile to **weights normalize** hote hain — jhooth nahi bolte.

## ASLI ML SABAK — linear ne neural ko haraya

59 file par:

| model | MAE | rankAcc |
|---|---|---|
| neural (3000 epoch) | 0.088 | 0.606 |
| **linear** | **0.082** | **0.632** |

**Linear jeet gaya.** Yeh classic small-data problem hai — neural ko
bahut parameters chahiye, linear ko kam.

**Fix:** `trainAuto()` — data < 200 to **linear**, warna neural.
Guess nahi, naap ke chunte hain.

## Naapa

```
59 file · linear model · MAE 0.083 · rankAcc 0.636
```

Top risky:
```
0.381  engine/ai/slam.js         (churn 0.67, bugs 0)
0.374  tools/browser_matrix.js   (churn 0.56)
0.372  engine/ai/posegraph.js    (churn 0.78, bugs 0.2)
```

**Predictions asli labels ke kareeb hain.**

## Ekikrit — kahan juda

| jagah | kaise |
|---|---|
| `tools/audit.py` | "risk ml (top 3)" row |
| `asei/auto.js` | 13th step |
| `asei/risk.js` | CLI |
| `mapping/risk.json` | report |

## Galti jo maine phir ki

`risk.js` me **apna `rnd` likh diya** — jabki `engine/util.js` me
`makeRng` pehle se hai.

`tools/duplicate.js` ne turant pakda: `rnd -> risk.js:134, features.js:165`.

**Yahi woh galti hai jo Arjun ne pakdi thi.** Duplicate detector ne
pakad li — isliye ab bachav hai.

## Kya abhi bhi nahi

| cheez | halat |
|---|---|
| **Bada dataset** | 59 file — bahut kam |
| **Neural ka fayda** | nahi — linear behtar hai is size par |
| **Coverage label** | optional — compute mehnga |
| **Temporal prediction** | nahi — "agle commit me bug" nahi |
