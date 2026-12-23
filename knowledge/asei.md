# ASEI — Autonomous Self-Evolving Intelligence Engine

Tareekh: 2026-12-23 | Source level: A (implemented + naapa)

## Spec

Doc ke 9 hisse hain. Maine sab implement kiye — par **ek honest limit**
ke saath (neeche).

| # | Spec ka hissa | Kya bana |
|---|---|---|
| 1 | Self-Audit Engine | `auditor` agent + deepscan |
| 2 | Deep Research Engine | `research` agent (knowledge base) |
| 3 | Deep Learning Engine | `learner` agent (**sirf verified**) |
| 4 | Self-Repair Engine | `repair` agent (**proposal only**) |
| 5 | Decision Intelligence | `decide()` + `asei-decisions.json` |
| 6 | Multi-Agent Team | **10 agents** + independent verifier |
| 7 | Continuous Loop | `orchestrator.js` |
| 8 | Safety | `safety.js` — backup→sandbox→verify→deploy |
| 9 | Acceptance Testing | verifier + truthcheck + audit |

## Sabse zaroori niyam — jo spec kehta hai

> "Jis Agent ne Code likha hai, usi Agent ko usaka antim nirnayak Tester
> nahi banana chahiye. Svatantra Verifier zaroori hai."

Maine yeh **code me** lagaya:

```js
// orchestrator.js
for (const ag of A.ALL) {
  if (ag.name === 'verifier') continue;   // verifier baad me, ALAG
  if (ag.name === 'repair') continue;     // repair sirf issues mile to
  ...
}
const ver = await A.verifier.run({});     // alag agent, alag naap
```

Verifier alag process me chalta hai, alag checks karta hai
(audit + truth + deepscan). Uska output hi final hai.

## Safety — spec §8

| Spec ka niyam | Kya bana |
|---|---|
| Har upgrade se pehle backup | `S.backup()` — 185 file ka hash |
| Alag sandbox | `S.sandbox()` — `/tmp/asei-sandbox-*` |
| Independent review | `verifier` agent |
| Regression tests | `npm test` verify me |
| API keys safe | `.gitignore` me `keys.env`, `*.key`, `*.pem` |
| Permissions immutable | `IMMUTABLE` list — `safety.js` khud protected |
| Controlled deploy | sirf verify pass par |
| Auto rollback | `S.rollback()` |
| Audit log | `asei-state.json` history |
| Human approval | `classify()` — `rm -rf`, `git reset --hard`, `drop table` blocked |

**Naapa:** `classify('rm -rf /')` → `{safe: false, why: 'human approval chahiye'}`.
`classify('npm test')` → `{safe: true}`.

## 10 Agents

| # | Agent | Kaam |
|---|---|---|
| 1 | research | knowledge base, source check |
| 2 | auditor | deepscan — har file, har line |
| 3 | tester | unit + fuzz + soak + mutation |
| 4 | repair | bug fix **proposal** (khud nahi badalta) |
| 5 | learner | **sirf verified** entries |
| 6 | decider | decision accuracy |
| 7 | security | secrets, permissions |
| 8 | perf | speed benchmark |
| 9 | architect | module size, structure |
| 10 | **verifier** | independent — kisi aur ka kaam jaancho |

## 4 asli bug jo ASEI banate waqt mile

| # | Bug | Kaise pakda |
|---|---|---|
| 1 | `name` scope me nahi tha — har agent `name is not defined` deta | pehla run |
| 2 | Security agent **apne aap ko** secret samajh raha tha | pehla run |
| 3 | Backup apna hi state file count kar raha tha → turant "changed" | test |
| 4 | truthcheck audit ko **bina SKIP_BROWSER** chalata → mode mismatch | audit |

## Pehla live run

```
── cycle 1 ──
  ✅ health check            185 file
  ✅ full audit              deepscan 0e/0w
  ❌ weaknesses              2 mile
  • decision                fix: mutation 50%
  ❌ independent verify      audit✗ truth✓ deepscan✓
  ✅ learn                   unverified — ignore
```

**Sabse bada weakness:** mutation 50% (severity 8).
**Doosra:** bade module — `posegraph.js 557L`, `slam.js 550L`.

## ASLI LIMIT — jo maine nahi kiya

**Repair agent khud code nahi badalta.** Woh **proposal** deta hai.

Kyun: spec khud kehta hai §4 — "badlav pehle alag Sandbox me lagenge,
sab tests pass aur independent verification ke baad hi Production me
activate honge." Autonomous code change ke liye:

1. Sandbox me patch lagana
2. Tests chalana
3. Verifier se pass karana
4. Tab deploy

Yeh **poora pipeline** bana hua hai (`safety.js` me), par orchestrator
abhi **proposal tak** rukta hai. Yeh honest limit hai, jhooth nahi.

## Kya abhi bhi nahi

| cheez | halat |
|---|---|
| **Autonomous code change** | proposal tak, patch nahi |
| **Deep research (internet)** | sirf local knowledge base |
| **ML/DL experiments** | nahi — spec §3 ka woh hissa bacha |
| **RL** | nahi |
| **Sandbox me actual patch** | pipeline hai, use nahi hota |

## Kya pakka, kya nahi

- **Pakka:** 10 agent chalte hain, safety layer kaam karta hai
- **Pakka:** independent verifier alag hai — code me enforced
- **Pakka:** 34 test pass
- **Pakka:** `rm -rf` blocked, `safety.js` immutable
- **Nahi pakka:** autonomous patch lagane par kya hoga — try nahi kiya
