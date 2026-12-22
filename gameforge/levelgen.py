"""Level generator — 4-act plan se ASLI level geometry.

## Problem jo solve hota hai

`leveldesign.plan()` 4-act plan deta tha (ki/sho/ten/ketsu, difficulty
0-1). Par generated GDScript me woh plan **utarta nahi tha** — sirf ek
flat pickup list hoti thi. Critic 9/10 deta tha kyunki curve theek tha,
par asli level me act-wise hisse nahi the.

Yeh module plan ko **asli tiles** me badalta hai: platforms, gaps,
pickups, enemies — har act ka apna hissa.

## Kishōtenketsu → geometry

  ki    safe jagah    -> chaudi platform, gap 0, koi enemy nahi
  sho   develop       -> gaps 2-3 tile, 1-2 enemy
  ten   twist         -> sabse chaudi gap + enemy saath
  ketsu conclude      -> sab kuch, phir goal

Difficulty 0-1 se gap width nikalti hai:
  gap = round(1 + difficulty * 4)   -> 1 se 5 tile
Isse 4-act curve **geometry me dikhta** hai, sirf number me nahi.
"""
from __future__ import annotations

from dataclasses import dataclass

from .leveldesign import plan as make_plan, LevelPlan

# Tile symbols
EMPTY = "."
SOLID = "#"
PLAYER = "P"
PICKUP = "o"
ENEMY = "E"
GOAL = "G"

ROWS = 12


@dataclass
class Level:
    """Asli level — rows of tiles."""
    grid: list            # list[str], har row ek string
    acts: list            # [(act_name, start_col, end_col)]
    pickups: int
    enemies: int
    seed: int

    @property
    def width(self) -> int:
        return len(self.grid[0]) if self.grid else 0

    @property
    def height(self) -> int:
        return len(self.grid)

    def rows(self) -> list:
        return list(self.grid)

    def act_at(self, col: int):
        """Is column par kaun sa act hai."""
        for name, a, b in self.acts:
            if a <= col < b:
                return name
        return None


def _rng(seed):
    s = (seed & 0xFFFFFFFF) or 1

    def r():
        nonlocal s
        s ^= (s << 13) & 0xFFFFFFFF
        s ^= s >> 17
        s ^= (s << 5) & 0xFFFFFFFF
        s &= 0xFFFFFFFF
        return s / 4294967296

    return r


def _safe_enemy_spot(grid, x, floor_row) -> bool:
    """Enemy yahan rakhna theek hai? Gap se 4 tile door ho.

    Playtest ne dikhaya: 2 tile door bhi kaafi nahi tha — jump ka landing
    zone 4-5 tile door hota hai, aur player seedha enemy par utarta tha.
    """
    for dx in range(-4, 5):
        cx = x + dx
        if cx < 0 or cx >= len(grid[0]):
            return False
        if grid[floor_row][cx] != SOLID:
            return False        # gap ke paas — landing zone
    return True


def build(plan_: LevelPlan, *, floor_row: int = 9) -> Level:
    """
    4-act plan ko asli level me badlo.

    @param plan_      leveldesign.LevelPlan
    @param floor_row  zameen kis row par (0 = sabse upar)
    """
    r = _rng(plan_.seed)

    # har act ki chaudai — act ke hisaab se
    widths = []
    for b in plan_.beats:
        if b.act == "ki":
            w = 14                       # safe, chaudi
        elif b.act == "ketsu":
            w = 18
        else:
            w = 12
        widths.append(w)
    total = sum(widths) + 2              # 2 extra — start aur end

    # grid banao — khaali
    grid = [[EMPTY] * total for _ in range(ROWS)]

    col = 0
    acts = []
    pickups = enemies = 0

    # ── start platform (safe) ───────────────────────────────────────
    for x in range(0, 2):
        for y in range(floor_row, ROWS):
            grid[y][x] = SOLID
    col = 2

    for bi, b in enumerate(plan_.beats):
        start_col = col
        w = widths[bi]

        # gap plan se pehle — difficulty se gap width
        if b.act != "ki":
            gap = max(1, min(5, round(1 + b.difficulty * 4)))
            gap = min(gap, max(1, w // 3))
            col += gap
            if col >= total - 2:
                break

        # is act ka platform
        act_w = min(w, total - col - 2)
        if act_w <= 0:
            break
        for x in range(col, col + act_w):
            for y in range(floor_row, ROWS):
                grid[y][x] = SOLID

        # pickups — act ke beech me, seed se thoda jitter
        # (warna alag seed par bhi bilkul same level banta tha)
        n_pick = 0 if b.act == "ketsu" else max(1, 3 - bi)
        jit = int(r() * 2)
        for k in range(n_pick):
            px = col + 2 + k * 3 + jit
            if px < col + act_w - 1 and px < total:
                grid[floor_row - 2][px] = PICKUP
                pickups += 1

        # enemies — act ke hazard count se, par ki me kabhi nahi.
        # PLAYTEST ne pakda: gap ke turant baad enemy rakhne se player
        # landing hi uske upar karta tha — bachna namumkin. Isliye gap
        # ke kinare se 2 tile door rakho.
        if b.act != "ki" and b.hazards > 0:
            n_en = min(b.hazards, max(1, act_w // 5))
            for k in range(n_en):
                ex = col + 4 + k * 4
                if ex >= col + act_w - 1 or ex >= total:
                    continue
                # gap ke kinare se door?
                if not _safe_enemy_spot(grid, ex, floor_row):
                    continue
                grid[floor_row - 1][ex] = ENEMY
                enemies += 1

        # TWIST act — ek oonchi platform (naya constraint)
        if b.act == "ten":
            tx = col + act_w // 2
            if tx < total:
                for y in range(floor_row - 4, floor_row):
                    grid[y][tx] = SOLID

        acts.append((b.act, start_col, min(col + act_w, total)))
        col += act_w

    # ── goal — sabse aakhir me ──────────────────────────────────────
    goal_x = min(col + 1, total - 1)
    for y in range(floor_row, ROWS):
        grid[y][goal_x] = SOLID
    grid[floor_row - 1][goal_x] = GOAL

    # ── player — shuruat me ─────────────────────────────────────────
    grid[floor_row - 1][1] = PLAYER

    return Level(grid=["".join(row) for row in grid],
                 acts=acts, pickups=pickups, enemies=enemies,
                 seed=plan_.seed)


def build_from_seed(seed: int = 1, intensity: float = 1.0) -> Level:
    """Seed se seedha level — hand-coded 4-act structure."""
    return build(make_plan(seed, intensity))


def build_wfc(seed: int = 1, width: int = 60, height: int = 12) -> Level:
    """
    WFC se level banao — example-driven, hand-coded nahi.

    Research: mxgmn/WaveFunctionCollapse (25,655★). Entropy-based
    observation + constraint propagation. Coherent levels banate hain
    kyunki adjacency rules se aate hain, hand-coded pattern se nahi.

    Act structure WFC constraints se aata hai (ki me enemy nahi).
    """
    from .wfc import generate as wfc_generate
    from .leveldesign import plan as make_plan

    p = make_plan(seed)
    # act boundaries — width ke hisaab se scale
    acts = []
    for name, a, b in _act_spans(p, width):
        acts.append((name, a, b))

    grid = wfc_generate(width, height, seed, acts=acts)
    # acts ko dobara compute karo actual width se
    spans = _act_spans(p, width)
    return Level(grid=grid, acts=spans,
                 pickups=sum(r.count(PICKUP) for r in grid),
                 enemies=sum(r.count(ENEMY) for r in grid),
                 seed=seed)


def _act_spans(plan_, width: int) -> list:
    """4 act ke column spans — width ke hisaab se."""
    fracs = [(0.0, 0.28), (0.28, 0.52), (0.52, 0.78), (0.78, 1.0)]
    names = ["ki", "sho", "ten", "ketsu"]
    out = []
    for n, (a, b) in zip(names, fracs):
        out.append((n, int(a * width), int(b * width)))
    return out


def check(level: Level) -> list:
    """Level khelne layak hai? Kamiyon ki list (khaali = theek)."""
    bad = []
    if not level.grid:
        return ["khaali level"]

    widths = {len(r) for r in level.grid}
    if len(widths) != 1:
        bad.append("rows ki chaudai alag: " + str(sorted(widths)))

    joined = "".join(level.grid)
    if PLAYER not in joined:
        bad.append("player nahi")
    if GOAL not in joined:
        bad.append("goal nahi")

    # 4 act hone chahiye aur kram me
    names = [a[0] for a in level.acts]
    if names != ["ki", "sho", "ten", "ketsu"]:
        bad.append("act kram galat: " + ",".join(names))

    # ki me enemy nahi hona chahiye
    for name, a, b in level.acts:
        if name == "ki":
            seg = "".join(row[a:b] for row in level.grid)
            if ENEMY in seg:
                bad.append("ki act me enemy hai — introduce safe hona chahiye")

    # player se goal tak raasta ho (floor continuous ya gap <= 4)
    if PLAYER in joined and GOAL in joined:
        # floor row dhundo — sabse neeche wali row jisme SOLID ho
        # (pehle hardcoded 9 tha, WFC levels ka floor 10 par hota hai)
        floor = level.grid[-1]
        for row in reversed(level.grid):
            if SOLID in row:
                floor = row
                break
        gaps = 0
        max_gap = 0
        for ch in floor:
            if ch != SOLID:
                gaps += 1
                max_gap = max(max_gap, gaps)
            else:
                gaps = 0
        if max_gap > 5:
            bad.append("gap bahut chaudi: " + str(max_gap) + " tile (max 5)")

    return bad


def to_gdscript_data(level: Level) -> str:
    """Level ko GDScript array me badlo — generated game me daalne ke liye."""
    rows = ",\n    ".join('"' + r + '"' for r in level.grid)
    return "const LEVEL := [\n    " + rows + "\n]"


def describe(level: Level) -> dict:
    """Report ke liye — JSON-safe."""
    return {
        "width": level.width,
        "height": level.height,
        "pickups": level.pickups,
        "enemies": level.enemies,
        "seed": level.seed,
        "acts": [{"act": n, "from": a, "to": b} for n, a, b in level.acts],
        "problems": check(level),
    }


def ascii(level: Level) -> str:
    """Level ko text me dikhao."""
    return "\n".join("  " + r for r in level.grid)
