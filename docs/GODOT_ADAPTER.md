# Godot 4.8 adapter — first executable vertical slice

## What is implemented in this release

- Version-1 canonical project specification (`schemas/game-project.schema.json`).
- Strict Python validation (unknown fields, path-like IDs, invalid targets, booleans masquerading as integers, duplicate platforms and out-of-range values are rejected).
- Deterministic file generator for Godot 4.8 project files.
- 2D starter: keyboard movement, jump, gravity, collectible coins, finish condition and restart.
- 3D starter: generated sky, directional light, collidable ground, capsule player, camera and movement/jump controller.
- AI brief compiler using an optional OpenAI-compatible Chat Completions endpoint. API keys are environment variables only; model output is treated as untrusted JSON and strictly validated before files are generated.
- Safe default: generation refuses a non-empty output directory unless `--force` is explicitly passed.

## Commands

```bash
# Validate the sample contract
python3 -m gameforge.cli validate examples/spec-2d.json

# Generate a 2D Godot project
python3 -m gameforge.cli generate examples/spec-2d.json --out /tmp/my-game

# Generate a 3D Godot project
python3 -m gameforge.cli generate examples/spec-3d.json --out /tmp/my-3d-game

# Optional model-backed brief compiler (configure environment variables first)
export GAMEFORGE_AI_BASE_URL=https://api.openai.com/v1
export GAMEFORGE_AI_API_KEY=YOUR_KEY
export GAMEFORGE_AI_MODEL=YOUR_SUPPORTED_MODEL
python3 -m gameforge.cli from-prompt "Create a small 2D platformer about collecting stars" --out /tmp/ai-game
```

## Mandatory verification before shipping

Install Godot 4.8, import the generated project, inspect the editor output, run the project and play every acceptance test. Export Android APK for device smoke tests and Windows/Linux builds on their corresponding toolchains. The current automated suite validates the spec and generated file contracts, but this package has not run the Godot editor or Android/desktop exporters in this environment.

## Known limits

- The AI provider compiles a brief to a constrained project spec; it does not autonomously write arbitrary game code or generate 3D meshes, textures, voices or music.
- The 2D/3D templates are minimal starter scenes, not full genre implementations.
- 3D camera is a fixed overview camera; advanced camera rigs, terrain, character animation, navmesh and combat are not implemented.
- 2D template currently supports a simple platform-style movement loop, not a complete tilemap/level editor.
- Requested target platforms are metadata only; export presets, signing and platform SDK automation are not generated yet.
- No model is trained or fine-tuned by this repository.
