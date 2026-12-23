# Scale pyramid + RANSAC — asli photo matching ka hal

Tareekh: 2026-12-23 | Source level: A (implemented + asli photo par naapa)

## Problem

Asli photo par match sirf **15%** sahi tha (9% scale change ke saath).
Same scale par **46%**. Matlab **scale hi asli problem** hai.

## Research

- **Rublee 2011 (ORB)** — image pyramid, har level 1.2× chhota
- **Fischler & Bolles 1981** — RANSAC
- **Hartley & Zisserman** ch.4.7 — RANSAC for geometric models

## 1. SCALE PYRAMID

```
level 0: 1.0×      level 1: 1/1.2     level 2: 1/1.44   level 3: 1/1.73
```

Har level par corner detect, phir **original coordinates me wapas**.
Descriptor usi level par nikalta hai — isliye har corner apne scale par
describe hota hai.

### ASLI BUG — global sort pyramid ko bekaar kar raha tha

```js
out.sort((a,b) => b.score - a.score);   // ❌
```

Score alag scale par **comparable nahi** hai. Level 0 ke saare corners
jeet jaate the:

```
pehle: 199/200 keypoints octave 0 par   → pyramid bekaar
baad:   50/50/50/50                     → pyramid kaam karta hai
```

**Fix:** per-level quota + round-robin interleave.

### Nateeja

```
15%  →  40%   (asli photo, 9% scale change)
```

**2.7× behtar.**

## 2. RANSAC

40% ka matlab **60% galat**. RANSAC unhe hataata hai.

```
1. random 2 match chuno
2. similarity transform fit karo (scale+rot+translation)
3. sab par test — error < threshold = inlier
4. sabse zyada inlier wala rakho
5. N = log(1-p) / log(1-w²)     (adaptive)
```

### Nateeja — asli photo par

```
raw:    48 matches,  19 sahi  (40%)
RANSAC: 17 inliers,  17 sahi  (100%)   ← 31 outliers hataye
scale:  1.057  (1.09 expected)
```

**40% → 100% precision.**

## Poora pipeline

```
pyramid:  15% → 40%
RANSAC:   40% → 100%
```

## Kya abhi bhi nahi — saach

| cheez | halat |
|---|---|
| **Video frames** | nahi chalaya — sirf 2 still image |
| **Ek hi photo** | doosri photo par test nahi |
| **Rotation** | IC_Angle noisy tha, default off |
| **SIFT/AKAZE** | scale+rotation dono better handle karte |
| **Homography** | similarity hai (4 DOF), full homography (8 DOF) nahi |
| **Bundle adjustment** | nahi — features + poses ek saath optimize nahi |

## Kya pakka, kya nahi

- **Pakka:** 15→40→100% — asli photo par naapa
- **Pakka:** octave 199/200 → 50/50/50/50 balanced
- **Pakka:** RANSAC synthetic par 60/60 inlier exact
- **Nahi pakka:** doosri photo/video par kya hoga
- **Verify nahi hua:** rotation ke saath kya hota hai
