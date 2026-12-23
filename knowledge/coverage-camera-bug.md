# Coverage 52% → 83% + Camera NaN bug

Tareekh: 2026-12-23 | Source level: A (naapa)

## Coverage fail hua — kyun

Audit ne `coverage FAIL` diya. Naapa: **52%**, threshold 75%.

### Wajah 1 — CLI aur browser-only files count ho rahe the

`engine/ml/bench.js` 8%, `engine/audio.js` 30% — yeh **library code nahi**
hain:

| file | kyun nahi ginna chahiye |
|---|---|
| `ml/bench.js` | CLI script — seedha chalta hai, require nahi hota |
| `ml/train.js` | CLI script |
| `audio.js` | Web Audio API chahiye — node me nahi chalta |

Inhe ginne se coverage **jhoothi kam** dikhti hai.

**Fix:** `COVERAGE_SKIP` list. 52% → **69%**.

### Wajah 2 — ML modules ka gehra test nahi tha

`dqn.js` 22% — Double/Dueling DQN ka poora loop test nahi hota tha.

**Fix:** `test_ml.js` me gehra test — 30 episode, epsilon decay, target
sync, greedy, values, PPO 5 round.

### Wajah 3 — `core.js` 34%

Input/Camera/Loop ka koi test nahi tha.

**Fix:** `test_modules.js` me 12 naye test.

**Nateeja: 52% → 83%.**

## ASLI BUG jo test likhte waqt mila

### `Camera.follow()` → NaN

```js
const tx = body.x + body.w / 2 + body.facing * this.lead - this.vw / 2;
```

`body.facing` optional hai. Plain body `{x, y, w, h}` me `facing` nahi
hota → `undefined * 0.25` = **NaN**.

**Naapa:** `c.follow({x:500,y:300,w:20,h:20},1)` → `c.x = NaN`.

**Fix:** guard — `facing` na ho to 0.

## Maine API assume kiya, dekha nahi

Test likhte waqt maine socha:
```js
i.keyDown('ArrowLeft')   // ❌ aisa method hi nahi
i.isDown('ArrowLeft')    // ❌ nahi hai
l.tick(1/60)             // ❌ nahi hai
```

**Asli API:**
```js
i.left    // boolean PROPERTY (method nahi)
i.right
i.jump
i.jumpPressed
i.endFrame()
l.start() / l.stop()     // tick nahi
```

**Sabak: test likhne se pehle API padho, assume mat karo.** Mere 5 test
galat assumption se fail hue.

## Sabak

**Coverage ek number hai — usse samajhna zaroori hai.**

52% ka matlab "code kharab" nahi tha. Matlab tha:
- kuch files ginne layak hi nahi thi (CLI, browser-only)
- kuch modules ka gehra test nahi tha

**Sahi sawaal:** "kaun sa module kam covered hai aur **kyun**?" — na ki
"number 75 se kam hai, threshold gira do".

## Kya abhi bhi nahi

| cheez | halat |
|---|---|
| **Branch coverage** | nahi — sirf line |
| **Python coverage** | nahi |
| **audio.js** | browser-only — node me nahi |
| **Mutation + coverage combined** | nahi |
