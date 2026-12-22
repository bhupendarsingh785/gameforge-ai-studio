# Robust kernel + sparse solver + visual features

Tareekh: 2026-12-22 | Source level: A (implemented + naapa)

## 1. Robust kernel — ek galat edge poora graph kheench leta hai

**Problem:** least-squares me error ka **square** padta hai. Ek bada outlier
sab jeet jaata hai.

**Hal:** IRLS — har edge ko weight jo error badhne par **girta** hai.

```
Huber:  w = 1           if |e| <= k
        w = k / |e|     otherwise
Cauchy: w = 1 / (1 + (e/k)²)
```

**Naapa hua** — 16 pose square, sahi loop edge + **ek jaan-boojh kar galat**
loop edge (5 m, 0.8 rad galat):

| kernel | pose error |
|---|---|
| none | **20.31 m** |
| huber | 19.63 m |
| **cauchy** | **2.13 m** |

**Cauchy 10× behtar.** Huber itna nahi — kyunki Huber line se girta hai,
Cauchy quadratic se.

## 2. Sparse solver — PCG

Dense Gauss O(N³). 100+ pose par slow.

**PCG** (Preconditioned Conjugate Gradient): iterative, har step O(N).

```
r = b - Ax,  z = M⁻¹r,  p = z
loop:  α = rz / pᵀAp,  x += αp,  r -= αAp
       β = rz_new / rz,  p = z + βp
```

Jacobi preconditioner: `M = diag(A)`.

**Naapa:** 30×30 tridiagonal, residual < 1e-6. `dim > 60` par PCG,
chhote par direct solve.

**g2o/GTSAM sparse Cholesky use karte hain** — woh PCG se bhi tez hai
(ek hi factorization), par implementation bada. PCG kaafi achha compromise.

## 3. Visual features — Harris + BRIEF

**Harris & Stephens 1988.** Har pixel par gradient, window me:

```
M = [ΣIx²   ΣIxIy]
    [ΣIxIy  ΣIy² ]
R = det(M) - k·trace(M)²
```

R bada = **corner**. Edge par ek eigenvalue bada; corner par **dono** bade.

**BRIEF** — 256 random jodi (a, b), `I(a) < I(b)` → 1 bit.
32 byte fingerprint. Hamming distance se match.

**Naapa:** 100×100 synthetic image, 3 white box → **12 corners** mile
(4 per box, sahi). Self-match **12/12**, hamming 0.

**Ratio test** (Lowe) — best match tabhi lo jab second-best se 0.8× se
behtar ho. Ambiguous match chhod do.

## Kya abhi bhi nahi — saach

| cheez | kyun nahi |
|---|---|
| **Triangulation** | 2D match se 3D depth nikalna — essential matrix / homography chahiye |
| **Bundle adjustment** | features + poses ek saath optimize — bada kaam |
| **SE(3)** | 3D pose graph nahi, sirf SE(2) |
| **Rotation-invariant BRIEF** | ORB orientation add karta hai; mera BRIEF rotation ke saath tootta |
| **Sparse Cholesky** | PCG hai, direct sparse factorization nahi |
| **Switchable constraints** | Sunderhauf 2012 — dynamic outlier reject |

## Kya pakka, kya nahi

- **Pakka:** Cauchy kernel outlier par 10× behtar — naapa hua
- **Pakka:** Harris 12/12 corner sahi jagah — synthetic image par
- **Pakka:** PCG residual < 1e-6
- **Nahi pakka:** asli camera image par kya hoga — test nahi kiya
- **Verify nahi hua:** koi bhi asli photo/video par nahi chalaya
