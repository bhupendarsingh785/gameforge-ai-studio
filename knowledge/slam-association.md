# Data association + loop closure — SLAM ke asli problem

Tareekh: 2026-12-22 | Source level: A (implemented + naapa)

## Research

- **Neira & Tardos 2001** — "Data association in stochastic mapping using
  the joint compatibility test" (IEEE T-RA)
- **Kaess 2009** — "Covariance Recovery ... for Data Association" (CMU)
- **Clemente 2007** — "Mapping Large Loops with a Single Hand-Held Camera"

**Kaess ka seedha sabak:**
> "Nearest neighbor ... will eventually fail once the uncertainties become
>  too large, as is the case when closing large loops."

Yeh hi wajah hai ki **Mahalanobis gating** chahiye, Euclidean distance nahi.

## Teen level

| level | kaise | kab fail |
|---|---|---|
| **NN** | Euclidean distance | uncertainty bade to fail |
| **IC** | Mahalanobis `νᵀ S⁻¹ ν < χ²(2)` | ambiguous jagah me fail |
| **JCBB** | sab measurements EK SAATH | — (par exponential) |

Maine **IC + JCBB-lite** kiya.

## Formula

```
ν = z - h(x)              (innovation)
S = H P Hᵀ + R            (innovation covariance)
D² = νᵀ S⁻¹ ν             (Mahalanobis)
accept if D² < χ²(2m, 0.95)
```

χ² table (95%): 2→5.991, 4→9.488, 6→12.592, 8→15.507

## Naapa hua — asli robot, ID ke bina

200 step, 4 landmark, noise 0.3 m, **ID diye bina** (robot khud pehchane):

```
pose error:     0.17 m
landmarks:      4  (4 asli — koi duplicate nahi)
```

Yeh **kaam karta hai** — association ne chaaron landmarks khud pehchane.

## Loop closure

**Pehle sirf count karta tha. Ab sudharta bhi hai:**

```
step 41, gap 40, landmark 0
closeLoop → corrected 0.396 m
```

Kaise: observation par **zyada bharosa** (`R` aadha) — kyunki loop closure
ka matlab hai "main yahan pehle aaya tha, yeh wahi cheez hai".

## Do asli bug jo mile

### 1. `step` sirf `update()` me badhta tha

Loop closure ka gap = `step - lastSeen[id]`. Par `step` sirf observation
par badhta tha, motion par nahi. Isliye gap **kabhi 30 cross nahi karta**
tha aur loop closure **kabhi trigger nahi hota** tha.

Fix: `predict()` me bhi `step++`.

### 2. Test galat tha — uncertainty zyada to gate chaudi

`associate(5, 1.5)` reject nahi ho raha tha. Maine socha bug hai.
**Nahi** — naya landmark banne par pose covariance bada hota hai, isliye
gate chaudi hoti hai. **Yeh Mahalanobis ka poora point hai** — uncertainty
ke hisaab se gate.

Test theek kiya: landmark ko pehle well-established karo, phir galat
bearing reject hoga.

## Kya abhi bhi nahi — saach

- **Visual nahi** — ORB-SLAM3 camera se ORB features nikaalta hai, mera
  landmark-based hai. Camera integration bada kaam hai.
- **Poora JCBB nahi** — mera "lite" hai: joint test karta hai, par
  branch-and-bound nahi. Ambiguous case me poora JCBB behtar hoga.
- **Loop correction simple hai** — `R` aadha karke update. Asli systems
  poora pose-graph optimize karte hain (g2o, GTSAM).
- **Lambi trajectory me drift** — 400 step par 6.11 m. Loop closure
  trigger hone par hi sudharta hai.
