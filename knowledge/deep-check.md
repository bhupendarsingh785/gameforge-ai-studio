# Deep check — 79 assertion, asli Chromium me

Tareekh: 2026-12-23 | Source level: A

## Kyun

Chromium aur Chrome dono chalte hain — to sirf smoke test kyun? Poore
system ko asli browser me deep test karo.

`system-test.html` — 17 suite, **79 assertion**, sab asli Chrome me.

## 3 ASLI BUG mile

### 1. PlatformNav — jump kabhi land hi nahi karta tha

```js
this.maxFrames = o.maxJumpFrames || 90;   // ❌ 1.5s at 60fps
```

`jumpV = 11` ka jump **2 × 11 / 9.81 = 2.24s** leta hai = **134 frames**.

**90 < 134** — jump beech me hi cut ho jaata tha. `simulate()` hamesha
`null` deta tha, isliye PlatformNav **koi jump link hi nahi bana pata**,
aur dushman kabhi platform par nahi pahunch sakta tha.

**Naapa hua:**

| | pehle | baad |
|---|---|---|
| maxFrames | 90 | **165** |
| `simulate(19,10,0)` | null | `{x:19,y:10, frames:134}` |
| `simulate(19,10,4.2)` | null | `{x:28,y:9, frames:128}` |
| path (2,10)→(20,9) | **null** | **10 step** |
| path (2,10)→(25,9) | **null** | **15 step** |

**Fix:** `maxFrames = ceil(2*jumpV/G/dt) + 30`.

Yeh **game ka asli bug** tha — dushman platform par nahi chadh sakte the.

### 2. `hashState()` — chup-chaap constant deta tha

```js
var bodies = (o && o.bodies) || [];   // array diya to khaali
```

Array pass karne par `o.bodies` undefined, `parts` khaali, `fnv1a('')` =
**2166136261** — hamesha wahi. Determinism test **jhooth bol raha tha**:
"2 run same" pass hota tha kyunki **dono constant the**.

**Fix:** `Array.isArray(o) ? o : (o && o.bodies) || []`.

Naapa: alag state → alag hash (`1498398366` vs `2415861683`).

### 3. Mera `rng()` — signed shift

```js
s>>=0;    // ❌ signed — s negative ho jaata, random negative
```

`system-test.html` ke rng me `s>>=0` tha (signed). Isliye Kalman ka sensor
noise negative aa raha tha: sensor error **3.97** (asli 1.91).

**Fix:** `s>>>=0` (unsigned).

Fix ke baad Kalman: sensor **1.91 → kalman 0.65**.

## Test khud galat the — 3 jagah

| test | kya galat tha |
|---|---|
| `S=GFSprite` | suite ka `S` shadow kar diya → `S.t is not a function` |
| `broad-phase tez` | string `"2.2x"` return kiya, `gt()` number se compare karta |
| `A* blocked start` | `{x:0,y:10}` deewar hi nahi hai (wall cols 2-17) |

## Nateeja

```
79/79 pass, 0 fail
17 suite
```

| suite | pass |
|---|---|
| Physics | 6/6 |
| Game Feel | 4/4 |
| Spatial + Broad-phase | 6/6 |
| Pathfinding | 6/6 |
| ECS | 6/6 |
| GOAP | 4/4 |
| Utility AI | 5/5 |
| Kalman | 3/3 |
| EKF-SLAM | 3/3 |
| Pose Graph | 5/5 |
| Vision | 9/9 |
| Viseme | 4/4 |
| Determinism | 3/3 |
| Anim + Sprite | 2/2 |
| Forge | 5/5 |
| Steer + Tracking | 2/2 |
| Platform Nav | 4/4 |

## Sabak

**Smoke test kaafi nahi.** `system-check.html` 16 module "pass" bata raha
tha — par andar **PlatformNav ka jump toota hua** tha aur **hashState
constant** de raha tha. Dono sirf **deep assertion** se pakde.

Aur: **jab test pass ho, usse shak karo.** `hashState` ka test pass ho
raha tha kyunki dono run **ek hi constant** de rahe the.

## Kya abhi bhi nahi

| cheez | halat |
|---|---|
| **fuzz testing** | random inputs se crash dhoondhna — nahi |
| **coverage** | kaun sa line chala, kaun sa nahi — naapa nahi |
| **soak test** | ghanton chalana — nahi |
