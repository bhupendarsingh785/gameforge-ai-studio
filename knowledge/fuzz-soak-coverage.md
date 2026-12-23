# Fuzz + soak + coverage — teen naye test

Tareekh: 2026-12-23 | Source level: A

## 1. FUZZ — random inputs se crash dhoondho

**Research:** Miller et al. 1990 (original fuzzing paper), Hypothesis
(property-based testing).

`tests/fuzz.js` — 3000 iteration, har module par **nasty values**:
`NaN`, `±Infinity`, `1e300`, `Number.MAX_SAFE_INTEGER`, khaali string,
10,000 char string.

### 3 ASLI BUG mile

**a) Spatial hash OOM crash**

```js
for (var x = x0; x <= x1; x++)
```

`1e300` par `x + 1 === x` ho jaata hai (float precision khatam) —
**loop kabhi khatam nahi hota** → heap out of memory, poora process crash.

Fix: cell index ±1e6 se bahar ho to skip.

**b) Physics non-finite — 165/2000**

`dt = Infinity` ya solid me `NaN` ho to NaN bach jaata tha.
Fix: step ke aakhir me output guard.

**c) Kalman non-finite — 247/2000**

Do bug: `q`/`r` ka guard nahi tha, aur **guard ka order galat** tha —
`z` guard pehle chalta tha aur `NaN` `x` return kar deta tha.
Fix ke baad: **0/3000**.

## 2. SOAK — 3 min simulated (10800 tick)

```
✅ koi NaN nahi             ✅ koi out-of-bounds nahi
✅ player zinda raha         ✅ memory leak nahi
✅ hash badalte hain         ✅ pathfinding 38/38
✅ 122,727 tick/s
```

### 2 ASLI BUG mile

**a) Map ke kinaron par deewar nahi thi** — koi bhi entity bahar gir
sakta tha. Fix: kinaron par `#` joda.

**b) Enemy patrol deewar par hamesha atka**

```js
b.blackboard.vx = speed * b.blackboard.dir;   // pehle vx
if (b.blackboard.hitWall) {
  b.blackboard.dir = -b.blackboard.dir;        // baad me dir
}
```

**Order galat tha.** Reversal wale frame par `vx` purani direction ka
rehta, `hitWall` agle frame phir true, `dir` har frame palat ta,
**`vx` kabhi negative nahi hota** — dushman deewar par frozen
(naapa: x=30.3 par ruka).

Fix: pehle palto, phir `vx` nikalo.
Ab: x=30.00 → 26.94 (chalta hai).

**c) Map row ki width** — ek row 31 char ki thi, 32 chahiye. `test_game.js`
ne pakda.

## 3. COVERAGE — 84%

`tools/coverage_check.py` — V8 coverage.

**ASLI BUG mera coverage script me:** V8 ke ranges **nested** hote hain.
Bahar wala function range poore function ko cover karta hai `count>0` ke
saath. Maine bahar wale se gina → **100% dikha raha tha**, jo jhooth tha.

Sahi: har line ke liye **sabse chhota (innermost) range** dekho.

```
pehle (galat):  100%
sahi:            61%  (sirf fuzz)
sab test:        84%
```

`test_coverage_gaps.js` (27 assertion) ne physics 62%→71%, ECS 21%→92%
kiya — `nearbySolids`, `Camera.setBounds`, `jumpVelocity`, `timeToApex`,
`Loop` double-start sab cover hue.

## Kya seekha

1. **Fuzz woh dhoondhta hai jo maine socha hi nahi** — `1e300` ka
   infinite loop koi unit test nahi pakadta.
2. **Soak accumulating bugs pakadta hai** — patrol ka order bug 200 tick
   me dikhta hi nahi, 10800 tick me dikha.
3. **Coverage ka tool khud galat ho sakta hai** — 100% dikha raha tha
   jab asli 61% tha.

## Kya abhi bhi nahi

| cheez | halat |
|---|---|
| **Mutation testing** | code ko jaan-boojh kar tod kar dekho test pakadta hai kya — nahi |
| **Browser fuzz** | browser me random input — nahi |
| **Coverage 90%+** | 84% — audio.js/core.js browser-only hain |
