"""Level design — Kishōtenketsu (起承転結) 4-act structure.

## Research

Nintendo (Koichi Hayashida, Super Mario 3D World) ka level design method
Kishōtenketsu par based hai — 4-act Japanese story structure:

  KI (起)   — INTRODUCE: mechanic safe jagah par, girne se nuksan nahi
  SHO (承)   — DEVELOP:   ab string of challenges, danger add
  TEN (転)   — TWIST:     mechanic ko ulta karo, naya constraint
  KETSU (結) — CONCLUDE:  finale jo sab kuch ek saath maange

Miyamoto ka SMB 1-1 "silent tutorial" hai — ek line text ke bina sikhata
hai: chalna, jump, Goomba maarta hai, ? block mushroom deta hai.

**Teaching without words:** "the only way through" — mechanic aisi jagah
introduce karo jahan wahi ek safe raasta ho. Pit = "jump", ledge = "climb".

**Difficulty sawtooth:** naya mechanic introduce karne se perceived
difficulty GIRTI hai (player phir se novice hai), phir ramp chadhta hai.
Isliye seedha mushkil level bura lagta hai — pehle sikhana padta hai.

Yeh module woh structure generate karta hai, haath se nahi.
"""
from __future__ import annotations

from dataclasses import dataclass


@dataclass
class Beat:
    """Ek act — level ka ek hissa."""
    act: str            # 'ki' | 'sho' | 'ten' | 'ketsu'
    label: str
    difficulty: float   # 0.0 - 1.0
    hazards: int
    safe: bool          # girne se nuksan nahi?
    note: str


@dataclass
class LevelPlan:
    """Poora level plan — 4 beat."""
    beats: list[Beat]
    total_hazards: int
    peak: float
    seed: int

    def curve(self) -> list[float]:
        return [b.difficulty for b in self.beats]

    def is_sawtooth(self) -> bool:
        """Difficulty girke phir chadhe — sawtooth shape."""
        c = self.curve()
        if len(c) < 4:
            return False
        return c[1] > c[0] and c[3] >= c[1]


# ── difficulty targets ──────────────────────────────────────────────

# Har act ka base difficulty. Research se: introduce par difficulty GIRTI
# hai (novice again), phir ramp.
ACT_PROFILE = {
    "ki":    {"base": 0.10, "hazards": 0, "safe": True,
              "note": "safe jagah — girne se nuksan nahi"},
    "sho":   {"base": 0.40, "hazards": 2, "safe": False,
              "note": "string of challenges, pehla asli khatra"},
    "ten":   {"base": 0.60, "hazards": 3, "safe": False,
              "note": "twist — mechanic ulta ya naya constraint"},
    "ketsu": {"base": 0.85, "hazards": 4, "safe": False,
              "note": "finale — sab kuch ek saath"},
}

ACT_LABEL = {
    "ki": "Introduce", "sho": "Develop",
    "ten": "Twist", "ketsu": "Conclude",
}

ACTS = ("ki", "sho", "ten", "ketsu")


def _rng(seed):
    """Seeded xorshift32 — Math.random nahi, deterministic."""
    s = (seed & 0xFFFFFFFF) or 1

    def r():
        nonlocal s
        s ^= (s << 13) & 0xFFFFFFFF
        s ^= s >> 17
        s ^= (s << 5) & 0xFFFFFFFF
        s &= 0xFFFFFFFF
        return s / 4294967296

    return r


def plan(seed: int = 1, intensity: float = 1.0) -> LevelPlan:
    """4-act level plan banao.

    @param seed       determinism ke liye
    @param intensity  0.5 = aasan, 1.0 = normal, 1.5 = kathin
    """
    if not isinstance(intensity, (int, float)) or intensity <= 0:
        intensity = 1.0
    intensity = max(0.3, min(2.0, float(intensity)))
    r = _rng(seed)
    beats = []
    for act in ACTS:
        p = ACT_PROFILE[act]
        jitter = (r() - 0.5) * 0.10
        d = max(0.0, min(1.0, p["base"] * intensity + jitter))
        if act == "ki":
            hz = 0                      # introduce me hazard NAHI
        else:
            hz = max(1, round(p["hazards"] * intensity + (r() - 0.5)))
        beats.append(Beat(act=act, label=ACT_LABEL[act],
                          difficulty=round(d, 3), hazards=hz,
                          safe=p["safe"], note=p["note"]))
    # sawtooth guarantee — ketsu sabse mushkil
    if beats[3].difficulty < beats[1].difficulty:
        beats[3].difficulty = round(min(1.0, beats[1].difficulty + 0.15), 3)
    return LevelPlan(beats=beats,
                     total_hazards=sum(b.hazards for b in beats),
                     peak=max(b.difficulty for b in beats),
                     seed=seed)


def check(plan_: LevelPlan) -> list:
    """Plan sahi hai? Kamiyon ki list do (khaali = theek)."""
    bad = []
    if len(plan_.beats) != 4:
        return ["4 act chahiye, mile " + str(len(plan_.beats))]
    acts = [b.act for b in plan_.beats]
    if acts != list(ACTS):
        bad.append("act ka kram galat: " + ",".join(acts))
    ki, sho, ten, ketsu = plan_.beats
    if not ki.safe:
        bad.append("ki safe nahi — introduce me nuksan nahi hona chahiye")
    if ki.hazards != 0:
        bad.append("ki me " + str(ki.hazards) + " hazard — introduce me 0 chahiye")
    if sho.difficulty <= ki.difficulty:
        bad.append("sho ki se mushkil nahi — develop nahi hua")
    if ketsu.difficulty < sho.difficulty:
        bad.append("ketsu sho se aasan — finale kamzor")
    if not plan_.is_sawtooth():
        bad.append("difficulty sawtooth nahi (kidhar girna chahiye)")
    return bad


def describe(plan_: LevelPlan) -> dict:
    """Report ke liye — JSON-safe."""
    return {
        "seed": plan_.seed,
        "acts": [{"act": b.act, "label": b.label,
                  "difficulty": b.difficulty, "hazards": b.hazards,
                  "safe": b.safe, "note": b.note} for b in plan_.beats],
        "total_hazards": plan_.total_hazards,
        "peak": plan_.peak,
        "curve": plan_.curve(),
        "sawtooth": plan_.is_sawtooth(),
        "problems": check(plan_),
    }


def ascii_curve(plan_: LevelPlan, width: int = 40) -> str:
    """Difficulty curve ko text me dikhao — report ke liye."""
    rows = []
    for b in plan_.beats:
        n = max(1, int(round(b.difficulty * width)))
        bar = "#" * n + "." * (width - n)
        rows.append("  " + b.act.ljust(6) + "|" + bar + "| "
                    + ("safe" if b.safe else str(b.hazards) + " hazard"))
    return "\n".join(rows)
