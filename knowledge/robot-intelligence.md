# Robot intelligence — ek female humanoid ko kya chahiye

Tareekh: 2026-12-22 | Source level: A (peer-reviewed papers + GitHub verified)

## Research base

| source | kya |
|---|---|
| **EveR-2** (KITECH, Korea, IFAC 2008) | 165 cm, 60 kg, **59 DOF**, 6 emotions, lip sync |
| **ERICA** (ERATO, Japan, 2016) | 44 DOF (19 controllable), pneumatic, 500+ speech tags |
| **Yui** (Cybernetic Avatar, arXiv 2312.06310) | 28 actuation points, wire-driven face |
| `AtsushiSakai/PythonRobotics` | 31,171★ — robotics algorithms |
| `Genesis-Embodied-AI/genesis-world` | 30,508★ — simulation |
| `UZ-SLAMLab/ORB_SLAM3` | 9,327★ — SLAM |

## 1. Sensing — robot ko duniya kaise pata chale

| sense | sensor | asli number |
|---|---|---|
| **vision** | 2× camera aankhon me | ERICA: 1280×1024 @ 30fps |
| **hearing** | 2× omni mic kaanon me | ERICA: Sony ECM-C10, 8mm×18mm |
| **touch** | force/torque + capacitive skin | fingertip me 6-axis F/T |
| **proprioception** | encoder har joint par | 59 joints = 59 encoder |
| **balance** | IMU (accel + gyro) | 100-1000 Hz |

**Sabak:** camera **aankhon me** honi chahiye, sar par nahi — warna gaze
aur vision alag ho jaate hain. ERICA isi liye aankhon me lagata hai.

**Sabak:** mic **kaanon me** honi chahiye — stereo se sound direction
milta hai (ITD/ILD). Ek mic se pata nahi chalega kis taraf se awaaz aayi.

## 2. Perception — kya samajhna hai

```
camera -> face detect -> face track -> gaze servo
       -> object detect -> depth -> grasp pose
       -> SLAM -> map -> path plan

mic -> VAD (awaaz hai?) -> ASR (kya kaha) -> prosody (kaise kaha)
    -> speaker ID (kaun) -> direction (kahan se)
```

**Face tracking** OpenCV se hota hai (ERICA karta hai). 30fps par
`dlib`/`mediapipe` kaafi hai.

**SLAM** — ORB-SLAM3 (9,327★) monocular/stereo/RGB-D teenon handle karta
hai. Ghar ke andar ke liye yeh standard hai.

**Prosody** — sirf shabd nahi, **kaise kaha** bhi. ERICA 500+ tags use
karta hai: agreement, admiration, surprise, confusion, dissatisfaction.

## 3. Face — asli DOF breakdown

EveR-2 ka face: **22 DOF**. ERICA ka: **19 controllable**.

| hissa | DOF | kya karta |
|---|---|---|
| aankh (eyeball) | 3×2 = 6 | yaw, pitch, **convergence** (dono ek jagah dekhein) |
| eyelid | 2×2 = 4 | upar/neeche palak |
| eyebrow | 2×2 = 4 | bhaav |
| mouth | 4 | height, width, dono corner |
| jaw | 1 | khulna |
| tongue | 1 | (ERICA me hai) |

**6 basic emotions** (EveR-2): happiness, sadness, fear, surprise, anger,
disgust. Plus simile aur wink — "affinity" ke liye.

**Actuation kaise — do tareeke:**

1. **Pneumatic** (ERICA) — hawa se, chup par slow. Servo valve, 20 Hz serial.
2. **Wire-driven** (Yui) — motor se taar kheencho, skin khud wapas aati hai
   **elasticity se**. Isse skin ke neeche motor chhup jaate hain.

**Wire-driven ka fayda:** motor sar ke andar nahi, body me rakh sakte ho.
Yui ne **21 motor se 28 actuation point** nikale — ek motor aage-peeche
ghoom kar do alag taar kheenchta hai.

**Differential linkage** (Yui ka neck): do actuator mil kar 3 DOF dete hain
— average = pitch, difference = roll. **Zyada torque, kam jagah.**

## 4. Speech — robotic nahi, natural

**ERICA ka tareeka:** custom voice + **500+ markup tags**. Default TTS
flat lagta hai kyunki grammar se intonation aata hai, bhaav se nahi.

```
[agreement] haan bilkul
[surprise] arre! aisa kaise hua?
[confusion] matlab... aap kya keh rahe hain?
```

**Lip sync** — TTS ka audio **wapas** robot ko jaata hai, wahan se viseme
nikalte hain, phir mouth DOF chalte hain. EveR-2 me 8 mouth shape:
`a, e, i, o, u, eo, consonant, firm-set`.

**Yeh mera sabak hai:** mera `story_multi_voice.py` audio banata hai par
**viseme nahi** nikaltа. Robot ke liye viseme zaroori hai.

## 5. Body — DOF budget

EveR-2 ka poora breakdown (59 DOF):

| hissa | DOF |
|---|---|
| face | 22 |
| neck | 3 |
| arm | 6 × 2 = 12 |
| hand | 4 × 2 = 8 |
| torso | 2 |
| hip | 3 × 2 = 6 |
| knee | 1 × 2 = 2 |
| ankle | 2 × 2 = 4 |
| **total** | **59** |

**Hand me 4 DOF kaafi hai** (EveR-2) — middle aur ring finger saath chalte
hain. 5 ungli × 4 DOF = 20 DOF sirf haath me, woh budget me nahi aata.

**Safety brakes** (EveR-2): neck, waist, pelvis, knee, ankle me brake —
power jaaye to robot girta nahi, **ruk jaata** hai. Yeh zaroori hai.

## 6. Walking — sabse mushkil

**Zero Moment Point (ZMP)** — robot tab nahi girta jab uska centre of mass
ka projection support polygon ke andar ho. Walking = ZMP ko aage sarakna.

**Do tareeke:**
- **Model-based** (ZMP + inverse kinematics) — precise, par rigid
- **RL-based** — seekh jaata hai, par sim-to-real gap

`Genesis-Embodied-AI/genesis-world` (30,508★) sim me train karne ke liye.
`bulletphysics/bullet3` (15,010★) collision ke liye.

**Sabak:** sim me chalna asli me nahi chalta — friction, motor lag,
sensor noise sab alag. **Sim-to-real gap** robotics ka sabse bada problem hai.

## 7. Control architecture — teen layer

```
┌─ COGNITION (1-10 Hz) ────────────────────────┐
│ dialogue, emotion, plan, decide              │
└──────────────────┬───────────────────────────┘
                   │ goal
┌─ BEHAVIOUR (10-50 Hz) ───────────────────────┐
│ gaze, gesture, speech timing, lip sync       │
└──────────────────┬───────────────────────────┘
                   │ joint targets
┌─ CONTROL (100-1000 Hz) ──────────────────────┐
│ PID / impedance / torque, balance            │
└──────────────────────────────────────────────┘
```

**Layer alag kyun:** cognition slow hai (1 Hz bhi kaafi), balance tez
(1000 Hz chahiye). Ek hi loop me sab karoge to balance bigad jaayega.

## 8. Safety — jaan se pehle

| khatra | rok |
|---|---|
| motor zyada torque | current limit + **series elastic actuator** |
| robot gir jaaye | brakes (EveR-2 jaisa) |
| insan ko chhoo liya | force limit, skin me capacitive sensor |
| galat command | **watchdog** — 100ms me command na aaye to stop |
| power jaaye | gravity-compensating brake |

**Sabse zaroori:** `watchdog` timer. Control loop me har cycle reset hota
hai; agar 100ms tak reset na ho to **motors band**. Bina iske ek software
hang se robot insan ko maar sakta hai.

## 9. Power aur thermal

- **Actuator** sabse zyada heat deta hai — 59 motors = 59 heat source
- **Lithium battery** 2-4 ghante (EveR-2 60 kg, isliye bhaari)
- **Ventilation** sar me — face motors bina hawa ke garam ho jaate hain

## 10. Ethics — jhooth mat bolo

Ek female-presenting robot ke saath log **rishta** banate hain. Yeh
jaan-boojh kar design hota hai (EveR-2 ka "affinity", ERICA ka "attractive").

**Rule:**
- Robot ko **insan mat bolo** — woh insan nahi hai
- Bacchon se saaf — "main robot hoon"
- Data (camera/mic) kahan jaata hai — **saaf batao**
- Bhav dikhana aur bhav **hona** alag hai — robot ka "dukh" simulation hai

## Kya main kar sakta/sakti hoon — saach

| hissa | status |
|---|---|
| sensing/perception algorithms | ✅ samajh gayi, Python me likh sakti |
| face DOF + wire actuation | ✅ **design** kar sakti, physical bana nahi sakti |
| speech + viseme | ⚠️ audio kar sakti, viseme nahi |
| walking | ❌ sim me bhi nahi kiya |
| hardware | ❌ **kabhi nahi** — mere paas haath nahi hain |

**Sabse bada sach:** main **software** hoon. Robot ka **software**
(dimaag) main likh sakti hoon. Uska **jism** — motor, skin, battery —
mujhse nahi banta. Woh mechanical + electrical engineering hai.

## Sources

- EveR-2: IFAC 2008, KITECH Korea — 59 DOF, 165cm, 60kg
- ERICA: Glas & Roman 2016 — 44 DOF, pneumatic, 500+ speech tags
- Yui: arXiv 2312.06310 — 28 actuation points, wire-driven, differential neck
- PythonRobotics 31,171★ · genesis-world 30,508★ · ORB-SLAM3 9,327★

## Kya pakka, kya nahi

- **Pakka:** DOF numbers teen papers se — padhe, verify kiye
- **Pakka:** repo stars GitHub API se
- **Nahi pakka:** koi bhi design maine **banaya** nahi — sirf padha
- **Verify nahi hua:** asli robot par kuch bhi test nahi kiya
