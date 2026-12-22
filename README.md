# GameForge AI Studio

**Version:** 0.5.0
**Status:** Early engineering foundation — poora AI game-generation studio **nahi** hai.

Text se chalta hua 2D game — browser me, phone par bhi, bina GPU, bina paisa.

```
"5 platform, 12 coin, 2 dushman, 40 chaudi"  ->  khelne layak level
```

## Kya hai

Ek chhota game engine jo **code se sab kuch banata hai** — koi image, koi
audio file nahi. Isliye repo 100 KB ka hai aur offline chalta hai.

| hissa | kya |
|---|---|
| `engine/physics.js` | asli gravity (9.81 m/s²), AABB collision |
| `engine/core.js` | fixed 120 Hz timestep, input, camera |
| `engine/audio.js` | WebAudio se sound — note physics se |
| `engine/sprite.js` | insan ka naap (1/7.5 sir), code se drawing |
| `engine/ecs/ecs.js` | Entity-Component-System, cached query |
| `engine/spatial.js` | spatial hash — O(1) collision, 1000 box |
| `engine/ai/pathfind.js` | A* grid pathfinding, binary heap |
| `engine/ai/brain.js` | FSM — idle/patrol/chase/attack/flee/dead |
| `engine/replay.js` | deterministic replay, RLE (89% compress) |
| `engine/ai/steer.js` | seek / arrive / path-following radius ke saath |
| `engine/ai/platform_nav.js` | **platformer-aware A*** — jump links ke saath |
| `engine/anim.js` | animation clips + state machine |
| `forge/spec.js` | text se level, deterministic |
| `games/demo/` | khelne layak demo |

## Khelo

`games/demo/index.html` browser me kholo. Bas.

- **Arrow / A-D** — chalna
- **Space / W / Up** — jump
- **Phone** — screen ke baayen/daayen touch, beech me jump

## Kyun yeh alag hai

**1. Asli physics, pixel nahi.**
Sab kuch meter aur second me hai. `g = 9.81`. Jump height
`v²/2g` se nikalti hai — isliye har phone par **same** rehti hai.
Pixel-based games me screen size badalne par jump badal jaati hai.

**2. Fixed timestep.**
Physics hamesha 1/120 s ke step me. 30fps phone aur 144fps laptop par
game **same** behave karta hai.

**3. Koi asset nahi.**
Character `sprite.js` code se banti hai — insan ke asli proportion se
(sir 1/7.5 of height, leg 0.47). Sound WebAudio se — A4 = 440 Hz,
semitone = 2^(1/12). Isliye repo halka aur offline.

**4. Deterministic level.**
Same text = same level. Seed se share ho sakta hai, test ho sakta hai.

## Test

```bash
npm test    # 115 assertion, 6 file
```

Yeh **assertion ki ginti** hai, poore engine ki coverage ka dawa nahi.

| file | assertions | kya |
|---|---|---|
| `test_game.js` | 17 | physics, level, coin, goal |
| `test_forge.js` | 20 | text se level, honesty, limits |
| `test_advanced.js` | 36 | ECS, spatial, A*, FSM, replay |
| `test_anim_steer.js` | 28 | clips, animator, seek/arrive, path radius |
| `test_regressions.js` | 5 | khaali/null/bada input, seed, rectangular |
| `test_input.js` | 9 | multi-touch, pointer cancel, keyboard edge |
| `test_platform_nav.js` | 25 | jump range, khaai, deewar, path quality |
| **total** | **140** | |

### Bug jo test ne pakde (aur fix hue)

| bug | kya hua |
|---|---|
| ECS cache stale | `destroy()` ke baad query purana result deta tha |
| Spatial duplicate | ek box kai cells me — `near()` 8 deta tha, 2 chahiye |
| A* reconstruction | path me **start** aa raha tha, **goal** chhoot raha tha |
| FSM jhootha flag | `seePlayer=true` par 50m door dushman bhi "dekh" leta tha |

## Performance (naapa hua, `test_advanced.js` me)

| kaam | samay |
|---|---|
| 10,000 entity query | < 200 ms |
| 1,000 box spatial build + near | < 100 ms |
| A* 50×50 grid (98 step path) | **4 ms** |
| Path follow, radius 0.6 | **47 step** |
| Path follow, radius 0.01 | 124 step (gol ghoomta hai) |
| Platform A*, 60×20 level, jump links | **0 ms** |

## Free stack

Sab kuch free aur open:
- Browser canvas — free
- WebAudio — free
- GitHub Pages — free hosting
- Koi dependency nahi — `npm install` nahi chahiye

## Not yet implemented — saaf saaf

Yeh **claim nahi** ki yeh poora game studio hai. Jo nahi hai:

- **3D nahi** — sirf 2D platformer
- **AI asset generation nahi** — sab sprite code se, koi model nahi
- **Dushman ka pathfinding nahi** — seedha chalta hai, deewar se palat jaata hai
- **Sprite animation frames nahi** — code se drawing, sprite sheet nahi
- **Level editor nahi** — text se procedural
- **Music nahi** — sirf SFX (procedural beep)
- **Save/multi-level nahi**
- **Godot/Unity/Unreal adapter nahi** — browser-only

Har `forgeSpec()` ka output khud batata hai:
```js
{ status: "playable_2d_platformer",
  limits: ["2D only", "pathfinding nahi", "AI asset nahi", "procedural"] }
```

## Integrity

```bash
python3 tools/manifest.py --check   # 16 file, SHA256 match, junk 0
```

`PACKAGE-MANIFEST.json` aur `SHA256SUMS.txt` `.gitignore` ke hisaab se bante
hain — **junk entry nahi** (`__pycache__`, `node_modules` kabhi nahi).

## Research se seekha

**Path following me radius zaroori hai** (Reynolds GDC 99; WPI IMGD 4000):

> Point "mil gaya" tab maano jab character `radius` ke andar ho — exactly
> point par nahi. Radius ke bina character point ke **aas-paas gol ghoomta**
> rehta hai.

Naapa hua farak (mere test me):

| radius | step |
|---|---|
| 0.6 (theek) | **47** |
| 0.01 (bahut chhota) | 124 |

**Arrive** — paas aate hi speed ghati hai (`ramped = maxSpeed * d / slowRadius`).
Bina iske character target ke **aage nikal** jaata hai.

**Smoothing** (Robin Green, Sony) — heading ko velocity se alag rakho aur
kuch ticks ka average lo. Warna seek aur avoid aapas me ladte hain → "judder".

## Platformer A* — jump links

Normal grid A* maan leta hai ki character **har jagah chal** sakta hai.
Platformer me woh jhooth hai — 5 cell ka gap hai to chal kar nahi ja sakte,
**jump** karna padega. Aur jump ki apni unchai/doori hai.

Research (levi.dev "Building a platformer AI"; Envato "A* for 2D Grid-Based
Platformers"):

> Har node par `jumpLength` (jump phase) rakho — zameen par 0, hawa me
> badhta. Max se zyada → prune. Trajectory store mat karo, **instructions**
> (input sequence) store karo — bahut chhota.

Yahan jump links **asli physics se simulate** hote hain:

| | |
|---|---|
| jump velocity | 5.4 m/s |
| walk speed | 4.2 m/s |
| air time | 2 × 5.4 / 9.81 = **1.10 s** |
| horizontal range | 4.2 × 1.10 = **4.6 m** |

**Naapa hua:** 4-cell gap paar hota hai, 5-cell **nahi**. Yeh physics se
milta hai — code me hardcode nahi.

**Bug jo test ne pakda:** chaudi khaai me girna bhi "utarna" gin raha tha
(grid ke neeche `solid()` true deta hai), isliye 9-cell gap bhi paar ho
jaata tha. Fix: `ncy >= H` → `null`.

## Aage

- [ ] Tile-based level editor
- [ ] Multi-level + save
- [ ] Level ko URL se share
- [ ] Nav grid ko platform-aware (abhi sirf zameen)

## License

MIT — dekho `LICENSE`.
