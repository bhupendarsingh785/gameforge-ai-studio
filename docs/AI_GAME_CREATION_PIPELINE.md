# AI Game-Creation Pipeline — Proposed contract

This document specifies the next product layer; it is **not implemented in v0.7.0**.

## Game brief -> validated project

A natural-language prompt must first become a typed specification. Minimum fields:
- `schema_version`, `project_id`, `title`, `genre`, `camera`, `world_dimension` (2D/3D), `target_platforms` (Android/Windows/Linux/macOS/Web), `input_modes`.
- `core_loop`, `mechanics[]`, `player`, `npc[]`, `levels[]`, `win_conditions[]`, `fail_conditions[]`.
- `art_direction`, `audio_direction`, `accessibility`, `localization`, `performance_budget`.
- `asset_requirements[]`, each with source policy, license policy and fallback behavior.
- `acceptance_tests[]`, `known_constraints[]`, `unsupported_features[]`.

## Agent roles (logical roles, not separate models required)
1. **Director/Planner:** resolves ambiguity, decomposes brief, tracks requirement IDs.
2. **Engine Specialist:** maps specification to declared adapter capabilities.
3. **Gameplay Builder:** creates scenes, mechanics and game state.
4. **Art/Audio Builder:** requests or imports assets with provenance; never invents license permission.
5. **Build Engineer:** imports, compiles, packages and records toolchain.
6. **Playtest Agent:** drives real input traces and captures evidence.
7. **Repair Agent:** addresses reproducible failures and reruns regression tests.
8. **Release Auditor:** checks completeness, security, licenses and output integrity.

A single model can perform multiple roles; role boundaries are contracts and audit logs, not a requirement to pay for eight models.

## Agent execution contract
- Every task has an ID, input hash, output paths, allowed tools, timeout, resource budget and acceptance tests.
- Tool calls are schema-validated and logged. Filesystem access is confined to a per-job workspace. Network is deny-by-default and domain-allow-listed when needed.
- Generated scripts are parsed and statically checked before import. No automatic execution of downloaded scripts, editor plugins or native binaries.
- Large assets have explicit byte, dimension, duration and polygon budgets.
- On failure, preserve logs and the failing artifact; do not silently overwrite a known-good project.
- Each repair references the failed requirement/test and must rerun the affected tests plus the full regression suite before acceptance.

## Completion evidence
A generated game is `complete` only when all required quality gates in `ARCHITECTURE.md` pass for the selected target profile. A build success or screenshot alone is insufficient. The report must separate PASS, FAIL, BLOCKED and NOT TESTED.
