# Duniya ke browsers — sab try kiye, sach

Tareekh: 2026-12-23 | Source level: A (khud chalaya)

## Nateeja — 5 engine try kiye

| engine | kya hua | status |
|---|---|---|
| **Chromium** 158.0.8127.18 | sab chala | ✅ **PASS** |
| **Chrome** 158.0.8127.18 | sab chala | ✅ **PASS** |
| **Servo** 0.9.0 (Rust) | binary chala, script engine InitFailed | ⏭️ SKIP |
| **Firefox** (playwright 1586) | GLIBC_2.38 chahiye, system par 2.36 | ⏭️ SKIP |
| **WebKit** (playwright 2405) | GTK4 + poora GStreamer stack | ⏭️ SKIP |

```
15 pass · 0 fail · 3 skip
```

## Servo — asli teesra engine, par script engine fail

Servo download hua (47 MB), GStreamer deps auto-chase se mile
(`libgstplay` → `libgstreamer-plugins-bad1.0-0`), aur **binary chala**:

```
Version: Servo 0.9.0-d3c09dcb1
```

Par headless render par:

```
called `Result::unwrap()` on an `Err` value:
InitFailed (thread main, at components/script/engine/handle.rs:21)
```

**Script engine (SpiderMonkey) init hi fail ho raha hai** — page render nahi hota.
GLIBC check kiya: Servo ko sirf 2.35 chahiye, system par 2.36 hai — matlab
glibc problem nahi. Koi aur cheez hai jo sandbox me nahi mil rahi.

## Firefox — GLIBC 2.38 hard block

```
playwright firefox 1586   -> needs GLIBC_2.38
Debian firefox-esr 153.9  -> bhi GLIBC_2.38
system                    -> GLIBC 2.36
```

Maine GTK3 ke **55 .so files** manually extract kiye (sysroot me),
`libwayland-cursor`, `libwayland-egl` bhi laaye — par glibc ka requirement
root ke bina poora nahi hota.

## WebKit — GStreamer ka poora stack

```
MiniBrowser (GTK)  -> libgtk-4.so.1 chahiye (GTK4 nahi hai)
MiniBrowser (WPE)  -> libbacktrace -> libevent -> libgstgl
                   -> libgstcodecparsers -> ... (20+ libs)
```

WPE ka auto-chase 20+ libs tak pahuncha, par poora multimedia stack
maangta hai. Root ke bina khatam nahi hota.

## ASLI BUG — mera test false positive de raha tha

Pehle `servo render ok` aa raha tha. Verify kiya to **jhooth tha**:

```js
render = !/InitFailed/.test(o);   // execSync ne throw kiya,
                                   // catch me o khaali tha -> pass
```

Aur **Servo fail hone par bhi exit code 0 deta hai** — exit code par
bharosa nahi kar sakte, output padhna padta hai.

**Fix:** output me `InitFailed` dhoondho, exit code par bharosa mat karo.

**Sabak:** ek false-positive test, 100 fail se zyada khatarnak hai.

## Auto-chase — 20+ libs khud laaye

`getlibs.py` — binary chalao, missing `.so` dhoondho, Debian pool se
download karo, `dpkg-deb -x` se extract karo, dobara chalao. Repeat.

Isne yeh laaye: `libwayland-cursor`, `libwayland-egl`, `libbacktrace`,
`libevent`, `libgstgl`, `libgstreamer-gl`, `libgstreamer-plugins-bad`,
`libgtk-3`, `libgdk-3`, `libXcursor`, `libepoxy`, `libatspi`, `libatk`,
`libpango`, `libcairo`, `libxkbcommon`, `libgbm` — 55+ files.

## Kya pakka, kya nahi

- **Pakka:** Chromium aur Chrome dono par poora suite pass
- **Pakka:** Servo ka binary chalta hai, script engine nahi
- **Pakka:** Firefox GLIBC se block, WebKit GTK4 se block
- **Nahi pakka:** kisi doosri machine par Firefox/WebKit chalenge
- **Verify nahi hua:** Servo ko kaise theek karein (sandbox me nahi ho paya)

## Duniya ke baaki browsers — kyun nahi try kiye

| browser | kyun |
|---|---|
| **Qt WebEngine** | Qt framework chahiye (~500 MB), root ke bina nahi |
| **Pale Moon / Basilisk** | Firefox fork — wahi GLIBC problem |
| **NetSurf** | JS engine nahi (ya bahut purana) — game nahi chalega |
| **Dillo** | JS nahi |
| **Ladybird** | latest release me Linux asset nahi |
| **Konqueror** | KHTML — Qt chahiye |
