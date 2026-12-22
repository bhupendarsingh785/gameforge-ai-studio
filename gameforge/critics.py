"""Critics — 8 alag nazariye se game design ko jaancho.

Arjun: "multiple intelligence hona jaruri hai... samajhdari"

Ek critic ek hi cheez dekhta hai. 8 critic mil kar woh karte hain jo ek
model nahi kar sakta: **alag-alag lens se dekhna**.

Yeh "8 alag model" nahi hai — yeh **8 alag sawaal** hain. Ek hi code, 8 lens.
Research (AI_GAME_CREATION_PIPELINE.md): "A single model can perform multiple
roles; role boundaries are contracts and audit logs."

Har critic 0-10 deta hai aur **kaaran** likhta hai. Bina kaaran score bekaar.
"""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Verdict:
    critic: str
    score: int          # 0-10
    reason: str

    @property
    def ok(self) -> bool:
        return self.score >= 6


# ── critics ─────────────────────────────────────────────────────────

def playability(spec: dict, art: dict) -> Verdict:
    """Kya player asli me khel sakta hai? Controls, jeet, restart."""
    gd = art["script"]
    missing = []
    for tok, why in (("_physics_process", "game loop"),
                     ("Input.", "input"),
                     ("_draw", "rendering")):
        if tok not in gd:
            missing.append(why)
    if "reload_current_scene" not in gd:
        missing.append("restart")
    if missing:
        return Verdict("playability", 2, "kami: " + ", ".join(missing))
    return Verdict("playability", 9, "loop + input + draw + restart sab hai")


def clarity(spec: dict, art: dict) -> Verdict:
    """Player ko pata chalta hai kya karna hai? HUD, instructions."""
    gd = art["script"]
    score, notes = 10, []
    if "draw_string" not in gd:
        score -= 4; notes.append("koi text/HUD nahi")
    else:
        low = gd.lower()
        if not any(k in low for k in ("arrow", "wasd", "space", "touch", "chalna", "jump")):
            score -= 2; notes.append("controls nahi bataye")
    if "goal" not in spec.get("acceptance_tests", [""])[0].lower() and \
       "win" not in gd.lower() and "won" not in gd.lower() and \
       "game_over" not in gd:
        score -= 2; notes.append("jeet/haar ka ishara nahi")
    return Verdict("clarity", max(0, score),
                   "; ".join(notes) if notes else "HUD + controls + goal saaf")


def balance(spec: dict, art: dict) -> Verdict:
    """Bahut mushkil ya bahut aasan?"""
    gd = art["script"]
    score, notes = 10, []
    # gravity vs jump — jump gravity se kaafi bada ho
    import re
    gj = re.search(r"JUMP_VELOCITY\s*:=\s*([\d.]+)", gd)
    gg = re.search(r"GRAVITY\s*:=\s*([\d.]+)", gd)
    if gj and gg:
        jv, gv = float(gj.group(1)), float(gg.group(1))
        h = jv * jv / (2 * gv)
        if h < 40:
            score -= 3; notes.append(f"jump bahut chhoti ({h:.0f}px)")
        elif h > 400:
            score -= 2; notes.append(f"jump bahut badi ({h:.0f}px)")
    # dushman/obstacle ki ginti
    n_hazard = gd.count("Vector2(") - 1
    if n_hazard > 20:
        score -= 2; notes.append("bahut zyada cheezein")
    return Verdict("balance", max(0, score),
                   "; ".join(notes) if notes else "jump aur hazards theek")


def feel(spec: dict, art: dict) -> Verdict:
    """Game feel — coyote, buffer, variable height."""
    from .genres import get
    g = get(spec["genre"])
    gd = art["script"]
    if not g.feel:
        return Verdict("feel", 8, f"{g.id} me feel lagu nahi hota (sahi hai)")
    have = [k for k in ("COYOTE_TIME", "JUMP_BUFFER", "JUMP_CUT",
                        "APEX_HANG", "coyote", "coyote_timer") if k in gd]
    if len(have) >= 3:
        return Verdict("feel", 9, "feel core hai: " + ", ".join(have[:3]))
    if have:
        return Verdict("feel", 6, "aadha feel: " + ", ".join(have))
    return Verdict("feel", 3, "feel nahi — jump flat lagegi")


def scope(spec: dict, art: dict) -> Verdict:
    """Jhootha dawa to nahi kar raha?"""
    readme = art["readme"].lower()
    bad = []
    for w in ("production-ready", "aaa", "complete game", "finished game"):
        if w in readme:
            bad.append(w)
    if bad:
        return Verdict("scope", 2, "jhootha dawa: " + ", ".join(bad))
    if "starter" in readme or "not a finished" in readme:
        return Verdict("scope", 9, "saaf kehta hai starter hai")
    return Verdict("scope", 6, "dawa theek par saaf nahi likha")


def robustness(spec: dict, art: dict) -> Verdict:
    """Tootega to kya hoga?"""
    gd = art["script"]
    score, notes = 10, []
    # clamp hai?
    if "clampf" not in gd and "clamp(" not in gd:
        score -= 3; notes.append("position clamp nahi — duniya se bahar ja sakta")
    # restart hai?
    if "reload_current_scene" not in gd:
        score -= 3; notes.append("restart nahi")
    # game_over state
    if "game_over" not in gd and "won" not in gd:
        score -= 2; notes.append("end state nahi")
    return Verdict("robustness", max(0, score),
                   "; ".join(notes) if notes else "clamp + restart + end state")


def originality(spec: dict, art: dict) -> Verdict:
    """Generic to nahi? Genre ke hisaab se kuch khaas hai?"""
    from .genres import get
    g = get(spec["genre"])
    gd = art["script"]
    # genre ka apna marker hai?
    markers = {
        "top_down": "keys", "runner": "distance",
        "platformer": "pickups", "adventure": "pickups",
        "prototype": "pickups", "puzzle": "time_left",
        "shooter": "enemies", "racing": "time_alive",
        "strategy": "keys", "tower_defense": "enemies",
        "card": "score", "sandbox": "won",
    }
    if g.id == "sandbox":
        # sandbox ka mechanic hi "koi goal nahi" hai — woh sahi hai
        return Verdict("originality", 8, "sandbox: koi goal nahi (by design)")
    # purana _main_2d `coin_positions` likhta hai, generic `pickups` —
    # dono chalein, warna jhootha originality blocker aata hai
    if markers.get(g.id, "") in gd or (markers.get(g.id) == "pickups" and "coin_positions" in gd):
        return Verdict("originality", 8, f"{g.id} ka apna mechanic hai")
    return Verdict("originality", 4, "genre ka khaas mechanic nahi dikha")


def accessibility(spec: dict, art: dict) -> Verdict:
    """Naya player khel sakta hai? Touch? Font size?"""
    gd = art["script"]
    score, notes = 10, []
    if "InputEventScreenTouch" in gd or "touch" in gd.lower():
        pass
    else:
        score -= 3; notes.append("phone par touch nahi")
    # font size >= 16?
    import re
    sizes = [int(x) for x in re.findall(r",\s*(\d+),\s*Color", gd)]
    if sizes and min(sizes) < 14:
        score -= 2; notes.append(f"font chhota ({min(sizes)}px)")
    return Verdict("accessibility", max(0, score),
                   "; ".join(notes) if notes else "touch + padhne layak font")


def design(spec: dict, art: dict) -> Verdict:
    """Kishōtenketsu — 4-act structure hai ya seedha mushkil?

    Research (Nintendo/Hayashida): level 4 act me hona chahiye —
    introduce (safe), develop (harder), twist (remix), conclude (finale).
    Bina introduce ke seedha mushkil level naye player ko bhaga deta hai.
    """
    from .leveldesign import plan, check
    p = plan(spec.get("seed", 1))
    problems = check(p)
    if problems:
        return Verdict("design", 3, "; ".join(problems[:2]))
    c = p.curve()
    # curve chadhta hona chahiye
    if not (c[0] < c[1] < c[3]):
        return Verdict("design", 5, f"curve chadhta nahi: {c}")
    # kya generated code me koi structure ka nishaan hai?
    gd = art["script"]
    has_level = any(k in gd for k in ("pickups", "key_list", "obstacles",
                                     "enemies", "coin_positions", "keys_collected"))
    if not has_level:
        return Verdict("design", 5, "4-act plan theek par code me level nahi")
    return Verdict("design", 9,
                   f"4 act: safe -> {c[1]:.2f} -> {c[2]:.2f} -> {c[3]:.2f}")


CRITICS = [playability, clarity, balance, feel, design, scope,
           robustness, originality, accessibility]


def review(spec: dict, art: dict) -> dict:
    """Saare critics chalao. @returns {verdicts, total, max, grade, blockers}"""
    verdicts = []
    for c in CRITICS:
        try:
            verdicts.append(c(spec, art))
        except Exception as e:      # critic crash -> usko hi fail maano
            verdicts.append(Verdict(c.__name__, 0, f"critic crash: {type(e).__name__}"))
    total = sum(v.score for v in verdicts)
    mx = len(verdicts) * 10
    pct = round(100 * total / mx) if mx else 0
    grade = "A" if pct >= 85 else "B" if pct >= 70 else "C" if pct >= 55 else "D" if pct >= 40 else "F"
    blockers = [v for v in verdicts if v.score < 5]
    return {"verdicts": verdicts, "total": total, "max": mx,
            "pct": pct, "grade": grade,
            "blockers": blockers, "ok": not blockers}
