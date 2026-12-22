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

## Seema — saach

- **2D platformer hi hai** — 3D nahi
- **Sprite simple hai** — asli animation nahi, code se drawing
- **Dushman ka AI basic** — seedha chalta hai, deewar se palat jaata hai
- **Mobile touch** — 3 zone (left/jump/right), joystick nahi
- **Audio** — procedural beep, music nahi

## Aage

- [ ] Tile-based level editor
- [ ] Dushman ka pathfinding
- [ ] Multi-level + save
- [ ] Sprite animation frames
- [ ] Level ko URL se share

## License

MIT — dekho `LICENSE`.
