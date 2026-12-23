# ML enemy — 4 asli bug jo check karte waqt mile

Tareekh: 2026-12-23 | Source level: A (naapa)

## Arjun: "ekikrit ho gya, error ya bug, check karo"

Check kiya — **4 asli bug** mile. Sab ML enemy ke.

## Bug 1 — ML enemy ban hi nahi raha tha

```js
if (enemies.length % 2 === 1 && window.GFRL) { ... }
enemies.push(eb);
```

`enemies.length` **push se PEHLE** check hota tha. Pehla enemy par
`length = 0` → `0 % 2 === 1` → **false** → koi ML enemy nahi.

**Naapa:** `mlEnemies: 0`

**Fix:** alag counter jo har enemy par badhta hai.

## Bug 2 — counter level reload par reset nahi hota tha

Level **do baar** load hota hai (init + reset). Counter global tha,
isliye doosri baar 2 ho jaata aur phir bhi koi ML enemy nahi banta.

**Fix:** `loadLevel()` me `window.__enemyCount = 0`.

## Bug 3 — `continue` physics step skip kar raha tha

```js
if (e.isML && e.ml) {
  ...
  e.brain.state = 'ml';
  continue;            // ← e.step() line 353 par hai, skip ho gaya
}
...
e.step(dt, solids, solidHash);
```

**Enemy hilta hi nahi tha.** Naapa: `'dushman hile' fail`.

**Fix:** `continue` se pehle `e.step(dt, solids, solidHash)` chalao.

## Bug 4 — `__game.enemies` getter me `isML` nahi tha

```js
get enemies() { return enemies.map(e => ({ x: e.x, vx: e.vx, state: ... })); }
```

Test `e.isML` padh raha tha — getter me field hi nahi thi, isliye
hamesha `false` dikhta tha.

**Yeh testability ka bug hai** — code sahi ho par test na dekh paye.

**Fix:** getter me `isML`, `mlSteps`, `mlEps` bhi expose.

## Nateeja

```
before: ML enemy 0, 'dushman hile' fail
after:  ML enemy 1, x 30.00 -> 27.55, 471 step, eps 0.187
```

**Browser: 9/9 → 11/11** (2 naye regression test).

## Sabak

**"Ekikrit ho gaya" ka matlab "chal raha hai" nahi.**

Maine ML enemy joda tha — code likh diya, commit kar diya. Par:
- Woh **bana hi nahi** tha (condition galat)
- Bana to **hilta nahi** tha (`continue`)
- Aur test use **dekh hi nahi** sakta tha (getter)

**Teen layer me fail.** Sirf chalane se pata chala.

**Sabak: joda hua code ko CHALA KAR dekho — likh kar nahi.**

## Kya abhi bhi nahi

| cheez | halat |
|---|---|
| **ML enemy ka long-run test** | nahi — 2.5s sirf |
| **ML vs rule-based comparison** | nahi — kaun jeetta |
| **Enemy save/load** | nahi — seekha hua kho jaata |
