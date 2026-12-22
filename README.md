# GameForge AI Studio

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
node tests/test_game.js     # 17 test — physics, level, coin, goal
node tests/test_forge.js    # 17 test — text se level
```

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

## Aage

- [ ] Tile-based level editor
- [ ] Dushman ka pathfinding
- [ ] Multi-level + save
- [ ] Sprite animation frames
- [ ] Level ko URL se share

## License

MIT — dekho `LICENSE`.
