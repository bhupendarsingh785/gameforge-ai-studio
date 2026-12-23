# Browser suite — 3 viewport, touch, perf, video, a11y

Tareekh: 2026-12-23 | Source level: A

## Kyun

Pehla `browser_check.js` **ek viewport, ek page, keyboard** dekhta tha.
Bade models E2E me bahut zyada karte hain. Ab `browser_suite.js`:

| # | check | kya |
|---|---|---|
| 1 | **3 viewport** | mobile 375×667 · tablet 768×1024 · desktop 1280×800 |
| 2 | **touch** | touchStart/touchEnd, asli movement verify |
| 3 | **performance** | fps, p50/p95 frame, long frames, JS heap |
| 4 | **canvas** | bhara hai? kitna ink |
| 5 | **overflow** | horizontal scroll (mobile bug) |
| 6 | **visual** | screenshot + unique colours |
| 7 | **baseline diff** | `--baseline` se compare |
| 8 | **accessibility** | alt text, button label, html lang |
| 9 | **errors** | pageerror + console error |
| 10 | **network** | failed requests |
| 11 | **video** | `--video` se poora session webm me |

## Nateeja

```
demo:          39/39 pass
system-check:  33/33 pass
```

## 2 ASLI BUG jo suite ne pakde

### 1. Mobile par camera toota hua tha

Screenshot me: player **chhota**, neeche **bada khaali area**.

**Wajah:**
```js
PPM = Math.max(40, Math.min(cv.width / VW, cv.height / VH));
//     ^^^^^^^^ floor 40
```

375×667 par `min(375/16, 667/9) = 23.4`, par floor 40 use hota tha.
Isliye 16 m ki jagah sirf **9.4 m** dikhta tha.

**Fix:** floor 40 → **16**.

### 2. Camera world ke bahar jaata tha

Camera me **bounds clamp nahi** thi. World 12 tile ka hai, portrait
viewport 28 m dikhata hai — to world ke neeche khaali area.

**Fix:** `Camera.setBounds(w, h)` + clamp. Ab camera world ke andar
rehta hai, aur world viewport se chhota ho to beech me aata hai.

### 3. Touch test khud weak tha

Pehle: `check(..., p0 && p1 && (... || true))` — **`|| true` matlab
hamesha pass**. Bekar test.

**Fix:** asli verify — touchStart → 700 ms → player x badla?
```
mobile: touch chalta hai   x 2.0→5.1
```

### 4. ffmpeg PATH par nahi tha

`page.screencast` → `spawnSync ffmpeg ENOENT`. Video banti hi nahi thi.

**Fix:** suite khud imageio-ffmpeg se symlink banata hai
(`/scratch/work/bin/ffmpeg`).

Aur ek bug: `const vp` ne loop variable `vp` ko shadow kar diya →
`Cannot access 'vp' before initialization`.

## Performance — naapa hua

```
mobile  375×667 : 60 fps, p95 18.1 ms, 0 long frame
tablet  768×1024: 60 fps, p95 17.5 ms, 0 long frame
desktop 1280×800: 60 fps, p95 17.0 ms, 0 long frame
```

Headless me bhi 60 fps — matlab render loop theek hai.

## Kya abhi bhi nahi — saach

| cheez | halat |
|---|---|
| **Cross-browser** | sirf Chromium — Firefox/WebKit nahi |
| **Network throttle** | slow 3G simulate nahi |
| **CPU throttle** | slow device simulate nahi |
| **Baseline images** | `--baseline` hai par pehli baar baseline nahi banti |
| **Trace** | timeline json nahi |
| **Audio** | mute |

## Kya pakka, kya nahi

- **Pakka:** 39/39 demo, 33/33 dashboard — asli Chrome
- **Pakka:** 3 viewport, touch, video sab chalta hai
- **Pakka:** 2 mobile bug mile aur fix hue (screenshot se)
- **Nahi pakka:** Firefox/Safari par
- **Verify nahi hua:** slow network/CPU par
