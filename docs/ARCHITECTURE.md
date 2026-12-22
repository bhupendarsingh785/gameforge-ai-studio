# GameForge AI Studio — Architecture and implementation boundary

**Current package:** v0.8.0. This is a hardened 2D browser-engine prototype, not a complete AI game studio.

## Implemented and locally verified
- Browser Canvas 2D demo, keyboard/pointer input, camera and WebAudio SFX.
- Fixed-step 2D AABB simulation, platformer game-feel controller, collision helpers.
- ECS, spatial hash, grid A*, platformer jump-link A*, steering and finite-state enemy logic.
- Animation clip/state utilities, input replay/RLE, deterministic seeded 2D level grammar.
- Bounded frame catch-up with overload telemetry (`Loop.droppedTime`) and stale RAF generation protection.
- Node unit/regression tests, Python project-spec/generator tests, optional mocked AI-provider tests and package manifest/checksum verification.
- Godot 4.8 starter-project generator for 2D and 3D, plus static generated-artifact verification.

## Not implemented (do not market as shipped)
- Production 3D renderer, 3D scene editor, mesh/texture/material pipeline, rigging or retargeting.
- Text-to-3D generation, diffusion/3D models, model hosting or training.
- A persistent multi-step AI planner/agent runtime, job queue or sandbox executor. The optional AI provider currently compiles briefs to constrained project JSON only.
- Full Godot editor/runtime automation; Unity, Unreal or Blender adapters.
- Multiplayer/network replication, cloud saves, asset marketplace, monetization, analytics.
- Android APK/AAB, Windows/macOS/Linux native export or device certification from this repository.

## Recommended product architecture

### A. Studio shell (client)
Project browser, scene hierarchy, viewport, inspector, asset browser, timeline, console, build/export panel. Desktop is the primary authoring environment. Android is a companion/lightweight editor and game player; don't promise full desktop-grade 3D authoring on a phone.

### B. Canonical project model
Use a versioned, engine-neutral project manifest: project metadata, target profiles, scenes, entities, components, input maps, asset references, build settings and provenance. Every schema has a version and migrations. Store references/IDs, not generated binaries, inside source-controlled JSON.

### C. Engine adapters
Start with **Godot 4.8** as the first real engine adapter and reference runtime. Add Unity and Unreal as separate adapters only after a vertical slice passes. The browser 2D runtime remains a lightweight preview, not the universal renderer. Each adapter declares capabilities (2D/3D, physics, animation, navigation, platform exports), exact tested editor version, required SDKs and limitations. Never silently translate unsupported features.

### D. AI orchestration (provider-neutral)
1. Parse brief into a structured Game Design Specification (genre, camera, loop, controls, art direction, target hardware, content, accessibility, acceptance tests).
2. Ask for missing high-impact constraints; create a dependency graph and implementation plan.
3. Generate project files/assets in a disposable workspace, not the user's host filesystem.
4. Run schema, path, size, dependency, license/provenance and static checks.
5. Import into the selected engine; build; launch; play with scripted input traces; capture logs/screenshots/video.
6. Compare observed gameplay with acceptance criteria; repair only failed requirements; rerun impacted and regression tests.
7. Produce a release report with artifact hashes, engine/tool versions, licenses, test evidence and unresolved risks.

AI-generated code is untrusted. No arbitrary shell/network/file access by default. Use allow-listed tools, least-privilege permissions, resource/time limits, isolated workspaces and explicit approval for destructive or external actions. Never execute untrusted project code on the user's device as an agent side effect.

### E. Asset pipeline
Keep geometry, textures, audio, animation, fonts, models and datasets as separate asset classes. Record origin URL, creator, exact license/version, attribution, model/weight license, dataset license, modifications, generation provider/model and hash. Validate file formats, dimensions, polygon counts, texture sizes, audio duration and memory budgets before import.

### F. Build and release
Reproducible pinned toolchains; per-platform build profiles; signed artifacts only in an explicitly configured release environment; SBOM/dependency inventory; license notices; checksums; smoke tests and rollbackable release metadata.

## Quality gates (a game is not complete when it merely compiles)
- **G0 Specification:** requirements and acceptance criteria are explicit and versioned.
- **G1 Import/build:** project opens in pinned engine; no missing resources or compile errors.
- **G2 Runtime:** launches on target profile; no fatal logs/crashes.
- **G3 Interaction:** deterministic input traces verify start, core loop, win/lose, restart, pause/resume and save/load where required.
- **G4 Content:** required levels/scenes/assets exist; no placeholders unless approved.
- **G5 Performance:** frame-time, memory, load time, draw calls and thermal behavior measured on target devices.
- **G6 Release:** platform export, license audit, provenance, security scan and artifact hash verified.

## Determinism and replay
Simulation uses fixed steps and seeded random sources. A replay must store input events, seed, tick rate, game build hash, engine version and schema version. Determinism across different engines, CPUs or engine versions is not assumed; verify it with recorded traces.
