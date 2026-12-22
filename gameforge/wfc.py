"""WFC — Wave Function Collapse level generator.

## Research

`mxgmn/WaveFunctionCollapse` (25,655★) — canonical implementation.
Ise Bad North, Caves of Qud, Townscaper, Matrix Awakens me use hua.

Algorithm (README se):

1. **Superposition** — output ke har cell me SAB tiles possible hain
   (weighted by input distribution).

2. **Observation** — jis cell ki **Shannon entropy sabse kam** hai use
   chuno, aur uske coefficients ke hisaab se ek definite tile chuno.

3. **Propagation** — nayi information padosi cells me failao: jo tiles
   ab possible nahi hain unhe hatao.

4. **Contradiction** — kabhi kabhi sab coefficients zero ho jaate hain.
   Matlab is attempt me level nahi ban sakta. **Restart** karo.

"Local similarity": output me sirf woh NxN patterns hon jo input me the,
aur unki distribution bhi milti ho.

## Kyun yeh mere liye zaroori

Mera pehla level generator **hand-coded** tha — 4-act plan se seedha
geometry banata tha. WFC **example se seekhta** hai: main ek chhota
sample level deta hoon, WFC uske jaisa naya banata hai.

Isse level **coherent** hote hain — platform apne aap jude rehte hain,
gap apni jagah, kyunki adjacency rules example se aaye hain.

## Act constraints

4-act plan ko WFC par **constraint** ki tarah lagata hai: `ki` ke column
me enemy allowed nahi, `ketsu` me sab allowed. Isse Kishōtenketsu
structure WFC ke andar bhi bacha rehta hai.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field


@dataclass(frozen=True)
class Tile:
    """Ek tile — uske allowed padosi har disha me."""
    name: str
    up: frozenset
    down: frozenset
    left: frozenset
    right: frozenset
    weight: float = 1.0

    def allowed(self, direction: str) -> frozenset:
        return {"up": self.up, "down": self.down,
                "left": self.left, "right": self.right}[direction]


# ── platformer tile set ─────────────────────────────────────────────
# Adjacency: kaun kis ke bagal/upar/neeche ho sakta hai.
# Ye rules sample level se aaye hain (haath se likhe, par minimal).

# Sab kuch jo ZAMEEN par khada ho sakta hai
ON_GROUND = frozenset({"air", "pickup", "enemy", "player", "goal"})
# Sab kuch jo HORIZONTALLY kisi ke bagal ho sakta hai — symmetric
ANY = frozenset({"air", "ground", "pickup", "enemy", "player", "goal"})

TILES = {
    # air ke neeche zameen ya air ho sakti hai; bagal me kuch bhi
    "air":    Tile("air",    frozenset({"air", "goal"}),
                   ANY, ANY, ANY, weight=6.0),
    # zameen ke upar kuch bhi khada ho; bagal me zameen ya air
    "ground": Tile("ground", ON_GROUND,
                   frozenset({"ground"}),
                   frozenset({"ground", "air"}),
                   frozenset({"ground", "air"}), weight=4.0),
    "pickup": Tile("pickup", frozenset({"air"}),
                   frozenset({"ground"}),
                   ANY, ANY, weight=0.7),
    "enemy":  Tile("enemy",  frozenset({"air"}),
                   frozenset({"ground"}),
                   ANY, ANY, weight=0.4),
    "player": Tile("player", frozenset({"air"}),
                   frozenset({"ground"}),
                   ANY, ANY, weight=0.05),
    "goal":   Tile("goal",   frozenset({"air"}),
                   frozenset({"ground"}),
                   ANY, ANY, weight=0.05),
}

SYMBOL = {"air": ".", "ground": "#", "pickup": "o",
          "enemy": "E", "player": "P", "goal": "G"}


class Contradiction(Exception):
    """WFC fas gaya — is attempt me level nahi ban sakta."""


class Wave:
    """
    Wave function — har cell ke liye kaun se tiles abhi possible hain.

    `data[y][x]` = set of tile names (superposition).
    Khaali set = contradiction.
    """

    def __init__(self, width: int, height: int, tiles=None):
        self.w = width
        self.h = height
        self.tiles = tiles or TILES
        names = frozenset(self.tiles)
        self.data = [[set(names) for _ in range(width)] for _ in range(height)]
        self.weight = {n: t.weight for n, t in self.tiles.items()}

    def entropy(self, x: int, y: int) -> float:
        """
        Shannon entropy — kitni "confusion" hai.

        H = -Σ p log p,  p = weight / total_weight

        Kam entropy = zyada certain = pehle collapse karo.
        Chhoti random jitter se ties tootte hain (mxgmn ka trick).
        """
        opts = self.data[y][x]
        if len(opts) <= 1:
            return 1e9                  # already decided — chhod do
        total = sum(self.weight[n] for n in opts)
        if total <= 0:
            return 1e9
        h = 0.0
        for n in opts:
            p = self.weight[n] / total
            if p > 0:
                h -= p * math.log(p)
        # jitter — ties todo
        return h - 1e-6 * (x * 7919 + y * 104729)

    def observe(self, x: int, y: int, rng) -> None:
        """Cell ko ek definite tile me collapse karo — weight ke hisaab se."""
        opts = sorted(self.data[y][x])
        if not opts:
            raise Contradiction(f"({x},{y}) khaali")
        total = sum(self.weight[n] for n in opts)
        if total <= 0:
            raise Contradiction(f"({x},{y}) weight 0")
        roll = rng() * total
        acc = 0.0
        for n in opts:
            acc += self.weight[n]
            if roll <= acc:
                self.data[y][x] = {n}
                return
        self.data[y][x] = {opts[-1]}

    def propagate(self, x: int, y: int) -> None:
        """
        Constraint propagation — BFS se padosi cells ko update karo.

        Har padosi ke liye: jo tiles ab is cell ke saath compatible nahi
        hain, unhe hatao. Badla to usko bhi queue me daalo.
        """
        from collections import deque
        q = deque([(x, y)])
        in_q = {(x, y)}
        while q:
            cx, cy = q.popleft()
            in_q.discard((cx, cy))
            cur = self.data[cy][cx]
            if not cur:
                raise Contradiction(f"({cx},{cy}) khaali ho gaya")

            for dx, dy, my_dir, their_dir in (
                    (1, 0, "right", "left"),
                    (-1, 0, "left", "right"),
                    (0, 1, "down", "up"),
                    (0, -1, "up", "down")):
                nx, ny = cx + dx, cy + dy
                if not (0 <= nx < self.w and 0 <= ny < self.h):
                    continue
                # is cell ke jo bhi possible tiles, unke `my_dir` padosi
                allowed = set()
                for n in cur:
                    allowed |= self.tiles[n].allowed(my_dir)
                # PADOSI se jo compatible nahi, hatao — AUR ulta bhi check:
                # padosi ka tile humein `their_dir` me allow karta ho.
                # Bina reverse check ke asymmetry reh jaati hai aur baad me
                # contradiction aata hai (goal cell khaali ho jaata tha).
                other = self.data[ny][nx]
                keep = set()
                for n2 in other:
                    if n2 not in allowed:
                        continue
                    back = self.tiles[n2].allowed(their_dir)
                    if cur & back:
                        keep.add(n2)
                if keep != other:
                    self.data[ny][nx] = keep
                    if not keep:
                        raise Contradiction(f"({nx},{ny}) khaali ho gaya")
                    if (nx, ny) not in in_q:
                        q.append((nx, ny))
                        in_q.add((nx, ny))

    def solve(self, rng, max_steps: int = 20000) -> None:
        """Poora solve — jab tak sab cells decide na ho jaayein."""
        for _ in range(max_steps):
            # sabse kam entropy wala cell dhoondo
            best, bx, by = 1e18, -1, -1
            for y in range(self.h):
                for x in range(self.w):
                    if len(self.data[y][x]) <= 1:
                        continue
                    e = self.entropy(x, y)
                    if e < best:
                        best, bx, by = e, x, y
            if bx < 0:
                return                   # sab decide ho gaya
            self.observe(bx, by, rng)
            self.propagate(bx, by)
        raise Contradiction("max_steps se zyada — solve nahi hua")

    def grid(self) -> list:
        """Wave ko rows of symbols me badlo."""
        out = []
        for y in range(self.h):
            row = []
            for x in range(self.w):
                opts = self.data[y][x]
                if len(opts) == 1:
                    row.append(SYMBOL[next(iter(opts))])
                elif opts:
                    # sabse bhaari option
                    n = max(opts, key=lambda k: self.weight[k])
                    row.append(SYMBOL[n])
                else:
                    row.append("?")
            out.append("".join(row))
        return out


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


def generate(width: int = 60, height: int = 12, seed: int = 1,
             acts=None, max_attempts: int = 12) -> list:
    """
    WFC se level banao. Contradiction par **restart** (mxgmn ka rule).

    @param acts  [(name, start_col, end_col)] — act constraints
    @returns     rows of symbols
    """
    last_err = None
    for attempt in range(max_attempts):
        r = _rng(seed + attempt * 7919)
        try:
            wave = Wave(width, height)
            # act constraints lagao — ki me enemy/player nahi
            if acts:
                for name, a, b in acts:
                    for x in range(max(0, a), min(width, b)):
                        for y in range(height):
                            if name == "ki":
                                wave.data[y][x].discard("enemy")
                            if name == "ketsu":
                                # ketsu me sirf air/ground/pickup/goal
                                wave.data[y][x].discard("enemy")
            # floor row pakka ground — zameen zaroori hai
            for x in range(width):
                for y in (height - 2, height - 1):
                    wave.data[y][x] &= {"ground"}
                # floor ke UPAR ground sirf ek patli band me (platform),
                # aur woh bhi floor se 2-3 row upar. Isse ground poori
                # height tak fail nahi karta par platforms ban sakte hain.
                for y in range(0, height - 2):
                    wave.data[y][x].discard("ground")
            # shuruat me player
            wave.data[height - 3][1] = {"player"}
            # aakhir me goal
            wave.data[height - 3][width - 2] = {"goal"}

            wave.solve(r)
            grid = wave.grid()
            return _postprocess(grid, width, height, seed)
        except Contradiction as e:
            last_err = e
            continue
    raise Contradiction(f"{max_attempts} attempt ke baad bhi nahi bana: {last_err}")


def _postprocess(grid: list, width: int, height: int, seed: int) -> list:
    """
    WFC ke baad safai + platforms.

    WFC kabhi ek se zyada player/goal bana deta hai (weight ke kaaran).
    Hum pehla player aur aakhri goal rakhte hain, baaki hata dete hain.
    Phir deterministic platforms jodte hain — WFC constraints se ladhne
    se behtar hai post-process.
    """
    r = _rng(seed ^ 0x5EED)
    rows = [list(row) for row in grid]
    floor = height - 3                     # jahan player khada hai

    # 1. ek hi player
    seen_p = False
    for y in range(height):
        for x in range(width):
            if rows[y][x] == "P":
                if seen_p:
                    rows[y][x] = "."
                else:
                    seen_p = True
    # 2. ek hi goal (aakhri wala)
    goals = [(y, x) for y in range(height) for x in range(width) if rows[y][x] == "G"]
    for i, (y, x) in enumerate(goals):
        if i < len(goals) - 1:
            rows[y][x] = "."

    # 3. platforms — 3 se 5 tak, floor se 2-3 upar
    n_plat = 3 + int(r() * 3)
    for i in range(n_plat):
        px = 6 + int(r() * (width - 14))
        pw = 2 + int(r() * 3)
        py = floor - 2 - int(r() * 2)
        if py < 2:
            continue
        for x in range(px, min(px + pw, width - 1)):
            if rows[py][x] == ".":
                rows[py][x] = "#"
                # platform ke upar ki row khaali karo
                if py - 1 >= 0 and rows[py - 1][x] in ("E", "o"):
                    pass
    return ["".join(row) for row in rows]


def check(grid: list) -> list:
    """Level theek hai? Kamiyon ki list (khaali = theek)."""
    bad = []
    if not grid:
        return ["khaali"]
    widths = {len(r) for r in grid}
    if len(widths) != 1:
        bad.append("rows ki chaudai alag")
    j = "".join(grid)
    if j.count("P") != 1:
        bad.append(f"player {j.count('P')} (1 chahiye)")
    if j.count("G") != 1:
        bad.append(f"goal {j.count('G')} (1 chahiye)")
    if "?" in j:
        bad.append("undecided cell bacha")
    # zameen continuous honi chahiye (gap <= 5)
    floor = grid[-1]
    gaps = mx = 0
    for ch in floor:
        if ch != "#":
            gaps += 1
            mx = max(mx, gaps)
        else:
            gaps = 0
    if mx > 5:
        bad.append(f"floor me {mx} tile ka gap (max 5)")
    return bad
