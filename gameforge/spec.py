"""Canonical GameForge project specification and strict validation."""
from __future__ import annotations
import re

PLATFORMS = {"android", "windows", "linux", "macos", "web"}
GENRES = {"platformer", "top_down", "runner", "sandbox", "adventure",
          "prototype", "puzzle", "shooter", "racing", "strategy",
          "tower_defense", "card"}

class SpecError(ValueError):
    pass

def validate_spec(data: object) -> dict:
    if not isinstance(data, dict):
        raise SpecError("project specification must be a JSON object")
    required = {"schema_version", "project_id", "title", "world_dimension", "target_platforms", "genre", "seed"}
    missing = required - data.keys()
    if missing:
        raise SpecError("missing required fields: " + ", ".join(sorted(missing)))
    allowed = required | {"description", "player", "acceptance_tests", "asset_policy"}
    extra = data.keys() - allowed
    if extra:
        raise SpecError("unknown fields: " + ", ".join(sorted(extra)))
    if isinstance(data["schema_version"], bool) or not isinstance(data["schema_version"], int) or data["schema_version"] != 1:
        raise SpecError("unsupported schema_version; expected 1")
    pid = data["project_id"]
    if not isinstance(pid, str) or not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,48}", pid):
        raise SpecError("project_id must be 2-49 lowercase letters, digits or hyphens")
    title = data["title"]
    if not isinstance(title, str) or not title.strip() or len(title) > 80:
        raise SpecError("title must contain 1-80 characters")
    if not isinstance(data["world_dimension"], str) or data["world_dimension"] not in {"2d", "3d"}:
        raise SpecError("world_dimension must be 2d or 3d")
    if not isinstance(data["genre"], str) or data["genre"] not in GENRES:
        raise SpecError("unsupported genre")
    platforms = data["target_platforms"]
    if not isinstance(platforms, list) or not platforms or any(not isinstance(x, str) for x in platforms) or len(platforms) != len(set(platforms)) or set(platforms) - PLATFORMS:
        raise SpecError("target_platforms must be a non-empty unique list of supported platforms")
    seed = data["seed"]
    if isinstance(seed, bool) or not isinstance(seed, int) or not 0 <= seed <= 4294967295:
        raise SpecError("seed must be an unsigned 32-bit integer")
    if "description" in data and (not isinstance(data["description"], str) or len(data["description"]) > 2000):
        raise SpecError("description must be a string up to 2000 characters")
    player = data.get("player", {})
    if not isinstance(player, dict) or set(player) - {"speed", "jump_velocity"}:
        raise SpecError("player may contain only speed and jump_velocity")
    for key, value in player.items():
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not 0.1 <= value <= 2000:
            raise SpecError(f"player.{key} must be between 0.1 and 2000")
    tests = data.get("acceptance_tests", [])
    if not isinstance(tests, list) or any(not isinstance(x, str) or len(x) > 300 for x in tests):
        raise SpecError("acceptance_tests must be an array of strings up to 300 characters")
    policy = data.get("asset_policy", "procedural_only")
    if not isinstance(policy, str) or policy not in {"procedural_only", "user_supplied_only", "licensed_assets_only"}:
        raise SpecError("invalid asset_policy")
    # Return a normalized copy; never mutate caller-owned data.
    result = dict(data)
    result["title"] = title.strip()
    result["target_platforms"] = list(platforms)
    result["player"] = dict(player)
    result["acceptance_tests"] = list(tests)
    result["asset_policy"] = policy
    return result
