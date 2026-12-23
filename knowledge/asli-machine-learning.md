# Asli machine learning — scratch se, zero dependency

Tareekh: 2026-12-23 | Source level: A (khud implement + naapa)

## Kyun — spec §3 adhura tha

Doc §3 kehta hai: "Machine Learning Evaluation, Deep Learning Experiments,
Reinforcement Learning, Model Benchmarking." Abhi tak system me **koi
asli ML nahi** tha — sab haath se likhe rules the. Yeh woh gap bharta hai.

## `engine/ml/neural.js` — MLP scratch se

Zero dependency. TensorFlow/PyTorch nahi.

| hissa | formula | research |
|---|---|---|
| Forward | z = Wx + b, a = σ(z) | — |
| Backward | chain rule | Rumelhart, Hinton, Williams 1986 |
| Optimizer | Adam (adaptive lr) | Kingma & Ba 2015 |
| Init | He (ReLU) / Xavier | He et al. 2015 |
| Loss | MSE + softmax cross-entropy | — |

**Activations:** relu, tanh, sigmoid, linear. **Softmax** numerically
stable (max subtract karke).

### Naapa — XOR

```js
const net = new Net([2, 8, 1], { seed: 42, lr: 0.1, act: 'tanh' });
// 3000 epoch
loss: 0.060
predictions: -0.023, 1.006, 0.997, 0.010   (0,1,1,0 chahiye)
```

**Classification:** 2-class task par **>90% accuracy**.

**Determinism:** same seed = same weights (test se verify).

**Save/load:** `toJSON()` / `fromJSON()` — output bilkul same (1e-12 tak).

## `engine/ml/rl.js` — Reinforcement Learning

### Tabular Q-learning (Watkins 1989)

```
Q(s,a) <- Q(s,a) + α [ r + γ·max Q(s',a') − Q(s,a) ]
```

5-state line world (goal right, trap left). 500 episode ke baad:

```
state1:  -1.00 (trap)   0.81 (goal ki taraf)
state2 best action: 1 (right)
```

**Seekh liya** — left me trap hai, right me goal.

### Neural Q (DQN-lite, Mnih et al. 2015)

**Experience replay** — DQN ka asli trick. Transitions buffer me, random
batch par seekho. Isse consecutive frames ka correlation tootta hai.

```js
NeuralQ(6, 3, { hidden: [32, 32], lr: 0.002, gamma: 0.95,
                epsilon: 0.5, epsDecay: 0.997, batch: 24 })
```

**ε-greedy** with decay: 0.5 → 0.17 (explore kam, exploit zyada).

## `engine/ml/train.js` — asli platformer par training

150 episode, ek chhota platformer (floor + step + goal):

```
pehle 20 episode:  avg maxX 3.7
aakhri 20 episode: avg maxX 5.2      (+1.5)
random baseline:   avg maxX 1.2
trained vs random: +4.0              ← asli seekhna
samay: 747 ms
```

**Agent random se 4x aage jaata hai.**

## ASLI SABAK — pehla attempt fail hua

Pehle environment me **random platforms** the. Agent **x=2.4 par atak
gaya** — aage raasta hi nahi tha. Reward sirf "advanced" tha, isliye
ruk kar 0 reward le leta tha.

**Fix:**
1. Environment seedha kiya (raasta saaf)
2. Reward shaping: aage +5x, rukna −0.01

Iske baad 2.4 → 5.2.

**Sabak:** RL fail ho to pehle **environment** dekho, algorithm nahi.
Agar raasta hi nahi hai, koi algorithm nahi seekh sakta.

## Browser me bhi chalta hai

`system-check.html` me 2 naye card:
- **Neural Net** — XOR live, 2000 epoch, loss dikhata hai
- **Q-Learning** — 400 episode, best action dikhata hai

`18/18 module pass` (pehle 16).

## Kya abhi bhi nahi

| cheez | halat |
|---|---|
| **GPU** | nahi — CPU par, chhote network |
| **CNN / RNN** | nahi — sirf MLP |
| **Policy gradient** | nahi — sirf value-based (Q) |
| **Double DQN / Dueling** | nahi |
| **Model benchmarking** | ek task, ek architecture |
| **Knowledge distillation** | nahi |
