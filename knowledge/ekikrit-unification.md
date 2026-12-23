# Poore system ka ekikritikaran — 4 gap

Tareekh: 2026-12-23 | Source level: A (naapa)

## Arjun ka sawal

> *"Poore system aur uske andar sab kuch, deep research karke check karna,
> sab ko ekikrit karo, hai to check karke upgrade karo."*

## Naapa — kya juda hua nahi tha

| # | gap | naapa |
|---|---|---|
| 1 | **Tools audit me nahi** | 9/26 tool audit ke bahar |
| 2 | **Decision double-write** | 2 jagah se same file likhi jaati thi |
| 3 | **ML game me nahi** | neural net sirf test page me |
| 4 | **Chromium tool audit me nahi** | `browser_test.js` bahar |

## 1. 9 tools audit ke bahar the

Kaun aur kyun:

| tool | kyun bahar tha |
|---|---|
| `browser_test.js` | **Chromium** — asli browser test |
| `upgrade.py` | agla kadam batata hai |
| `intelligence_map.py` | apni intelligence ka naksha |
| `robot_budget.py` | DOF/torque/power budget |
| `verify_upstreams.py` | license claim check |
| `coverage.py` | helper (coverage_check.py se) |
| `hashcore.py` | helper |
| `knowledge_graph.py` | helper |
| `ghcollect.py` | network chahiye — audit me slow |

**Fix:** 4 standalone tools audit me jode (browser_test, upgrade,
intelligence_map, robot_budget). Helpers ko nahi — woh dusre tool se
chalte hain.

## 2. Decision double-write — SABSE KHATARNAK

```js
// orchestrator.js
function decide(...) {
  const d = load('asei-decisions.json');   // ← yahan likhta tha
}
```
```js
// asei/decision.js
function record(...) {
  const d = load('asei-decisions.json');   // ← aur yahan bhi
}
```

**Do writer, ek file.** Agar dono chalein to ek doosre ka data khaya ja
sakta hai — `load` → modify → `save` me race.

**Fix:** orchestrator ab `decision.js` se import karta hai. Ek hi writer.

## 3. ML game me nahi tha

`engine/ml/` (neural, rl, dqn, ppo) sirf `system-check.html` me load hote
the — **kisi game me nahi**.

**Fix:** demo game me **ML enemy** joda — har doosra enemy rule-based
brain ki jagah `NeuralQ` use karta hai:

```js
var st = [dx, dy, e.vx/4, e.onGround ? 1 : 0];
var r = (prevD - nowD) * 10;        // player ke paas aana = reward
e.ml.remember(e.mlState, e.mlAction, r, st, false);
e.mlAction = e.ml.act(st);
e.ml.replay_step();                  // khelte-khelte seekhta hai
```

**Naapa:** Chromium me 9/9 pass — game chalta hai, ML enemy seekhta hai.

## 4. Engine modules — sab integrated

34 module check kiye. Sirf `ml/train.js` aur `ml/bench.js` kisi page me
nahi — **par woh CLI scripts hain**, sahi hai.

## Nateeja

```
tools audit me:  21 → 25
agents wired:    8/10 → 10/10 (learner/decider read-only reporters hain)
decision writer: 2 → 1
ML in game:      nahi → haan
```

## Sabak

**"Ban gaya" aur "juda hua hai" alag cheezein hain.**

- 26 tool ban gaye the — par 9 audit me nahi the
- ML ban gaya tha — par game me nahi tha
- Decision system ban gaya tha — par **do jagah** se likha ja raha tha

**Ekikritikaran ka matlab: jo bana hai woh ek doosre se baat kare.**

## Kya abhi bhi nahi

| cheez | halat |
|---|---|
| **ghcollect audit me** | nahi — network chahiye |
| **ML enemy ka long-run test** | nahi — sirf 9/9 browser |
| **Cross-page state** | nahi — har page alag |
| **Python tools ka JS bridge** | nahi — alag process |
