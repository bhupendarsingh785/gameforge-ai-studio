"""Versioned project state, atomic save/load, and optimistic revisions."""
from __future__ import annotations
import hashlib, json, os, tempfile, time
from pathlib import Path
from .spec import validate_spec

class StoreError(RuntimeError): pass

def _canonical(value: object) -> bytes:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()

def save_project(spec: dict, path: str | Path, *, expected_revision: str | None = None) -> dict:
    clean = validate_spec(spec); target = Path(path).expanduser().resolve()
    target.parent.mkdir(parents=True, exist_ok=True)
    if target.exists():
        try: current = json.loads(target.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc: raise StoreError("existing project file is unreadable") from exc
        revision = current.get("revision")
        if expected_revision is None or revision != expected_revision:
            raise StoreError("revision conflict; reload before overwriting")
        history = current.get("history", [])[-19:]
    else:
        if expected_revision is not None: raise StoreError("project does not exist at expected revision")
        history = []
    revision = hashlib.sha256(_canonical(clean)).hexdigest()
    envelope = {"format": "gameforge-project", "format_version": 1, "revision": revision,
                "saved_at": int(time.time()), "spec": clean, "history": history}
    fd, temp_name = tempfile.mkstemp(prefix=".gameforge-", suffix=".tmp", dir=target.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(envelope, f, indent=2, ensure_ascii=False); f.write("\n"); f.flush(); os.fsync(f.fileno())
        os.replace(temp_name, target)
    finally:
        if os.path.exists(temp_name): os.unlink(temp_name)
    return {"path": str(target), "revision": revision}

def load_project(path: str | Path) -> dict:
    target = Path(path).expanduser().resolve()
    try: envelope = json.loads(target.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc: raise StoreError("project file missing or invalid JSON") from exc
    if envelope.get("format") != "gameforge-project" or envelope.get("format_version") != 1:
        raise StoreError("unsupported GameForge project envelope")
    spec = validate_spec(envelope.get("spec"))
    actual = hashlib.sha256(_canonical(spec)).hexdigest()
    if actual != envelope.get("revision"): raise StoreError("project revision hash mismatch")
    return {"spec": spec, "revision": actual, "saved_at": envelope.get("saved_at")}
