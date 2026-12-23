# ML upgrade — Double DQN, Dueling, PPO, modern activations

Tareekh: 2026-12-23 | Source level: A (khud implement + naapa)

## Kyun — pehla ML kamzor tha

Naapa: plain NeuralQ maxX **5.2** (random 1.2). Theek par kamzor.
Teen asli kami thi.

## 1. Modern activations

`engine/ml/neural.js` me 4 naye:

| activation | research | kyun |
|---|---|---|
| **Leaky ReLU** | Maas et al. 2013 | "dying ReLU" se bachata |
| **ELU** | Clevert et al. 2015 | negative side smooth |
| **GELU** | Hendrycks & Gimpel 2016 | transformer ka default |

Naapa: `gelu(0)=0`, `gelu(1)=0.841`, `gelu(-1)=-0.159` — reference se match.

## 2. `trainGrad` — asli policy gradient

**BUG jo mila:** PPO me `trainMSE` ko **fake target** dekar policy
gradient nikala ja raha tha. Woh kaam nahi karta — MSE ka gradient
`2(out-target)/n` hota hai, jo policy gradient nahi hai.

Isliye PPO ka maxX **1.0** tha (random 1.2 se bhi kharab).

Fix: `Net.trainGrad(x, dOut)` — seedha `dL/dOutput` do, backprop chalao.
Naapa: action 1 ka logit -0.282 → 0.094 (sahi direction).

## 3. `engine/ml/dqn.js` — Double + Dueling

### Double DQN (van Hasselt et al. 2016, AAAI)

```
plain:   target = r + γ · max_a Q_target(s', a)
double:  target = r + γ · Q_target(s', argmax_a Q_online(s', a))
```

**Kyun:** `max` of noisy estimates **hamesha upar** hota hai
(overestimation bias). Action online net chunta hai, value target net
deta hai — bias kam.

**Target network** — har 40 step par online se copy.

### Dueling DQN (Wang et al. 2016, ICML)

```
Q(s,a) = V(s) + A(s,a) − mean_a A(s,a)
```

Value stream (state kitna accha) aur advantage stream (action se farak)
alag. Mean subtract **identifiability** ke liye — warna V aur A dono
shift ho sakte hain, same Q dete hue.

## 4. `engine/ml/ppo.js` — PPO (Schulman et al. 2017)

Clipped surrogate objective:

```
L = min( r·A,  clip(r, 1−ε, 1+ε)·A )      r = π_new/π_old
```

Plus **GAE** (Schulman 2016) advantage aur **entropy bonus** (exploration).

## 5. `engine/ml/bench.js` — 4 algorithm, ek task

```
algo      reach(20)   maxX      reward    sudhaar
--------------------------------------------------
plain     0/20        13.1      60.0      +8.4
double    0/20        12.9      59.2      +9.5
dueling   0/20        8.8       33.7      +6.1
ppo       0/20        1.0       -378.6    -0.0
--------------------------------------------------
random    0/20        1.1
```

**DQN: random se 12× behtar.**

## ASLI SABAK — 3 baar environment galat tha

### Baar 1: random platforms
Agent **x=2.4 par atak gaya** — aage raasta hi nahi tha.

### Baar 2: 1-tile step
Step x=8 par. Naapa: **perfect jump ke baad bhi player x=7.45 par atak
jaata hai** — step **climb hi nahi hota**. Yeh physics ki
penetration-direction limitation hai.

Matlab **koi bhi algorithm goal tak nahi pahunch sakta tha** — benchmark
physics naap raha tha, learning nahi.

### Baar 3: flat environment
Ab sirf chalna hai. DQN 13.1 tak pahuncha.

**Sabak: RL fail ho to pehle ENVIRONMENT verify karo — kya goal
pahunchne layak bhi hai?** `perfect policy` se test karo. Agar perfect
policy bhi fail kare, algorithm nahi, environment toota hai.

## Kya abhi bhi kamzor

| cheez | halat |
|---|---|
| **Goal reach 0/20** | 200-500 episode kam hai — 13/18 tak pahuncha |
| **PPO** | benchmark me 1.0 — update ke baad policy collapse |
| **CNN/RNN** | nahi |
| **GPU** | nahi — CPU |
| **Hyperparameter search** | nahi — haath se tune |

## Kya pakka

- **Pakka:** 43 ML test pass
- **Pakka:** DQN random se 12× behtar (naapa)
- **Pakka:** GELU/ELU/Leaky values reference se match
- **Pakka:** Double DQN target sync chalta hai
- **Pakka:** PPO gradient sahi direction me jaata hai
- **Nahi pakka:** PPO benchmark me kyun collapse hota hai
