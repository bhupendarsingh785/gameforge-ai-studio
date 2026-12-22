# Pose graph optimization — asli SLAM ka core

Tareekh: 2026-12-22 | Source level: A (implemented + naapa)

## Kyun yeh chahiye

Mera loop closure `R` aadha karke EKF update karta tha — woh **hack** hai.
Asli SLAM **poora pose graph optimize** karta hai: saari poses aur saare
constraints **ek saath** solve hote hain, taaki loop closure se **poora
raasta** sudhre, sirf aakhri pose nahi.

## Research

- `g2o` (Kümmerle) — general graph optimization, SLAM ka standard
- `GTSAM` (Georgia Tech) — factor graphs
- Grisetti et al. "A Tutorial on Graph-Based SLAM" (IEEE ITSC 2010)

## Model

**Node** = pose (x, y, θ) ek waqt par
**Edge** = do poses ke beech relative measurement
- odometry edge: "main 1 m aage chala" (noise hai)
- **loop edge**: "main yahan pehle aaya tha" — yahi drift theek karta hai

**Error:**
```
e_ij = t_ij⁻¹ · (T_i⁻¹ · T_j)
```

**Solve (Gauss-Newton):**
```
H = Σ Jᵀ Ω J          (information matrix)
b = Σ Jᵀ Ω e
H dx = -b
x ← x ⊞ dx
```

**Levenberg-Marquardt:** `H + λI`. Step bura ho to λ badhao, achha ho to ghatao.

## Kyun EKF se behtar

| | EKF-SLAM | Pose graph |
|---|---|---|
| memory | O(N²) | **O(N)** sparse |
| linearization | ek baar | **dobara** har iteration |
| bade map | todta hai | chalta hai |

## Naapa hua

16 pose square, noisy odometry (0.08 m / 0.04 rad), phir loop edge:

```
chi²:        178.7  ->  0.01     (17000x kam)
pose error:  5.04 m ->  1.10 m   (78% kam)
iterations:  3
```

## ASLI BUG — Jacobian ka inner loop

**Sabse chhupa hua bug is series me.** `JtOmega = info · J` (3×6):

```js
for (var c = 0; c < 3; c++)     // ❌ BUG
  for (var d = 0; d < 3; d++) s += inf[a][d] * J[d][c];
```

`c` sirf **0-2** tak gaya, par state **6 dimension** ka hai (do poses × 3).
Isliye state ke aakhri 3 column (node `j`) **kabhi bharte hi nahi the** —
`H[3][3] = 0` aa jaata tha aur optimizer node `j` ko **hilata hi nahi**.

Sahi: `for (var c = 0; c < 6; c++)`

**Fix ka asar:**

| | pehle | baad |
|---|---|---|
| chi² after | 0.21 | **0.01** |
| pose error after | 2.12 m | **1.10 m** |

Ek character ka bug (`3` vs `6`) — result **2× behtar**.

**Sabak:** `H[3][3] = 0` dekhe bina pata nahi chalta tha. Matrix ka
structure print karna zaroori hai, sirf final answer nahi.

## Do test jo maine galat likhe (code sahi tha)

1. **Loop edge galat** — maine haath se `(0, -1, -π/2)` likha. Sahi
   `between()` se nikalta hai `(0, 1, -π)`. **Haath se relative
   measurement kabhi mat likho** — `between()` use karo.
2. **Initial estimate sach tha** — asli SLAM me odometry integrate karke
   **drift** hota hai. Test me noisy odometry se initial estimate banana
   padta hai, warna optimize karne ko kuch nahi.

## Kya abhi bhi nahi — saach

- **Sparse solver nahi** — dense H hai, O(N³). 100+ pose par slow.
  Asli g2o/GTSAM sparse Cholesky use karte hain.
- **Robust kernel nahi** — ek galat loop edge poore graph ko kheench leta
  hai. Huber/Cauchy kernel chahiye.
- **Visual nahi** — ORB features nahi.
- **3D nahi** — sirf SE(2). Asli SLAM SE(3) hai.
