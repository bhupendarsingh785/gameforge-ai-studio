"""Playtest bot — level ko ASLI khel kar jaancho (Valve method).

## Research

**Valve:** "Clarity cannot be deduced in your head — it is measured."
Player ko bina hint ke khelne do, video dekho, jahan atka wahan fix karo.

**Godotwright `godot_playtest`:** level headless khelta hai asli controls se,
batata hai: completable, frames, unreachable goal, soft lock, stuck spot,
deaths.

**PlayGoblin:** "Coverage-driven walking — heads for the nearest unvisited
ground. Coverage went from 34% to 73%." Aur: "a stuck spot only counts as
confirmed once it repeats, so one unlucky run does not file a fake bug."

## Yeh bot

Level grid leta hai, ek simple platformer physics se khud khelta hai —
teleport nahi, **asli jump/run**. Phir batata hai:

  - level poora hua? kitne frame me?
  - coverage: kitne % tile chhue
  - stuck spots: kahan 30+ frame ek jagah raha
  - deaths: kitni baar gira

Stuck spot tabhi **confirmed** jab do run me repeat ho — PlayGoblin ka rule.
"""
from __future__ import annotations

from dataclasses import dataclass, field

from .levelgen import Level, SOLID, PICKUP, ENEMY, GOAL, PLAYER, EMPTY


@dataclass
class RunResult:
    """Ek playtest run ka nateeja."""
    completed: bool
    frames: int
    coverage: float          # 0-1
    deaths: int
    stuck_spots: list        # [(x, y, frames)]
    pickups_taken: int
    path_len: int
    seed: int


@dataclass
class Report:
    """Poora playtest report.

    DO alag nateeje — dono zaroori:

    `bfs_reachable`  — kya level **theoretically** poora ho sakta hai?
                       (grid par BFS, physics se bandha hua)
                       Yeh AUTHORITATIVE hai — Godotwright bhi yahi karta hai:
                       "finds a path on the grid and drives the actor along it".

    `bot_completed`  — kya ek **simple bot** asli controls se khel kar
                       poora kar paya? Yeh control-feel ka test hai, level
                       ki completability ka nahi. Bot kamzor ho sakta hai.

    Dono ko alag rakhna zaroori hai — warna bot ki kamzori ko level ka
    dosh samajh liya jaata.
    """
    runs: list
    bfs_reachable: bool          # AUTHORITATIVE
    route_len: int
    bot_completed: bool          # secondary — control test
    confirmed_stuck: list
    avg_coverage: float
    avg_frames: int
    problems: list


# ── physics (level tiles me, 1 tile = 1 unit) ───────────────────────

GRAVITY = 60.0          # tile/s^2
JUMP_V = 22.0           # tile/s
RUN_V = 9.0             # tile/s
DT = 1.0 / 60.0
PLAYER_H = 2.0          # 2 tile ooncha (player + head)


def _solid(level: Level, x: int, y: int) -> bool:
    if y < 0 or y >= level.height:
        return True                    # duniya ke bahar = deewar
    if x < 0 or x >= level.width:
        return True
    return level.grid[y][x] == SOLID


def _blocked(level: Level, x: float, y: float) -> bool:
    """Player ka box (1 wide, PLAYER_H tall) yahan fit hota hai?"""
    xi, yi = int(x), int(y)
    for dy in range(int(PLAYER_H)):
        if _solid(level, xi, yi - dy):
            return True
    return False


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


def _find(level: Level, ch: str):
    for y, row in enumerate(level.grid):
        x = row.find(ch)
        if x >= 0:
            return x, y
    return None


def _jump_reach(jump_tiles: int) -> int:
    """
    Ek jump me kitne tile aage ja sakte hain, agar `jump_tiles` upar jaana ho?

    Physics se: JUMP_V=22, GRAVITY=60, RUN_V=9
      peak height = v^2/2g = 4.03 tile
      total air (same height) = 2v/g = 0.733 s -> 6.6 tile
    Upar jaane par kam waqt milta hai, isliye reach kam.
    """
    if jump_tiles <= 0:
        # same height par land karna — poora air time 2v/g
        return int(RUN_V * (2 * JUMP_V / GRAVITY))
    # BUG tha: sirf UPAR jaane ka time leta tha, wapas girne ka nahi.
    # Isliye 2-tile jump ki reach 0 aati thi aur BFS deewar ke paar
    # nahi ja paata tha. Ab poora chadh-utar ka time.
    import math
    disc = JUMP_V * JUMP_V - 2 * GRAVITY * jump_tiles
    if disc <= 0:
        return 0                     # itni oonchi jump namumkin
    # Platform `jump_tiles` ooncha hai. Player wahan GIRTE waqt utarta hai
    # (apex usse upar hai), isliye poora time chahiye — chadhte waqt ka nahi.
    #   t = (v + sqrt(v^2 - 2*g*h)) / g
    t = (JUMP_V + math.sqrt(disc)) / GRAVITY
    return max(0, int(RUN_V * t))


def _grounded(level: Level, x: int, y: int) -> bool:
    """Yahan khada ho sakte hain? (neeche solid, khud khaali)"""
    return (_solid(level, x, y + 1)
            and not _blocked(level, x, y)
            and not _blocked(level, x, y - 1))


def reachable(level: Level, start, max_jump: int = 4, max_fall: int = 12) -> dict:
    """
    BFS — sirf ZAMEEN par khade hokar chalna/koodna.

    Bug tha: pehle BFS hawa me bhi edges bana raha tha, isliye route
    (1,8) -> (5,7) -> (9,6) jaisa aata tha jo physically namumkin hai.
    Ab har edge ground-to-ground hai aur jump ki reach physics se aati hai.
    """
    from collections import deque
    seen = {start: None}
    q = deque([start])
    while q:
        cx, cy = q.popleft()

        # chal kar — bagal me
        for dx in (-1, 1):
            nx = cx + dx
            if _grounded(level, nx, cy) and (nx, cy) not in seen:
                seen[(nx, cy)] = (cx, cy)
                q.append((nx, cy))

        # gir kar — neeche
        ny = cy
        while ny < level.height - 1 and not _solid(level, cx, ny + 1):
            ny += 1
        if ny > cy and ny - cy <= max_fall and (cx, ny) not in seen:
            if _grounded(level, cx, ny):
                seen[(cx, ny)] = (cx, cy)
                q.append((cx, ny))

        # kood kar — sirf zameen par utarna
        # jump=0 bhi chahiye: seedha aage koodna (gap paar karna)
        for jump in range(0, max_jump + 1):
            reach = _jump_reach(jump)
            if reach == 0:
                break
            ny = cy - jump
            if ny < 1:
                break
            for dx in range(-reach, reach + 1):
                if dx == 0:
                    continue
                nx = cx + dx
                if not (0 <= nx < level.width):
                    continue
                # BUG tha: sirf destination check hota tha, PATH nahi —
                # isliye BFS deewar ke AAR-PAAR ja raha tha aur jhootha
                # "completable" deta tha. Beech ke har column check karo.
                blocked_path = False
                step = 1 if dx > 0 else -1
                # ek step aage se — warna deewar par khade hokar apna hi
                # cell "blocked" dikhta hai aur koi jump nahi hota
                for ix in range(cx + step, cx + dx + step, step):
                    if _blocked(level, ix, ny) or _blocked(level, ix, ny - 1):
                        blocked_path = True
                        break
                if blocked_path:
                    continue
                if _grounded(level, nx, ny) and (nx, ny) not in seen:
                    seen[(nx, ny)] = (cx, cy)
                    q.append((nx, ny))
                    continue
                # jump ke baad GIR kar utarna — deewar ke paar jaane ka
                # asli tareeka. Path check pehle se hota hai (upar).
                fy = ny
                while fy < level.height - 1 and not _solid(level, nx, fy + 1):
                    fy += 1
                if fy - ny > max_fall:
                    continue
                if _grounded(level, nx, fy) and (nx, fy) not in seen:
                    seen[(nx, fy)] = (cx, cy)
                    q.append((nx, fy))

    return seen


def find_route(level: Level, start, goal) -> list:
    """start se goal tak BFS raasta. Khaali list = pahunch nahi sakte."""
    if goal is None:
        return []
    seen = reachable(level, start)
    if goal not in seen:
        return []
    path = []
    cur = goal
    while cur is not None:
        path.append(cur)
        cur = seen[cur]
    path.reverse()
    return path


def play(level: Level, *, seed: int = 1, max_frames: int = 3600,
         persona: str = "explore") -> RunResult:
    """
    Level ko khelo — asli physics se, teleport nahi.

    @param persona  'explore' (aage badho) | 'chaos' (random) | 'probe'
    """
    r = _rng(seed)
    start = _find(level, PLAYER)
    if start is None:
        return RunResult(False, 0, 0.0, 0, [], 0, 0, seed)
    goal = _find(level, GOAL)

    # BFS route — pukka raasta. Heuristic se nahi.
    route = find_route(level, start, goal)
    if not route:
        return RunResult(False, 0, 0.0, 0, [], 0, 0, seed)

    px, py = float(start[0]), float(start[1])
    vy = 0.0
    on_ground = False

    visited = set()
    stuck_counter = {}
    stuck_spots = []
    deaths = 0
    pickups = 0
    frames = 0
    completed = False
    path_len = 0
    route_i = 0

    pick_cells = {(x, y) for y, row in enumerate(level.grid)
                  for x, ch in enumerate(row) if ch == PICKUP}
    enemy_cells = {(x, y) for y, row in enumerate(level.grid)
                   for x, ch in enumerate(row) if ch == ENEMY}

    while frames < max_frames:
        frames += 1
        visited.add((int(px), int(py)))

        # ── agla waypoint dhoondo ───────────────────────────────────
        while route_i < len(route) - 1:
            wx, wy = route[route_i]
            if abs(px - wx) < 0.9 and abs(py - wy) < 1.2:
                route_i += 1
            else:
                break
        tx, ty = route[route_i] if route_i < len(route) else (goal[0], goal[1])

        # ── input: waypoint ki taraf ────────────────────────────────
        want_right = tx > px + 0.15
        want_left = tx < px - 0.15
        want_jump = False

        if ty < py - 0.5:
            want_jump = True                    # upar jaana hai
        # aage deewar ya gap -> jump
        step = 1 if tx > px else -1
        ahead = int(px) + step
        if _blocked(level, ahead, py):
            want_jump = True
        if not _solid(level, ahead, int(py) + 1):
            want_jump = True
        # aage dushman -> uske upar se
        for d in range(1, 7):
            if (int(px) + step * d, int(py)) in enemy_cells:
                want_jump = True
                break

        if persona == "chaos":
            want_right = r() < 0.6
            want_left = False
            want_jump = r() < 0.25

        # ── physics ─────────────────────────────────────────────────
        vy += GRAVITY * DT
        if vy > 30:
            vy = 30

        dirx = (1 if want_right else (-1 if want_left else 0))
        nx = px + dirx * RUN_V * DT
        if not _blocked(level, nx, py):
            px = nx
            if dirx:
                path_len += 1

        if want_jump and on_ground:
            vy = -JUMP_V
            on_ground = False

        ny = py + vy * DT
        if _blocked(level, px, ny):
            if vy > 0:
                on_ground = True
                py = float(int(ny))
                if _blocked(level, px, py):
                    py = float(int(ny) - 1)
            elif vy < 0:
                py = float(int(ny) + 1)
            vy = 0
        else:
            py = ny
            on_ground = False

        # ── pickup / enemy / goal ───────────────────────────────────
        cell = (int(px), int(py))
        if cell in pick_cells:
            pick_cells.discard(cell)
            pickups += 1
        if cell in enemy_cells:
            deaths += 1
            px, py = float(start[0]), float(start[1])
            vy = 0.0
            route_i = 0
        if goal and abs(px - goal[0]) < 1.2 and abs(py - goal[1]) < 1.5:
            completed = True
            break
        if py > level.height + 2:
            deaths += 1
            px, py = float(start[0]), float(start[1])
            vy = 0.0
            route_i = 0

        key = (int(px), int(py))
        stuck_counter[key] = stuck_counter.get(key, 0) + 1
        if stuck_counter[key] == 40:
            stuck_spots.append((key[0], key[1], 40))

    total_cells = level.width * level.height
    coverage = len(visited) / total_cells if total_cells else 0.0

    return RunResult(completed=completed, frames=frames,
                     coverage=round(coverage, 4), deaths=deaths,
                     stuck_spots=stuck_spots, pickups_taken=pickups,
                     path_len=path_len, seed=seed)


def run(level: Level, *, seeds=(1, 2, 3), persona: str = "explore",
        max_frames: int = 3600) -> Report:
    """
    Kai seed par khelo. Stuck spot tabhi CONFIRM jab 2+ run me dikhe
    (PlayGoblin ka rule — ek unlucky run se jhootha bug na aaye).
    """
    # 1. BFS — authoritative completability
    start = _find(level, PLAYER)
    goal = _find(level, GOAL)
    route = find_route(level, start, goal) if start else []
    bfs_ok = bool(route)

    # 2. physics bot — secondary control test
    results = [play(level, seed=s, persona=persona, max_frames=max_frames)
               for s in seeds]

    # stuck spots — kitne run me dikhe
    counts = {}
    for res in results:
        for (x, y, _) in res.stuck_spots:
            counts[(x, y)] = counts.get((x, y), 0) + 1
    confirmed = [(x, y, c) for (x, y), c in counts.items() if c >= 2]

    problems = []
    if not bfs_ok:
        problems.append("BFS: goal tak raasta nahi — level ADHURA hai")
    bot_done = sum(1 for r in results if r.completed)
    if bfs_ok and bot_done < len(results):
        # BFS kehta hai pahunch sakte hain par bot nahi pahuncha —
        # yeh level ka dosh nahi, bot ki kamzori hai
        problems.append(f"bot {bot_done}/{len(results)} run me pahuncha "
                        f"(BFS kehta hai pahunch sakte hain — bot kamzor)")
    if confirmed and bfs_ok:
        problems.append(f"{len(confirmed)} confirmed stuck spot (bot)")
    if results and max(r.deaths for r in results) > 10:
        problems.append(f"bahut maut: {max(r.deaths for r in results)}")

    return Report(
        runs=results,
        bfs_reachable=bfs_ok,
        route_len=len(route),
        bot_completed=all(r.completed for r in results),
        confirmed_stuck=confirmed,
        avg_coverage=round(sum(r.coverage for r in results) / len(results), 4),
        avg_frames=round(sum(r.frames for r in results) / len(results)),
        problems=problems,
    )


def describe(report: Report) -> dict:
    """JSON-safe report."""
    return {
        "bfs_reachable": report.bfs_reachable,
        "route_len": report.route_len,
        "bot_completed": report.bot_completed,
        "avg_coverage": report.avg_coverage,
        "avg_frames": report.avg_frames,
        "confirmed_stuck": [{"x": x, "y": y, "runs": c}
                            for x, y, c in report.confirmed_stuck],
        "problems": report.problems,
        "runs": [{"seed": r.seed, "completed": r.completed,
                  "frames": r.frames, "coverage": r.coverage,
                  "deaths": r.deaths, "pickups": r.pickups_taken}
                 for r in report.runs],
    }
