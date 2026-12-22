# Platform compatibility policy

## Target matrix
| Target | Role | Current status |
|---|---|---|
| Android phone | Play exported games; lightweight companion editor later | Design target; device QA not yet run |
| Windows desktop | Primary full authoring and integration workstation | Browser demo runs; engine adapters not shipped |
| Linux desktop | CI and development | Node tests run in CI design |
| Web browser | Current 2D demo runtime | Implemented; test on target browsers still required |
| iOS/macOS | Future export target | Not certified |

## Rendering tiers
- Mobile compatibility tier: conservative renderer, small textures, bounded draw calls, low memory budgets.
- Desktop tier: optional higher-resolution assets and richer effects.
- Heavy AI asset generation is an optional remote/local provider capability; it is not assumed to run on a phone CPU.

## Important engine facts researched 2026-12-22
- Godot 4.8 is the current stable release (10 Dec 2026). The official download page lists Vulkan 1.0 recommended and OpenGL 3.3 / OpenGL ES 3.0 minimum; actual Android performance must be device-tested.
- Unity 6.3 LTS is supported until December 2027. Unity 6.7 LTS was announced 9 Dec 2026; select the exact editor version per project and pin it in CI.
- Unreal Engine 5.9 was released 10 Dec 2026. Epic's recommended development hardware is 32 GB RAM and 8 GB+ graphics memory; it is not a realistic primary authoring engine for low-end Android phones.
- Terrain3D 1.1.0 supports Godot 4.5–4.8; mobile and web are experimental/limited and must not be marked production-ready.
- Jolt Physics documents Android x86/x64/ARM32/ARM64 support, C++17 and platform-specific CPU requirements.
- Ozz Animation runtime requires C++17 and is tested on WebAssembly, Linux, macOS and Windows, including ARM architectures.

These are upstream product requirements, not a promise that this repository has completed integration or device certification.

## Practical device tiers
- **Phone playback:** optimize exported game runtime for tested devices; 4–6 GB RAM may be a practical target tier, but this repository has not measured or certified it.
- **Phone authoring:** keep to lightweight 2D edits and project review; full 3D editor and AI generation are not promised.
- **Desktop authoring:** use a dedicated engine editor and adequate RAM/GPU for 3D workloads. Unreal's published recommended workstation tier is materially heavier than a typical phone.
- **Cloud AI:** optional provider for large model inference; the project must still work in a documented manual/offline fallback mode where possible.
