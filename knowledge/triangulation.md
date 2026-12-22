# Triangulation — 2D se 3D (visual SLAM ka asli core)

Tareekh: 2026-12-22 | Source level: A (implemented + naapa)

## Kami jo thi

Features (Harris+BRIEF) sirf **2D match** dete hain. SLAM ko **3D** chahiye —
"yeh point camera se kitna door hai". Bina depth ke map nahi banta.

## Research

- **Longuet-Higgins 1981** — 8-point essential matrix
- **Hartley & Zisserman**, *Multiple View Geometry* ch.9 (epipolar),
  ch.12 (structure computation)
- **Nister 2004** — 5-point (kam points se)

## Teen step

**1. ESSENTIAL MATRIX** — `x2ᵀ E x1 = 0` (epipolar constraint).
8-point algorithm: 8 matches se linear system, SVD ka null space.
Phir **rank-2 enforce**: `E = U diag(s,s,0) Vᵀ`.

**2. POSE** — `E = [t]× R`. SVD se 4 candidate (R, ±t). Cheirality test:
jo solution me zyada points **saamne** (Z>0) hon, woh sahi.

**3. TRIANGULATE** — DLT. `x × (P X) = 0` → 4 equation → SVD.

## Hartley normalization — zaroori

Bina normalization ke DLT **numerically unstable** hai (pixel coordinates
100-1000 range me hote hain). Centroid 0 par laao, avg distance √2 karo,
phir solve, phir denormalize.

## Naapa hua

**Triangulation (sach pose diya hua) — EXACT:**
```
X=(0,0,5)   -> (0.0000, 0.0000, 5.0000)
X=(1,2,6)   -> (1.0000, 2.0000, 6.0000)
X=(-2,1,8)  -> exact
ghoome camera (30°) se bhi exact
```

**Essential matrix (8-point) — APPROXIMATE:**
```
E rank 2 ✅
epipolar residual: 0.17  (0 hona chahiye)
pose inliers: 5/8
3D error: 5.9 m  ← kharab
```

## Asli bug — SVD vector indexing

```js
var v = sv.V[3];        // ❌ row 3
```

`V[r][c]` me `c` **singular vector index** hai, `r` nahi. Isliye galat
vector milta tha aur triangulation **bilkul galat 3D** deta tha
`(0,0,5)` ki jagah `(-2.68, 0, -4.22)`.

Sahi:
```js
function singularVector(V, k) { return V.map(row => row[k]); }
```

Fix ke baad **exact** — `(0,0,5)` → `(0,0,5)`.

## Do edge case bug (fix kiye)

1. `essential8([], [])` crash — `normalize` me `n=0` par divide by zero
2. `triangulatePoint` degenerate par `[0,0,0]` deta tha, `null` chahiye

## Kya abhi bhi kamzor — saach

| cheez | halat |
|---|---|
| **8-point E** | **approximate** — residual 0.17, 3D error 5.9 m |
| **5-point (Nister)** | nahi — kam points se better |
| **RANSAC** | nahi — outliers se E bigadta hai |
| **Bundle adjustment** | nahi — features + poses ek saath optimize |
| **SE(3) pose graph** | nahi — 3D points hai par graph SE(2) |
| **Asli camera** | nahi — synthetic data par test |

**Sabse bada sach:** triangulation (sach pose ke saath) **exact** hai.
Pose recovery (E se) **approximate** hai — yahi asli kami hai. RANSAC +
5-point + bundle adjustment chahiye iske liye.
