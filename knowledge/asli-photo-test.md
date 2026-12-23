# Asli photo par features — sach kya nikla

Tareekh: 2026-12-23 | Source level: A (khud naapa, asli image par)

## Kami jo thi

Sab kuch **synthetic image** par test kiya tha — 3 white box, 12 corner.
Asli photo par kabhi nahi chalaya. Ab chalaya.

## Test setup

Asli photo (`1000014377.jpg`, 1080×2400) se 240×320 me resize.
Do test:
1. **shift + scale** — crop (10,10,230,310) phir 240×320 me resize (9% scale)
2. **shift only** — crop (8,8,240,320), same size

## Nateeja — saaf farak

| test | plain BRIEF | + orientation |
|---|---|---|
| shift + **scale** | **15%** | 10% |
| shift only, **same scale** | **46%** | 40% |

**Scale hi asli problem hai.** Same scale par 46% match sahi — theek hai.
9% scale change par 15% — bekaar.

## Do asli bug jo mile

### 1. Corners cluster ho rahe the

Asli photo par 100 corners me se 5 ek hi y-par the (y=66).
Top-N by score lene se. **ORB grid use karta hai.**

**Fix:** spatial spreading — image ko grid me baanto, har cell se top-k.

```
pehle:  2 y-buckets  | avg hamming 66.6
baad:   8 y-buckets  | avg hamming 86.2
```

4× better spread, aur descriptors bhi zyada alag.

### 2. Orientation ne KHARAB kiya

ORB ka IC_Angle joda — `θ = atan2(m01, m10)`. Umeed thi rotation
se bachega. **Ulta hua:**

```
15% -> 10%   (shift+scale)
46% -> 40%   (shift only)
```

Is image par IC_Angle noisy hai. **Default off** kar diya
(`orientation: true` se on hota hai).

## Kya seekha

**Synthetic data jhooth bolta hai.** 12/12 self-match synthetic par
perfect tha — asli photo par 15%. Self-match ka matlab kuch nahi.

## Kya abhi bhi nahi — asli fix

| cheez | kyun zaroori |
|---|---|
| **Scale pyramid** | BRIEF scale-invariant nahi — 9% change se toot jaata hai |
| **Better orientation** | IC_Angle is image par noisy — blur/denoise chahiye |
| **RANSAC** | 46% inlier ke saath bhi outliers hain |
| **SIFT/AKAZE** | scale+rotation dono handle karte hain |

**Sabse bada sabak:** 46% (same scale) vs 15% (9% scale) — matlab
**scale pyramid** hi asli fix hai, orientation nahi.

## Kya pakka, kya nahi

- **Pakka:** 46% / 15% — asli photo par naapa
- **Pakka:** spreading se 2→8 buckets, hamming 66→86
- **Nahi pakka:** doosri photo par kya hoga — ek hi test ki
- **Verify nahi hua:** video frames par nahi chalaya
