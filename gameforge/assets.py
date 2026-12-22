"""Conservative glTF 2.0 asset inspection and provenance manifest helpers."""
from __future__ import annotations
import hashlib, json
from pathlib import Path

class AssetError(ValueError): pass

def inspect_gltf(path: str | Path) -> dict:
    p = Path(path).expanduser().resolve()
    try: data = json.loads(p.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc: raise AssetError("glTF JSON file is unreadable") from exc
    if data.get("asset", {}).get("version") != "2.0": raise AssetError("only glTF 2.0 JSON is supported")
    warnings=[]
    for collection in ("buffers", "images"):
        for item in data.get(collection, []):
            uri=item.get("uri")
            if uri and not uri.startswith("data:"):
                ref=(p.parent / uri).resolve()
                if p.parent not in ref.parents: raise AssetError(f"{collection} URI escapes asset directory")
                if not ref.is_file(): raise AssetError(f"missing {collection} dependency: {uri}")
    meshes=len(data.get("meshes", [])); nodes=len(data.get("nodes", [])); skins=len(data.get("skins", []))
    animations=len(data.get("animations", []))
    if animations and not skins: warnings.append("animations exist but no skins are declared; verify animation targets")
    if not meshes: warnings.append("no meshes found")
    digest=hashlib.sha256(p.read_bytes()).hexdigest()
    return {"format":"gltf-2.0", "meshes":meshes, "nodes":nodes, "skins":skins, "animations":animations, "warnings":warnings, "sha256":digest}
