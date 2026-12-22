# Roadmap and release gates

| Phase | Deliverable | Status | Exit evidence |
|---|---|---|---|
| 0 — Browser foundation | 2D browser runtime, deterministic systems, tests | Implemented | Node tests + manifest |
| 1 — Project contract | Versioned schema, strict validation, safe generation | Implemented | Python tests + sample fixtures |
| 2 — Godot starter adapter | 2D and 3D project generation | Implemented as starter templates | Generated files; Godot editor import/build still blocked pending engine binary |
| 3 — Model-backed brief compiler | OpenAI-compatible provider, structured JSON, validation | Implemented; provider call not live-tested | Mocked provider tests; user must configure credentials |
| 4 — Godot engine verification | Headless import/build, real-input playtest, logs/screenshots | Pending | Godot 4.8 headless + trace runner |
| 5 — Full project editor | Scene tree, viewport, inspector, timeline, undo/redo | Pending | Desktop UI integration tests |
| 6 — 3D production pipeline | glTF, materials, rigging, animation, terrain, LOD, navmesh | Pending | Asset round-trip and device performance tests |
| 7 — Mobile/desktop export | Android APK/AAB and desktop export profiles | Pending | Real device/OS smoke tests and signing audit |
| 8 — Unity adapter | Independent Unity adapter | Pending | Pinned editor import/build/playtest |
| 9 — Unreal adapter | Independent Unreal adapter | Pending | Supported workstation import/build/playtest |

A feature is not marked complete because documentation exists. It must have an implementation, tests and evidence for its declared target environment.
