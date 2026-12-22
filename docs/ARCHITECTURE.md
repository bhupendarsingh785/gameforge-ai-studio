# GameForge AI Studio — Architecture

## Current implemented baseline (v0.4.0)
- Browser-first 2D demo runtime in vanilla JavaScript.
- Fixed-step physics, keyboard/touch input, camera, simple procedural drawing/audio.
- Deterministic 2D tile-map generator from a constrained text grammar.
- ECS, spatial hash, A* grid pathfinding, finite-state enemy brain, steering, animation clip state, and input replay utilities.

## Not implemented
- No production 3D renderer or 3D scene authoring pipeline.
- No integrated text-to-3D model generator.
- No Unity, Unreal, or Godot editor bridge shipped in this package.
- No production asset pipeline, multiplayer, save-game format, or commercial game packaging.
- The current demo is a small 2D platformer, not a complete game studio.

## Target architecture
1. `core`: project lifecycle, configuration, deterministic runtime contracts.
2. `engine`: small browser runtime and reusable gameplay systems.
3. `forge`: validated game specification and deterministic generation.
4. `adapters`: isolated integrations to Godot, Unity, Unreal, and external AI services.
5. `assets`: provenance-aware asset catalog; source license and model license tracked separately.
6. `tools`: reproducible setup, validation, packaging and benchmark commands.

## Integration rules
- Do not copy upstream source into the core without a reviewed license and pinned version.
- Keep each game-engine adapter optional and independently tested.
- Use capability detection rather than assuming all engines or platforms are installed.
- Treat external model output as untrusted input. Validate generated scripts, paths, resource sizes and scene references before import.
- Never run agent-generated code in the host environment without explicit user approval and a sandbox.

## Determinism
Gameplay simulation should use fixed time steps and seeded random generators. Rendering may interpolate between simulation states. Replays must record input and simulation/build version; deterministic replay across different engine versions is not guaranteed until separately tested.
