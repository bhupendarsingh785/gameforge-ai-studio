"""Genre registry — har genre ke apne mechanics.

Problem jo solve hota hai: spec me 6 genre the, par generator **hamesha
platformer** banata tha. Genre validate hota tha aur phir ignore.

Har genre ka apna:
  - movement    (gravity hai ya nahi, kaun se axis)
  - goal        (kya jeetna hai)
  - hazard      (kya maarta hai)
  - camera      (follow / fixed / scroll)
  - feel        (game feel lagu hai ya nahi)
"""
from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class Genre:
    id: str
    label: str
    gravity: bool            # neeche girta hai?
    auto_run: bool           # khud chalta hai?
    axes: tuple[str, ...]    # ('x',) ya ('x','y')
    goal: str                # 'collect_all' | 'reach_exit' | 'survive' | 'score' | 'none'
    hazard: str              # 'enemy' | 'pit' | 'timer' | 'none'
    camera: str              # 'follow' | 'scroll' | 'fixed'
    feel: bool               # coyote/buffer/apex hang lagega?
    notes: str = ""


GENRES: dict[str, Genre] = {
    "platformer": Genre(
        "platformer", "2D Platformer", gravity=True, auto_run=False,
        axes=("x",), goal="collect_all", hazard="enemy",
        camera="follow", feel=True,
        notes="Jump-based. Khaai, platform, dushman."),
    "top_down": Genre(
        "top_down", "Top-down Adventure", gravity=False, auto_run=False,
        axes=("x", "y"), goal="reach_exit", hazard="enemy",
        camera="follow", feel=False,
        notes="8-direction walk. Gravity nahi. Chabi/darwaza."),
    "runner": Genre(
        "runner", "Endless Runner", gravity=True, auto_run=True,
        axes=("x",), goal="survive", hazard="pit",
        camera="scroll", feel=True,
        notes="Khud chalta hai. Sirf jump. Raftaar badhti hai."),
    "sandbox": Genre(
        "sandbox", "Sandbox", gravity=False, auto_run=False,
        axes=("x", "y"), goal="none", hazard="none",
        camera="fixed", feel=False,
        notes="Koi jeet nahi. Free placement."),
    "adventure": Genre(
        "adventure", "Adventure", gravity=True, auto_run=False,
        axes=("x",), goal="reach_exit", hazard="enemy",
        camera="follow", feel=True,
        notes="Explore. Chabi lo, darwaza kholo."),
    "prototype": Genre(
        "prototype", "Prototype", gravity=True, auto_run=False,
        axes=("x",), goal="score", hazard="none",
        camera="follow", feel=False,
        notes="Minimal — mechanics test karne ke liye."),
}


def get(genre_id: str) -> Genre:
    """Genre do — anjaan id par prototype."""
    return GENRES.get(genre_id, GENRES["prototype"])


def all_ids() -> list[str]:
    return sorted(GENRES)


def describe(genre_id: str) -> dict:
    """Genre ka poora vivran — report ke liye."""
    g = get(genre_id)
    return {
        "id": g.id, "label": g.label,
        "gravity": g.gravity, "auto_run": g.auto_run,
        "axes": list(g.axes), "goal": g.goal,
        "hazard": g.hazard, "camera": g.camera,
        "feel": g.feel, "notes": g.notes,
    }
