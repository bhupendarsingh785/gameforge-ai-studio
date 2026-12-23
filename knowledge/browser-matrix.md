# Cross-browser + slow network/CPU + audio

Tareekh: 2026-12-23 | Source level: A (khud naapa)

## 1. Cross-browser — Firefox/WebKit ka sach

### Firefox — GLIBC se block

```
playwright firefox 1586  ->  needs GLIBC_2.38
system                   ->  GLIBC 2.36 (Debian 12)
Debian firefox-esr 153   ->  bhi GLIBC_2.38 maangta hai
```

**Root ke bina glibc upgrade nahi ho sakta.** Hard block.

Maine try kiya:
- Playwright Firefox → GLIBC 2.38
- Debian firefox-esr 153.9 → GLIBC 2.38
- GTK3 deps manually extract kiye (55 .so, sysroot me) → phir bhi GLIBC

### WebKit — poora GStreamer stack

```
MiniBrowser (GTK)  -> libgtk-4.so.1 chahiye
MiniBrowser (WPE)  -> libbacktrace -> libevent -> libgstgl -> libgstcodecparsers -> ...
```

Auto-chase script (`getlibs.py`) 20+ libs download karke extract karta hai,
par WPE poora GStreamer multimedia stack maangta hai — root ke bina khatam
nahi hota.

### Isliye kya kiya

`browser_matrix.js` **auto-detect** karta hai. Jo engine mile woh chalta hai,
jo na mile woh **SKIP** (fail nahi — sach).

```
⏭️  [firefox] launch  fail:Failed to launch the browser process
⏭️  [webkit]  launch  fail:Target page closed
✅  [chromium] ...    sab chala
```

**Jis machine par Firefox/WebKit honge, wahan yeh khud chal jayega.**

## 2. Slow network — HTTP server par (asli naap)

`file://` par network throttle ka matlab nahi. Isliye matrix test khud
HTTP server uthata hai.

| condition | latency | speed | load time |
|---|---|---|---|
| fast | 0 | unlimited | **844 ms** |
| 3G | 150 ms | 400 kbps | **2910 ms** |
| slow | 400 ms | 50 kbps | **16514 ms** |
| **offline** | — | — | **load ruka ✅** |

Offline me `ERR_INTERNET_DISCONNECTED` aana **sahi** hai — pehle main use
fail samajh raha tha. Fix: offline par load **fail hona** hi pass hai.

## 3. Slow CPU — asli verify kiya

Pehle shak tha ki throttle lag hi nahi raha (game 6x par bhi 60 fps).
CPU-bound loop se verify kiya:

```
rate 1x  -> 10 ms
rate 4x  -> 24 ms   (2.4x)
rate 6x  -> 41 ms   (4.1x)
rate 10x -> 55 ms   (5.5x)
```

**Throttle asli hai.** Game 6x par bhi 58-61 fps deta hai — matlab game
genuinely halka hai, ye achhi baat hai.

```
cpu 1x  60 fps, p95 18.6 ms
cpu 4x  61 fps, p95 23.7 ms
cpu 6x  58 fps, p95 23.9 ms
```

## 4. Audio — API + SFX

```
audio API      44100 Hz, state running
GFAudio module ensure, noteHz, beep, noise, SFX
audio output   rms 0.0007  (test oscillator)
SFX callable   jump, land, coin, hit, win, lose
SFX crash nahi 6 SFX theek
```

### Sach — audio sun nahi sakta

GFAudio ka **apna AudioContext** hai. Mera analyser doosre context me hai,
isliye SFX ki asli awaaz **naap nahi paata**. Main sirf itna keh sakta hoon:
**SFX call hota hai, crash nahi karta.** Awaaz kaisi hai — woh sun nahi sakta.

Yeh honest limitation hai, ise chhupana nahi.

## Kya abhi bhi nahi — saach

| cheez | halat |
|---|---|
| **Firefox** | GLIBC 2.38 chahiye, system par 2.36 — root ke bina nahi |
| **WebKit** | poora GStreamer stack — root ke bina nahi |
| **SFX ki asli awaaz** | naap nahi sakta (alag AudioContext) |
| **WebRTC/WebGL** | test nahi kiya |

## Kya pakka, kya nahi

- **Pakka:** 13 pass, 0 fail, 2 skip (chromium par sab)
- **Pakka:** network throttle asli — 844ms → 16514ms
- **Pakka:** CPU throttle asli — 10ms → 41ms (6x)
- **Pakka:** 6 SFX callable, koi crash nahi
- **Nahi pakka:** Firefox/WebKit par kya hoga — chala hi nahi
- **Verify nahi hua:** SFX ki awaaz kaisi hai
