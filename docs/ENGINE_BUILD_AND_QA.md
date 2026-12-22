# Engine build and QA workflow

## Godot 4.8

Install Godot 4.8 editor binary and export templates. Import/check a generated project:

```bash
godot --headless --path /path/to/project --editor --quit
```

Export only after configuring an export preset and templates:

```bash
godot --headless --path /path/to/project --export-release "Linux" /path/to/build/game.x86_64
# Android preset name must match export_presets.cfg:
godot --headless --path /path/to/project --export-release "Android" /path/to/build/game.aab
```

Use `python3 -c 'from gameforge.engine_cli import godot_check; print(godot_check("/path/to/project"))'` for a bounded import probe. A zero exit code is only import success, not gameplay completion.

## Unity

Unity CLI build plan helper validates the project and target, then returns argument-vector form (never shell text):

```python
from gameforge.engine_cli import unity_build_plan
argv = unity_build_plan("/project", "/opt/Unity/Editor/Unity", "StandaloneWindows64", "/tmp/unity.log")
```

Unity must be run separately per build target in batch mode. Add a reviewed Editor build script to the project and invoke its `-executeMethod`; this package intentionally does not inject scripts into an unknown Unity project.

## Unreal

```python
from gameforge.engine_cli import unreal_build_plan
argv = unreal_build_plan("/project/Game.uproject", "/UE/Engine/Build/BatchFiles/RunUAT.sh", "Win64", "Shipping", "/build/archive")
```

Run the returned argv only on a trusted build worker with the matching Unreal installation. The helper validates the project extension, target and configuration; it does not prove the build succeeds.

## Playtest acceptance

A complete game test should record: launch, player input, expected state transition, win/lose, restart, save, process exit, reopen, persistence check, and target device details. `gameforge.qa.validate_playtest_trace()` validates ordered replay event traces; it is not itself an input injector. `release_gate()` records evidence but does not authenticate it.

## Android release checks

Test ARM64, target API level, 16 KB page-size compatibility for every native library, touch safe areas, lifecycle pause/resume, audio focus, offline behavior, memory pressure, thermal throttling, and actual APK/AAB installation. Google Play's current target API and page-size rules must be rechecked at each release.
