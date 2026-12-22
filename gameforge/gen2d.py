"""Generic 2D generator — genre config se GDScript banata hai.

## Kyun generic

Pehle har genre ke liye alag `_main_*` function likhna padta. 12 genre ke
liye 12 copy — har copy me apna bug, apna maintenance.

Ab **ek** generator hai jo `Genre` ke field padhta hai:
  gravity, axes, goal, hazard, camera, feel

Isse 12 genre ka code **data se** banta hai, haath se nahi. Naya genre
jodna = registry me ek entry, generator chhuna nahi.

Yeh wahi "data-driven" approach hai jo game engines me standard hai —
Unity ka ScriptableObject, Godot ka Resource.
"""
from __future__ import annotations

from .genres import Genre
from .levelgen import build_from_seed


def _gd(b) -> str:
    """Python bool -> GDScript bool. (Bug tha: `False` GDScript me nahi hota.)"""
    return "true" if b else "false"


def _goal_block(g: Genre) -> str:
    """Goal ke hisaab se jeet/score ka code."""
    if g.goal == "collect_all":
        return '''
var collected := 0
var total_pickups := 3
var won := false

func _ready_goal() -> void:
    pickups = [Vector2(360, 520), Vector2(620, 520), Vector2(880, 520)]

func _check_goal() -> void:
    for i in range(pickups.size() - 1, -1, -1):
        if player_pos.distance_to(pickups[i]) < 34.0:
            pickups.remove_at(i)
            collected += 1
    if collected >= total_pickups:
        won = true
'''
    if g.goal == "reach_exit":
        return '''
var keys := 0
var keys_needed := 2
var key_list := [Vector2(320, 400), Vector2(760, 300)]
var won := false

func _ready_goal() -> void:
    exit_pos = Vector2(1120, 400)

func _check_goal() -> void:
    for i in range(key_list.size() - 1, -1, -1):
        if player_pos.distance_to(key_list[i]) < 30.0:
            key_list.remove_at(i)
            keys += 1
    if keys >= keys_needed and player_pos.distance_to(exit_pos) < 40.0:
        won = true
'''
    if g.goal == "survive":
        return '''
var time_alive := 0.0
var score := 0
var won := false

func _check_goal() -> void:
    time_alive += get_physics_process_delta_time()
    score = int(time_alive * 10.0)
    if time_alive >= 30.0:
        won = true
'''
    if g.goal == "score":
        return '''
var score := 0
var won := false
var target_score := 100

func _check_goal() -> void:
    if score >= target_score:
        won = true
'''
    return '''
var won := false

func _check_goal() -> void:
    pass
'''


def _hazard_block(g: Genre) -> str:
    """Hazard ke hisaab se khatra."""
    if g.hazard == "enemy":
        return '''
var game_over := false

func _ready_hazards() -> void:
    enemies = [Vector2(500, 520), Vector2(800, 300), Vector2(1000, 520)]

func _check_hazard(delta: float) -> void:
    for e in enemies:
        if player_pos.distance_to(e) < 30.0:
            game_over = true
'''
    if g.hazard == "pit":
        return '''
var game_over := false

func _check_hazard(delta: float) -> void:
    if player_pos.y > 900.0:
        game_over = true
'''
    if g.hazard == "timer":
        return '''
var game_over := false
var time_left := 60.0

func _check_hazard(delta: float) -> void:
    time_left -= delta
    if time_left <= 0.0:
        game_over = true
'''
    return '''
var game_over := false

func _check_hazard(delta: float) -> void:
    pass
'''


def _movement_block(g: Genre, speed: float, jump: float) -> str:
    """Movement — gravity hai ya nahi, kaun se axis."""
    if g.gravity:
        return f'''
const PLAYER_SPEED := {speed}
const JUMP_VELOCITY := {jump}
const GRAVITY := 1400.0

# GAME FEEL — Celeste se (JumpGraceTime 0.1, VarJumpTime 0.2)
const COYOTE_TIME := 0.10
const JUMP_BUFFER := 0.12
const JUMP_CUT := 0.45
const APEX_HANG := 0.5
const APEX_THRESHOLD := 0.40

var coyote_timer := 0.0
var buffer_timer := 0.0
var jump_held := false
var vy := 0.0
var touch_jump := false

func _is_grounded() -> bool:
    return player_pos.y >= 520.0 - 0.01

func _move(delta: float) -> void:
    var dir := Input.get_axis("ui_left", "ui_right")
    {"dir = -1.0 if touch_x < 0.0 else (1.0 if touch_x > 0.0 else 0.0)" if g.auto_run else ""}
    player_pos.x += dir * PLAYER_SPEED * delta
    {"player_pos.x += PLAYER_SPEED * delta  # auto-run" if g.auto_run else ""}
    player_pos.x = clampf(player_pos.x, 24.0, 1256.0)

    var grounded := _is_grounded()
    if grounded:
        coyote_timer = COYOTE_TIME
    else:
        coyote_timer = maxf(0.0, coyote_timer - delta)

    var want := Input.is_action_just_pressed("ui_accept") or Input.is_action_just_pressed("ui_up") or touch_jump
    touch_jump = false
    jump_held = Input.is_action_pressed("ui_accept") or Input.is_action_pressed("ui_up")
    if want:
        buffer_timer = JUMP_BUFFER
    else:
        buffer_timer = maxf(0.0, buffer_timer - delta)

    if buffer_timer > 0.0 and coyote_timer > 0.0:
        vy = -JUMP_VELOCITY
        buffer_timer = 0.0
        coyote_timer = 0.0

    var g_acc := GRAVITY * (1.7 if vy > 0.0 else 1.0)
    if absf(vy) < JUMP_VELOCITY * APEX_THRESHOLD:
        g_acc *= APEX_HANG
    if not grounded:
        vy += g_acc * delta
    if not jump_held and vy < 0.0:
        vy *= JUMP_CUT

    player_pos.y += vy * delta
    if player_pos.y >= 520.0:
        player_pos.y = 520.0
        vy = 0.0
'''
    # gravity-free — 8 direction (ya 4, axes ke hisaab se)
    if "y" in g.axes:
        move_expr = "var dir := Input.get_vector(\"ui_left\", \"ui_right\", \"ui_up\", \"ui_down\")"
    else:
        move_expr = "var dir := Vector2(Input.get_axis(\"ui_left\", \"ui_right\"), 0.0)"
    return f'''
const PLAYER_SPEED := {speed}
var touch_dir := Vector2.ZERO
var touch_jump := false

func _move(delta: float) -> void:
    {move_expr}
    if dir.length() > 1.0:
        dir = dir.normalized()
    position += dir * PLAYER_SPEED * delta
    player_pos.x = clampf(player_pos.x, 24.0, 1256.0)
    player_pos.y = clampf(player_pos.y, 24.0, 696.0)
'''


def _draw_block(g: Genre, title: str) -> str:
    """Drawing — genre ke hisaab se rang aur HUD."""
    bg = {"puzzle": "#1a1428", "shooter": "#160f14", "racing": "#101c14",
          "strategy": "#141a24", "tower_defense": "#1a1a14",
          "card": "#181420", "top_down": "#1c2430",
          "sandbox": "#141c1c", "prototype": "#17243a"}.get(g.id, "#17243a")
    return f'''
func _draw() -> void:
    draw_rect(Rect2(Vector2.ZERO, Vector2(1280, 720)), Color("{bg}"))
    {"draw_rect(Rect2(0, 520.0, 1280, 200), Color(\"#426b4f\"))" if g.gravity else ""}
    {"draw_rect(Rect2(0, 516.0, 1280, 8), Color(\"#83bd70\"))" if g.gravity else ""}
    for p in pickups:
        draw_circle(p, 12.0, Color("#ffd34e"))
    for e in enemies:
        draw_rect(Rect2(e - Vector2(16, 16), Vector2(32, 32)), Color("#c0392b"))
    draw_circle(player_pos, 20.0, Color("#63c5ff"))
    draw_string(ThemeDB.fallback_font, Vector2(24, 38), "{title}", HORIZONTAL_ALIGNMENT_LEFT, -1, 24, Color.WHITE)
    draw_string(ThemeDB.fallback_font, Vector2(24, 70), "{_hud_text(g)}", HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color("#d5e5ff"))
    if won:
        draw_string(ThemeDB.fallback_font, Vector2(480, 330), "JEET GAYE - Enter to restart", HORIZONTAL_ALIGNMENT_LEFT, -1, 24, Color("#a8f0a0"))
    elif game_over:
        draw_string(ThemeDB.fallback_font, Vector2(460, 330), "HAAR GAYE - Enter to restart", HORIZONTAL_ALIGNMENT_LEFT, -1, 24, Color("#f0a0a0"))
'''


def _hud_text(g: Genre) -> str:
    ctrl = "Space: jump   Arrows: chalna"
    if g.auto_run:
        ctrl = "Space: jump   (khud chalta hai)"
    elif not g.gravity:
        ctrl = "WASD / arrows: chalna"
    goal = {
        "collect_all": "Sab pickup lo: %d/%d" % (0, 0),
        "reach_exit": "Chabi lo, darwaza kholo",
        "survive": "Tik ke raho   Score: %d",
        "score": "Score: %d",
        "none": "Kuch bhi karo — sandbox hai",
    }.get(g.goal, "Score: %d")
    return ctrl + "   " + goal


def _sanitize_gd(code: str) -> str:
    """GDScript me TAB kabhi na ho — sirf 4-space indent.

    Bug tha: level block me `\t` aa raha tha aur baaki file me space —
    Godot "Used space character for indentation instead of tab" deta hai.
    Yeh final pass hai taaki koi bhi path se tab na nikle.
    """
    out = []
    for line in code.split("\n"):
        stripped = line.lstrip("\t")
        tabs = len(line) - len(stripped)
        out.append("    " * tabs + stripped.replace("\t", "    "))
    return "\n".join(out)


def generate_generic(spec: dict, g: Genre) -> str:
    """Ek genre-agnostic GDScript banao — ASLI 4-act level ke saath."""
    speed = float(spec.get("player", {}).get("speed", 320))
    jump = float(spec.get("player", {}).get("jump_velocity", 520))
    title = spec["title"].replace('"', "'")

    # 4-ACT LEVEL — plan se asli geometry
    lv = build_from_seed(spec.get("seed", 1))
    rows = ",\n    ".join('"' + r + '"' for r in lv.grid)
    act_lines = "\n".join(
        f'#   {n:6} cols {a:3}-{b:3}' for n, a, b in lv.acts)
    level_block = f'''
# ── ASLI LEVEL — Kishōtenketsu 4 act ────────────────────────────────
# {act_lines}
# tiles: # zameen   . khaali   o pickup   E dushman   P player   G goal
const LEVEL := [
	{rows}
]
const TILE := 48.0
const LEVEL_W := {lv.width}
const LEVEL_H := {lv.height}
var pickups: Array[Vector2] = []
var enemies: Array[Vector2] = []
var goal_pos := Vector2.ZERO
var act_at: Array[String] = []

func _load_level() -> void:
	for y in range(LEVEL.size()):
		var row: String = LEVEL[y]
		for x in range(row.length()):
			var ch := row[x]
			var world := Vector2(x * TILE + TILE * 0.5, y * TILE + TILE * 0.5)
			if ch == "o":
				pickups.append(world)
			elif ch == "E":
				enemies.append(world)
			elif ch == "G":
				goal_pos = world
			elif ch == "P":
				player_pos = world
'''
    return _sanitize_gd(f'''extends Node2D

# {g.label.upper()} — generated from genre profile
# {g.notes}
# gravity={_gd(g.gravity)}  axes={",".join(g.axes)}  goal={g.goal}
# hazard={g.hazard}  camera={g.camera}  feel={_gd(g.feel)}

var player_pos := Vector2(160.0, 360.0)
var touch_x := 0.0
var exit_pos := Vector2(1120, 400)
{level_block}

{_movement_block(g, speed, jump)}
{_goal_block(g)}
{_hazard_block(g)}

func _input(event: InputEvent) -> void:
    if event is InputEventScreenTouch:
        if event.pressed:
            if event.player_pos.x > get_viewport_rect().size.x * 0.55:
                touch_jump = true
            touch_x = -1.0 if event.player_pos.x < get_viewport_rect().size.x * 0.25 else 1.0
        else:
            touch_x = 0.0

func _ready() -> void:
    _load_level()
    if has_method("_ready_goal"):
        call("_ready_goal")
    if has_method("_ready_hazards"):
        call("_ready_hazards")
    queue_redraw()

func _physics_process(delta: float) -> void:
    if won or game_over:
        if Input.is_action_just_pressed("ui_accept"):
            get_tree().reload_current_scene()
        return
    _move(delta)
    _check_goal()
    _check_hazard(delta)
    queue_redraw()

{_draw_block(g, title)}
''')
