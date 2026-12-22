# Upstreams — kaun sa project, kya license, kya status

Niyam: **jo project bundle nahi kiya, uska license claim nahi karna.**
Har entry ka status saaf — CANDIDATE / HOLD / USED.

| project | kya | license | status |
|---|---|---|---|
| **Godot 4** | 2D/3D engine | MIT | CANDIDATE — Godot install chahiye, browser me nahi chalta |
| **Blender** | 3D render | GPL-3.0 | USED — GitHub Actions par render (alag repo) |
| **ffmpeg** | video/audio | LGPL-2.1 | USED — build-time only, bundle nahi |
| **Kokoro** | TTS 82M | Apache-2.0 | CANDIDATE — 4 Hindi voice, browser me ONNX |
| **Jolt Physics** | physics engine | MIT | CANDIDATE — mera `physics.js` chhota hai, Jolt zyada |
| **Recast Navigation** | pathfinding | zlib | CANDIDATE — dushman AI ke liye |
| **Ozz Animation** | skeletal animation | MIT | CANDIDATE — abhi sprite code se hai |
| **meshoptimizer** | mesh optimize | MIT | CANDIDATE — 3D par kaam aayega |

## Abhi kya use ho raha hai

**Kuch nahi.** Yeh repo **zero dependency** hai — sirf browser canvas aur
WebAudio. Isliye 92 KB hai aur offline chalta hai.

## Kyun kuch adopt nahi kiya (abhi)

| kya | kyun nahi |
|---|---|
| Godot | browser me nahi chalta, install chahiye. Phone par khelna mushkil |
| Jolt | WASM build ~1 MB. Mera AABB 60 line me kaam kar deta hai |
| Recast | dushman abhi seedha chalta hai, pathfinding ki zaroorat nahi |

**Jab zaroorat pade tab add karo** — pehle se nahi.

## License ka dhyan

Upstream ka license **uske assets/models par nahi lagta**. Jaise:
- Godot MIT hai, par usse banaya game **tumhara** hai
- Kokoro Apache-2.0 hai, par voice model ka apna term ho sakta hai
- ffmpeg LGPL hai — statically link karne par alag niyam

**Rule:** koi bhi project add karne se pehle uska license **padho**, aur
`SHA256SUMS.txt` me uska pin daalo.
