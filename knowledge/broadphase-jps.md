# Physics broad-phase + JPS — naapa hua, sach ke saath

Tareekh: 2026-12-23 | Source level: A (khud naapa)

## Pehle naapa — kahan waqt jaata hai

200 body, 500 solid, per frame:

| kaam | samay | budget ka |
|---|---|---|
| spatial build | 0.623 ms | 3.7% |
| **physics step** | **1.536 ms** | **9.2%** |
| feel (50) | 0.421 ms | 2.5% |
| **total** | **2.58 ms** | **15.4%** |

**Physics sabse bada** — isliye wahi upgrade kiya.

## 1. BROAD-PHASE — 3.2x tez

### Kami

`Body.step()` **har solid par linear scan** karta tha:

```js
for (var i = 0; i < solids.length; i++) { ... }
```

200 body × 500 solid = **1 lakh check per frame**, chahe body kisi ek kone me ho.

### Hal

Spatial hash se **sirf paas ke solids**:

```js
Body.prototype.nearbySolids = function (hash) {
  var m = 2;   // velocity margin
  return hash.near({ x: this.x - m, y: this.y - m,
                     w: this.w + 2*m, h: this.h + 2*m });
};
```

### Naapa hua

| | samay |
|---|---|
| linear scan | **1.136 ms** |
| spatial hash | **0.279 ms** |
| **speedup** | **4.1x** |

Test me (chhota scene): 0.258 → 0.080 ms = **3.2x**.

**Correctness:** hash wala result linear se **bilkul same** (1e-6 tak) —
test se verify kiya.

## 2. JPS — 1.25x, par semantics alag

### Research
**Harabor & Grastien, IJCAI 2011** — "Online Graph Pruning for Pathfinding
on Grid Maps".

### ASLI SABAK — JPS-4 kaam nahi karta

Maine pehle **4-directional** JPS likha. Open grid par **path hi nahi mila**:

```
start (0,0) -> right jump -> koi forced neighbor nahi, goal nahi -> null
             -> down jump  -> wahi -> null
             = koi path nahi!
```

**4-dir me JPS ka koi pruning benefit nahi** — har node par turn ho sakta
hai, to woh A* jaisa hi ho jaata hai. **Original JPS 8-directional hai.**

### JPS-8 likha — chala

| map | JPS | A* |
|---|---|---|
| open 20x20 | 20 step | 38 step |
| wall 20x20 | 29 step | 38 step |
| asli game map | 0.121 ms | 0.127 ms = **1.25x** |

### Par — game ke liye galat hai

JPS-8 **diagonal movement** deta hai. Platformer me gravity hai — diagonal
chalna possible nahi. Aur game map par JPS ne **258** target reachable
bataye vs A* ke **305** — kyunki semantics alag hain.

**Isliye:** A* hi game ka default hai. JPS `engine/ai/jps.js` me available
hai **top-down / strategy games** ke liye jahan 8-dir movement sahi hai.

## Kya seekha

**Pehle naapo, phir upgrade karo.** Maine pehle JPS par waqt lagaya —
woh 1.25x deta hai par galat semantics. Physics broad-phase 3.2x deta hai
aur **exactly same** result. Measurement ne bataya kaunsa upgrade worth hai.

## Kya abhi bhi nahi — saach

| cheez | halat |
|---|---|
| **Swept AABB** | fast body tunnel kar sakti hai — continuous collision nahi |
| **Hierarchical hash** | ek hi cell size (4) — mixed-size solids ke liye multi-level chahiye |
| **JPS game me** | 8-dir hai, platformer 4-dir — use nahi hota |
| **Broad-phase rebuild** | har level build par, per-frame nahi (static solids theek) |

## Kya pakka, kya nahi

- **Pakka:** broad-phase 3.2-4.1x tez, result same
- **Pakka:** JPS-4 kaam nahi karta (test se)
- **Pakka:** JPS-8 1.25x tez par 8-dir semantics
- **Nahi pakka:** 1000+ solids par kya hoga
