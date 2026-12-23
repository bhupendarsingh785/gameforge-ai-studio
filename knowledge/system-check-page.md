# system-check.html — poora system browser se jaancho

Tareekh: 2026-12-23 | Source level: A

## Kyun

User ne kaha: "pure system ko web browser se check kar sakun". Pehle sirf
game ka test tha. Ab **ek page me 16 module**.

## Kya hai

`system-check.html` — kholo, sab chalta hai. Koi server nahi, koi build
nahi. `file://` se chalta hai.

```
16 module · 16 pass · 0 fail

Physics        gravity, ground, NaN guard
Game Feel      jump height 1.82 m, coyote 12 tick, buffer 14 tick
A* Pathfinding 28 step, deewar se nahi guzra
ECS            query + destroy
GOAP Planner   walk → grab → shoot
Utility AI     bhookh 0.9 → eat, health 0.1 → flee
Kalman         sensor 1.85 → kalman 0.54
EKF-SLAM       pose error 0.17 m, 4 landmark
Pose Graph     chi² 1 → 0.01, error 5.04 → 1.10 m
Harris         37 kp, 4 octave
Triangulation  4 point error 7.2e-15 m
RANSAC         60/100 inlier, scale 1.100
Viseme         नमस्ते → 4 viseme
Determinism    2 run same, 200 tick
Spatial Hash   Infinity crash nahi
Forge          level bana, player + goal
```

Plus: **platformer demo embedded** (live fps, player x, score, hunter) aur
**Robot Lab embedded** (5 panel).

## Isne 3 aur bug pakde

### 1. `ecs.js` load hi nahi hua tha

Main `engine/ecs/ecs.js` ka `<script>` tag bhool gayi thi. Page me
`GFECS is not defined` aaya. **Dashboard ne turant pakda.**

### 2. `Utility.Action` ka shape galat

Maine socha `Action(name, scorerFn)`. Asli API:
```js
Action(name, considerations, weight, run)
// considerations = [{score: fn(world) -> 0..1, curve: 'quad'}]
```

### 3. `GFSpec.forgeSpec` me `grid` nahi, `map` hai

`lv.grid` undefined tha, `lv.map` hai.

## Aur Robot Lab ka SLAM toota hua tha

Screenshot me dikha: **pose error 20.01 m, landmarks 14 (4 asli)**.

### Root cause — mutual exclusion nahi thi

```js
for (var k = 0; k < obs.length; k++) {
  var id = this.associate(obs[k].range, obs[k].bearing);  // ❌
  cand.push(id);
}
```

Do observations **ek hi landmark** par match ho sakte the. Phir duplicate
landmark banta, drift badhta, aur association aur bigadta — cascade.

### Naapa hua

| step | pehle | baad |
|---|---|---|
| 200 | 10.25 m, 5 lm | **1.95 m, 6 lm** |
| 260 | 28.37 m, 14 lm | **1.92 m, 6 lm** |
| 400 | 3.86 m, 5 lm | **1.31 m, 6 lm** |
| 600 | 9.93 m, 5 lm | **1.71 m, 6 lm** |

**Fix:** `taken` map — ek landmark ek hi observation se match ho.

### Gate tuning bhi naapa

| gate | error | landmarks |
|---|---|---|
| 1.0× | 1.78 m | 6 |
| **1.3×** | **1.78 m** | **6** |
| 1.5× | 9.93 m | 5 |
| 2.0× | 9.93 m | 5 |

1.3× rakha — same accuracy, thoda margin.

## Kya abhi bhi nahi — saach

| cheez | halat |
|---|---|
| **Python tools** | page me nahi — sirf JS module |
| **mobile** | nahi — 800×600 / desktop |
| **audio** | mute |
| **robot-lab ke baaki 2 panel** | page me nahi dikhaye (sirf embedded) |

## Kya pakka, kya nahi

- **Pakka:** 16/16 module asli Chrome me pass
- **Pakka:** SLAM 28 m → 1.9 m (mutual exclusion fix)
- **Pakka:** 3 bug page ne pakde jo unit test ne nahi
- **Nahi pakka:** mobile par layout
