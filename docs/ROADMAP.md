# Roadmap and release gates

This is an engineering sequence, not a promise of completion dates.

| Phase | Deliverable | Exit criteria |
|---|---|---|
| 0 — Foundation hardening | Current 2D browser core, package integrity, tests | Unit/regression/manifest checks pass; known limits published |
| 1 — Godot vertical slice | Generate one small 2D Godot project from typed spec | Godot 4.8 imports, builds, launches; real input trace completes level; artifact report |
| 2 — Project model/editor | Versioned project schema, scene/asset inspector, undo/redo, save/load | Round-trip project fixtures and migration tests pass |
| 3 — AI build pipeline | Planner, structured spec, sandboxed file tools, validation and repair loop | No arbitrary host execution; trace-based evaluation passes benchmark tasks |
| 4 — 3D vertical slice | One 3D scene with camera, lighting, mesh/material, collision and character controller | Import/build/playtest on a declared desktop and Android device tier |
| 5 — Asset/animation pipeline | glTF import/export, rig/animation, LOD, texture/audio budgets, provenance | Asset round-trip, license and performance gates pass |
| 6 — Unity adapter | Independent Unity adapter | Pinned Unity LTS import/build/playtest gates pass |
| 7 — Unreal adapter | Independent Unreal adapter | Pinned UE version import/build/playtest gates pass on supported workstation |
| 8 — Production features | Save/load, packaging, accessibility, localization, multiplayer if specified | Feature-specific tests and release audit pass |

## Priority decision
Godot-first is the practical first adapter for a cost-conscious, cross-platform vertical slice. Unity is a later optional adapter. Unreal is an advanced desktop pipeline, not the default authoring path for low-memory Android. Keep the browser demo as a fast preview and regression harness, not as a substitute for a production 3D engine.

## What is deliberately not promised
- One prompt reliably creates any genre or AAA open world.
- Full local 3D asset generation on low-end phones without GPU or network.
- All engines share identical physics/rendering/animation semantics.
- All generated games are automatically publishable or commercially licensed.
