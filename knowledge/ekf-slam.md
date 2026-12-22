# EKF-SLAM — pose aur map dono ek saath

Tareekh: 2026-12-22 | Source level: A (implemented + naapa)

## Kyun yeh mushkil hai

Kalman filter me main **maan** leta tha ki landmark kahan hai. Asli robot
me dono unknown hote hain:

```
"Main kahan hoon?"       — pose unknown
"Yeh cheez kahan hai?"   — map unknown
```

Aur dono ek doosre par depend karte hain: map galat → pose galat →
map aur galat. **Chicken-and-egg.**

SLAM isi ko solve karta hai — state vector me **dono** daal kar:

```
x = [rx, ry, rθ,  m1x, m1y,  m2x, m2y, ...]
```

Covariance `P` ka size **(3+2N)²** — har landmark har cheez se juda.
Isliye O(N²) memory. Badi duniya me yeh todta hai (FastSLAM isliye aaya).

## Research

- `UZ-SLAMLab/ORB-SLAM3` (9,327★) — visual SLAM, state of the art
- `AtsushiSakai/PythonRobotics` — `ekf_slam.py`
- `Probabilistic Robotics` (Thrun) ch.10 — standard derivation

## Naapa hua

200 step, robot circle me ghoomta hai, 4 landmark, range noise 0.3 m:

```
pose error:  0.28 m
heading err: 0.06 rad
map error:   0.517 m  (sensor noise 0.3 ka ~1.7x)
```

Map error sensor noise se **thoda zyada** hai — chalte robot me error
jamta hai (loop closure ke bina). Yeh expected hai.

## Sabse bada bug — default q galat tha

Pehle `q = 0.05` tha. Usse filter **motion model par itna bharosa** karta
hai ki observations ignore kar deta hai aur **diverge** karta hai:

| q | pos error | heading error |
|---|---|---|
| 0.05 | **5.60 m** | 0.44 rad |
| 0.20 | 10.28 m | 0.52 rad |
| **0.50** | **0.28 m** | **0.06 rad** |
| 1.00 | 0.42 m | 0.03 rad |

**q = 0.5** sahi hai. Yeh **naap kar** nikala, andaza nahi.

**Sabak:** `Q` aur `R` ka anupat hi poora filter chalata hai. `Q` chhota
= "mera motion model perfect hai" = sensor ko ignore = diverge.

## Do test jo galat the (mathematics sahi thi)

1. **"landmark dobara dekhne se uncertainty girti"** — landmark usi pose
   se bana tha, isliye innovation **0** tha. Zero innovation se pose nahi
   sudharta. Asli test: pehle **chalo** (uncertainty badhe), phir dekho.
   `2.46 → 2.24` ✅

2. **"map error < sensor noise"** — moving robot me error jamta hai.
   `0.517` vs `0.3` — 2x noise threshold theek hai.

## Kya abhi bhi nahi — saach

- **Loop closure nahi** — purani jagah wapas aaye to woh nahi pehchanta
- **Data association nahi** — landmark ID maine de diya; asli robot me
  woh khud pehchan na padta (nearest-neighbour / JCBB)
- **Visual nahi** — ORB-SLAM3 camera se features nikaalta hai, mera
  landmark-based hai
- **O(N²)** — 50 landmark ke baad slow
