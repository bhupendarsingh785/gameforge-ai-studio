# GitHub se seekha — multi-domain techniques

Tareekh: 2026-12-22 | Source level: A (GitHub repos, stars + license verified)

## Kaise collect kiya

`tools/ghcollect.py` — 12 domain, har ek me 2-3 query, GitHub Search API
se top repos stars ke hisaab se. **213 repo, 9 domain** (3 par rate limit
laga — 60 req/hour bina token ke).

**Yeh "poora GitHub padhna" nahi hai.** GitHub par 400M+ repos hain. Yeh
**systematic collection** hai — jo dobara chalaya ja sakta hai.

## Video — temporal consistency hi asli problem hai

| repo | stars | technique |
|---|---|---|
| `huggingface/diffusers` | 35,175 | diffusion pipeline, sab models ka base |
| `showlab/Tune-A-Video` | 4,341 | **one-shot tuning** — ek video se style |
| `Picsart-AI-Research/Text2Video-Zero` | 4,249 | image diffusion ko video banao, **training ke bina** |

**Sabak:** video generation me **frame-by-frame** nahi hota. Har frame
alag banaya to flicker aata hai. Asli trick **temporal attention** hai —
model pichhle frame ko dekhta hai. Text2Video-Zero dikhata hai ki
**motion ko latent space me shift** karke bhi kaam ho jaata hai, poora
retrain nahi chahiye.

**Mere kaam me:** mera `video_edit.py` frames ko alag-alag treat karta
hai. Smooth video ke liye **temporal consistency** chahiye — same object
ka position frame N se N+1 me bounded hona chahiye.

## Audio — few-shot cloning ka asli number

| repo | stars | claim |
|---|---|---|
| `bilibili/GPT-SoVITS` | 65,305 | **1 minute** data se achha TTS |
| `CorentinJ/Real-Time-Voice-Cloning` | 60,287 | **5 second** me clone |
| `myshell-ai/OpenVoice` | 38,462 | instant cloning, tone colour control |
| `OpenBMB/VoxCPM` | 44,447 | **tokenizer-free** TTS |

**Sabak:** voice cloning ke liye ghanton data **nahi** chahiye. 5 second
ka reference + speaker embedding kaafi hai. GPT-SoVITS ka 1-minute claim
sabse practical hai.

**Tone colour control** (OpenVoice) — yani "same awaaz, alag bhav". Yeh
mera `story_multi_voice.py` ke liye seedha useful hai: ek character ki
awaaz fix, par gussa/dukh alag.

## 3D — Gaussian Splatting ne sab badal diya

| repo | stars | kya |
|---|---|---|
| `graphdeco-inria/gaussian-splatting` | 24,768 | original 3DGS paper ka code |
| `playcanvas/supersplat` | 10,872 | browser me 3DGS editor (MIT) |
| `TencentARC/InstantMesh` | 4,679 | **ek image se mesh** |
| `dreamgaussian/dreamgaussian` | 4,363 | image se 3D content, minutes me |
| `hustvl/4DGaussians` | 4,076 | **4D** — dynamic scene |

**Sabak:** 3D banane ke do raaste —
1. **NeRF/3DGS** — photos se scene reconstruct (real jagah ke liye)
2. **Mesh generation** — text/image se naya object (InstantMesh, Unique3D)

3DGS **real-time** render karta hai, NeRF nahi. Isliye 2023 ke baad sab
3DGS par shift ho gaye.

**Mere kaam me:** `toonistaan` Blender se 3D banata hai — woh mesh route
hai. 3DGS kaam ka nahi jab tak asli jagah na chahiye.

## Decision — optimization > heuristics

| repo | stars | kya |
|---|---|---|
| `google-deepmind/open_spiel` | 5,680 | game theory environments + algorithms |
| `ceres-solver/ceres-solver` | 4,627 | large-scale non-linear optimization |
| `apache/incubator-kie-optaplanner` | 3,511 | constraint solving (scheduling) |

**Sabak:** mera `planner.js` A* hai — **heuristic search**. Ceres aur
OptaPlanner **exact optimization** karte hain. Farak: A* "kaafi achha"
deta hai, solver "sabse achha" — par solver slow hai.

**Rule:** chhote problem (10-100 state) me solver, bade me A*.

## Memory — knowledge graph > flat vector

| repo | stars | kya |
|---|---|---|
| `Graphify-Labs/graphify` | 163,876 | codebase se knowledge graph |
| `colbymchenry/codegraph` | 80,839 | pre-indexed code graph |
| `logseq/logseq` | 46,022 | privacy-first knowledge base |

**Sabak:** RAG (vector search) **similar** cheez dhoondta hai. Knowledge
graph **judi hui** cheez dhoondta hai. Mera `knowledge/` folder flat hai —
700+ notes, par unke beech **rishta** nahi.

**Yeh meri sabse badi kami hai:** notes hain, graph nahi.

## LLM agents — state machine > prompt chain

| repo | stars | kya |
|---|---|---|
| `langchain-ai/langchain` | 151,097 | agent platform |
| `langchain-ai/langgraph` | 46,649 | **stateful** agent graph |
| `FoundationAgents/MetaGPT` | 71,843 | multi-agent software company |
| `infiniflow/ragflow` | 95,790 | RAG-native database |

**Sabak:** LangGraph ka point — agent ko **state machine** ki tarah socho,
prompt chain ki tarah nahi. State persist hota hai, crash ke baad resume
hota hai.

## Kya maine implement kiya

| seekha | kahan laga |
|---|---|
| WFC (mxgmn) | `gameforge/wfc.py` |
| Utility AI (big-brain) | `engine/ai/utility.js` |
| GOAP + learning (ReGoap + HTN-RL paper) | `engine/ai/planner.js` |

## Kya seekha par implement NAHI kiya — saaf

- **Temporal consistency** for video — mere video me flicker ka risk hai
- **Few-shot voice cloning** — 5 second reference ka idea, abhi use nahi
- **Knowledge graph** — 700+ notes flat hain, juda nahi
- **Exact optimization** (Ceres/OptaPlanner) — sirf A* hai
- **Stateful agent graph** (LangGraph) — mera system file-based hai

## Kya pakka, kya nahi

- **Pakka:** stars, license, description GitHub API se — verify kiya
- **Pakka:** 213 repo, 9 domain — collector ne ginne
- **Nahi pakka:** maine in repos ka **code nahi padha**, sirf description
  aur README dekha. "Technique samajh liya" ka matlab "implement kar sakta
  hoon" nahi hai.
- **Verify nahi hua:** koi bhi technique asli me kaam karegi — test nahi kiya
