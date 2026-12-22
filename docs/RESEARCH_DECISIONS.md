# GameForge technology research decisions

**Research snapshot:** 2026-12-22. Versions and requirements must be rechecked at every release.

## Engine strategy

### Godot 4.8 first
Godot 4.8 is the current stable release in this snapshot. Its official Android export documentation describes automatic SDK/JDK setup and Android export workflows. The Android editor exists but is documented as early access with limitations; therefore the product architecture treats Android primarily as a player/companion target and desktop as the primary full authoring environment.

Sources:
- https://github.com/godotengine/godot-builds/releases (4.8 stable release)
- https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_android.html
- https://docs.godotengine.org/en/stable/tutorials/editor/using_the_android_editor.html

### Unity as second adapter
Unity 6.7 LTS was announced on 2026-12-09. Unity documents an in-editor AI assistant, asset generators and Sentis for running trained ML models in editor/runtime. This is useful but does not justify coupling GameForge's canonical project model to Unity-specific APIs. Unity remains a separate adapter after Godot's acceptance gates pass.

Sources:
- https://unity.com/blog/unity-6.7-lts-is-now-available
- https://docs.unity.com/en-us/engine/6000.7/manual/unity-ai

### Unreal as advanced desktop adapter
Unreal 5.9's official recommended development tier includes Windows 11, 32 GB RAM and 8 GB+ graphics memory. This makes it a later high-end desktop adapter, not the default phone-first authoring engine.

Sources:
- https://dev.epicgames.com/documentation/unreal-engine/unreal-engine-5-9-release-notes
- https://dev.epicgames.com/documentation/en-us/unreal-engine/hardware-and-software-specifications-for-unreal-engine

## AI and deep-learning strategy

Use provider-neutral orchestration and typed contracts. A model should propose a project specification; deterministic validators and engine adapters should decide whether it is safe and supported. Do not let model text directly become shell commands or arbitrary host file operations.

The current `gameforge/ai_provider.py` is an inference client for an OpenAI-compatible endpoint. It is not a trained model, does not fine-tune weights and does not generate meshes, textures or animations. Future asset-generation providers need separate model/weight licenses, dataset provenance, safety filters and file-format validation.

A 2026 long-horizon game creation benchmark reports that build/integration success is not equivalent to gameplay completion; its evaluator uses real input, complete journeys, save/reopen and hidden checks. GameForge therefore needs trace-driven playtesting and restart/persistence checks before calling a generated game complete.

Source:
- https://arxiv.org/html/2610.26098v1

## Research-based non-negotiable rules

1. Engine import/build is necessary but not sufficient.
2. Test with real keyboard/touch input traces and verify visible state changes.
3. Verify win, lose, restart, pause/resume and save/reopen where applicable.
4. Keep model weights, datasets, source code and generated assets under separate license/provenance records.
5. Pin engine and SDK versions in CI; do not assume "latest" remains reproducible.
6. Measure memory, frame time and thermal behavior on actual target phones before promising device support.
