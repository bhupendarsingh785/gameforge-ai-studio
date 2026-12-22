# GameForge v0.9.0 implementation status

This release adds usable foundations for project persistence, constrained agent actions, glTF inspection, engine command planning, playtest trace validation, and release evidence capture.

| Requested area | v0.9 status | What is actually present |
|---|---|---|
| 1. Godot 2D generation/playtest | Partial | 2D generator + static verification + optional headless editor import probe; no runtime input replay driver yet |
| 2. Project schema/editor/save/load | Partial | Canonical JSON schema, Python validator, atomic revisioned save/load; visual editor UI and collaborative editing not implemented |
| 3. AI planner/safe execution | Partial | allowlisted deterministic actions, workspace path guard, action budget/audit; no arbitrary shell/code execution; multi-agent planner not implemented |
| 4. 3D scene/character generation | Starter only | procedural primitive character/controller scene; no mesh/rig/face generation |
| 5. 3D asset/animation/terrain | Partial foundation | glTF 2.0 JSON inspection, dependency path checks, hashes; no import/retarget/terrain authoring pipeline |
| 6. Unity integration | Build-plan only | project detection + allowlisted CLI argument plan; no Unity editor plugin or Unity installed build test |
| 7. Unreal integration | Build-plan only | .uproject validation + UAT BuildCookRun argument plan; no Unreal plugin or Unreal installed build test |
| 8. Android/PC release QA | Partial foundation | QA trace schema, evidence gate, Godot headless probe; no APK/AAB signing, device farm, thermal/performance certification |

## Important execution safety

The model is never allowed to supply a shell command. `SafeAgent` accepts only named operations and validated JSON arguments. Engine command execution is separate and requires an explicitly configured local engine executable. Subprocess calls use argument arrays (`shell=False`), bounded timeouts and a reduced environment. This is not a full OS/container sandbox; use a disposable VM/container for untrusted generated projects.

## Current environment verification

The build machine does not have Godot, Unity, or Unreal installed. Therefore their editor import/build/package steps cannot be truthfully marked passed here. The CI should install pinned engine versions and run the documented headless checks before release.
