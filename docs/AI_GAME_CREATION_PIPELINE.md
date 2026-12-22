# AI Game-Creation Pipeline — implementation contract

## Implemented in v0.8.0
- Version-1 canonical project specification and JSON schema.
- Strict spec validator with platform, ID, seed, dimension, genre and asset-policy checks.
- Optional OpenAI-compatible model inference to compile a natural-language brief into the constrained JSON spec.
- Generated model output is treated as untrusted data and validated before file generation.
- Deterministic Godot 4.8 starter generation for 2D and 3D projects.
- Static artifact verifier for generated project files and references.
- Safe default that refuses non-empty output directories unless explicitly overridden.

## Still required for a complete autonomous pipeline
1. Requirement clarification and traceable requirement IDs.
2. Capability negotiation against the selected engine adapter.
3. Scene graph and asset generation beyond starter templates.
4. Sandbox execution with resource limits and explicit tool allowlists.
5. Godot headless import/build and editor log parsing.
6. Real-input playtest traces, screenshots/video and state assertions.
7. Repair loop linked to failing requirements and regression tests.
8. Save/reopen verification, target-device performance and release/license audit.

## Agent roles
Director/Planner, Engine Specialist, Gameplay Builder, Asset/Audio Builder, Build Engineer, Playtest Agent, Repair Agent and Release Auditor remain logical roles. They may be implemented by one model plus deterministic tools; separate paid models are not required.

## Security
- Never execute model-produced shell commands.
- Never load model-generated editor plugins or native binaries automatically.
- Use per-job workspaces, path allowlists, size/time budgets and explicit network allowlists.
- Keep API keys in environment variables or a secret manager, never in project files.
- Preserve the last known-good project before repairs.

## Completion definition
A generated project is not a complete game because it parses or compiles. It must pass import/build, launch, real-input gameplay, win/lose/restart, persistence where required, target-device performance, asset-license and release gates. Record PASS, FAIL, BLOCKED and NOT TESTED separately.
