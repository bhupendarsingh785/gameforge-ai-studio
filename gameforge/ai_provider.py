"""Optional OpenAI-compatible structured-spec provider; secrets are environment-only."""
from __future__ import annotations
import json, os, urllib.request, urllib.error
from .spec import validate_spec, SpecError

SYSTEM_PROMPT = """You are GameForge's game-design compiler. Convert the user's game idea into exactly one JSON object matching this contract: schema_version=1; project_id (2-49 lowercase letters/digits/hyphens); title (1-80 chars); world_dimension ('2d' or '3d'); genre ('platformer','top_down','runner','sandbox','adventure','prototype'); target_platforms (unique non-empty array from android,windows,linux,macos,web); seed (unsigned 32-bit integer); optional description, player {speed,jump_velocity}, acceptance_tests (array of strings), asset_policy ('procedural_only','user_supplied_only','licensed_assets_only'). Do not add keys. Do not claim features unsupported by the chosen genre/dimension. Use conservative, testable requirements. Return JSON only."""

class ProviderError(RuntimeError):
    pass

def compile_prompt(prompt: str, *, base_url: str | None = None, api_key: str | None = None, model: str | None = None, timeout: int = 45) -> dict:
    if not isinstance(prompt, str) or not prompt.strip() or len(prompt) > 12000:
        raise ProviderError("prompt must contain 1-12000 characters")
    base = (base_url or os.getenv("GAMEFORGE_AI_BASE_URL", "https://api.openai.com/v1")).rstrip("/")
    key = api_key or os.getenv("GAMEFORGE_AI_API_KEY")
    model_name = model or os.getenv("GAMEFORGE_AI_MODEL")
    if not key or not model_name:
        raise ProviderError("Set GAMEFORGE_AI_API_KEY and GAMEFORGE_AI_MODEL; no key is stored in the project")
    if not base.startswith("https://") and not base.startswith("http://127.0.0.1") and not base.startswith("http://localhost"):
        raise ProviderError("AI endpoint must use HTTPS (localhost is allowed for local providers)")
    payload = {"model": model_name, "temperature": 0.2, "response_format": {"type": "json_object"}, "messages": [{"role": "system", "content": SYSTEM_PROMPT}, {"role": "user", "content": prompt}]}
    req = urllib.request.Request(base + "/chat/completions", data=json.dumps(payload).encode(), headers={"Authorization": "Bearer " + key, "Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as response:
            raw = response.read(1_000_001)
        if len(raw) > 1_000_000:
            raise ProviderError("AI response exceeded 1 MB limit")
        envelope = json.loads(raw)
        content = envelope["choices"][0]["message"]["content"]
        spec = json.loads(content)
        return validate_spec(spec)
    except urllib.error.HTTPError as exc:
        raise ProviderError(f"AI provider returned HTTP {exc.code}") from exc
    except (urllib.error.URLError, TimeoutError) as exc:
        raise ProviderError(f"AI provider request failed: {exc}") from exc
    except (KeyError, IndexError, TypeError, json.JSONDecodeError, SpecError) as exc:
        raise ProviderError(f"AI provider returned an invalid project specification: {exc}") from exc
