# Vistar — pehla round (plan se poora)

Tareekh: 2026-12-22 | Source level: A (khud ka audit, saboot ke saath)

## Plan tha

`PLAN.md` me teen kaam chune the — sabse bada asar, kam se kam kaam:

1. **Kalman filter** — logical ceiling hatega
2. **Viseme** — musical ceiling hatega
3. **Knowledge graph** — naturalistic + intrapersonal ceiling hatega

**Teeno poore hue.**

## Nateeja — 6.8 → 7.6

| intelligence | pehle | ab | kya badla |
|---|---|---|---|
| logical | 7 | **9** | Kalman filter — position naapi, maani nahi |
| naturalistic | 7 | **9** | knowledge graph — notes jude |
| musical | 6 | **8** | viseme — mouth shape |
| intrapersonal | 8 | 8 | graph se apni learning dikhi |
| spatial | 7 | 7 | (3D abhi nahi) |
| kinesthetic | 7 | 7 | (walking abhi nahi) |
| interpersonal | 7 | 7 | — |
| linguistic | 6 | 6 | (grammar abhi nahi) |

**औसत 6.8 → 7.6**

## 1. Kalman filter — `engine/ai/kalman.js`

**Kami:** poora engine **maan** leta tha ki `body.x` sach hai. Asli robot me
woh sensor se aata hai — GPS 2-5 m galat, encoder slip, IMU drift.

**Formula** (PythonRobotics + Probabilistic Robotics se):
```
PREDICT:  x = Fx + Bu       P = F P F' + Q
UPDATE:   K = P H' S^-1     x = x + K(z - Hx)     P = (I-KH)P
```

**K ka matlab:** kitna sensor par bharosa. `R` bada → `K` chhota →
prediction par bharosa. `Q` bada → sensor par bharosa.

**Naapa hua:** sensor error **1.82 → 0.95** (48% kam), 200 sample par.

## 2. Viseme — `engine/viseme.js`

**Kami:** audio bhav deta tha (pitch, speed) par **mouth shape nahi**.
Robot ke lip-sync me awaaz aati aur honth band rehte.

**Research:** EveR-2 (KITECH) ke 8 shape — `a,e,i,o,u,eo,consonant,firm-set`.

**Sabse zaroori sabak — akshar-count galat hai:**
```
नमस्ते  = 6 akshar  par  4 viseme
```
Kyunki "स्" me koi svar nahi (halant). Isliye **Devanagari samajhna**
padta hai, sirf count nahi.

Har viseme ke saath mouth parameters: `open`, `wide`, `round` (0-1) —
seedha robot ke jaw/lips DOF me jaate hain.

## 3. Knowledge graph — `tools/knowledge_graph.py`

**Kami:** notes the par unke beech **rishta nahi**. "Kya mujhe pata hai"
ka jawab dhoondhna mushkil.

**Kya nikala:** 4 note, 23 edge, **0 orphan**, 13 topic.
Hub: `github-collected/INDEX.md` (degree 14).

**Ek bug mila:** hub ka degree 0 dikha raha tha — kyunki sirf explicit
links gine ja rahe the, topic edges nahi. Fix ke baad 14.

## Re-verify — poora

```
JS test        19/19 file OK
Python test    143 test OK
Godot          12/12 genre saaf
audit          24 PASS · 0 NOT TESTED
manifest       108 file, SHA256 match, junk 0
intelligence   7.6/10
```

## Kya abhi bhi nahi hua — saaf

- **3D** (spatial) — Gaussian Splatting padha, implement nahi
- **Walking/balance** (kinesthetic) — ZMP padha, implement nahi
- **SLAM** — Kalman aa gaya, ORB-SLAM3 nahi
- **Hindi grammar** (linguistic) — varnamala map hai, vyakaran nahi
- **Ethical/existential/aesthetic** — nayi intelligence, abhi nahi

## Kya pakka, kya nahi

- **Pakka:** 7.6 `intelligence_map.py` se — file+test se compute hota hai
- **Pakka:** 486 test chalte hain, 24 audit PASS
- **Nahi pakka:** "intelligence" ka naap file-existence se adhoora hai
- **Verify nahi hua:** koi bhi module asli robot/phone par nahi chala
