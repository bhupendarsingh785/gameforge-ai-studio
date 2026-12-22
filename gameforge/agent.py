"""Constrained agent planner/executor. It never executes model-provided code or shell."""
from __future__ import annotations
import json, time
from pathlib import Path
from .spec import validate_spec
from .godot import generate_project, verify_generated_project

ACTIONS = {"validate_spec", "generate_godot_project", "verify_project"}
class AgentDenied(PermissionError): pass

class SafeAgent:
    def __init__(self, workspace: str | Path, *, max_actions: int = 12, timeout_seconds: float = 60):
        self.workspace = Path(workspace).expanduser().resolve(); self.workspace.mkdir(parents=True, exist_ok=True)
        self.max_actions = max_actions; self.timeout_seconds = timeout_seconds; self.audit = []

    def _record(self, action, outcome, detail=""):
        self.audit.append({"time": int(time.time()), "action": action, "outcome": outcome, "detail": detail[:300]})

    def execute(self, action: str, args: dict) -> dict:
        if action not in ACTIONS:
            self._record(action, "denied", "action not allowlisted"); raise AgentDenied(f"action not allowed: {action}")
        if len(self.audit) >= self.max_actions: raise AgentDenied("agent action budget exhausted")
        if not isinstance(args, dict): raise AgentDenied("arguments must be an object")
        started = time.monotonic()
        try:
            if action == "validate_spec":
                result = validate_spec(args.get("spec")); out = {"valid": True, "project_id": result["project_id"]}
            elif action == "generate_godot_project":
                spec = validate_spec(args.get("spec")); name = args.get("directory")
                if not isinstance(name, str) or not name or "/" in name or "\\" in name or name in {".", ".."}:
                    raise AgentDenied("directory must be a single safe folder name")
                dest = (self.workspace / name).resolve()
                if dest.parent != self.workspace: raise AgentDenied("path escaped workspace")
                generate_project(spec, dest); out = {"directory": str(dest), "static_errors": verify_generated_project(dest)}
            else:
                name = args.get("directory")
                if not isinstance(name, str) or not name or "/" in name or "\\" in name: raise AgentDenied("directory must be a safe folder name")
                dest = (self.workspace / name).resolve()
                if dest.parent != self.workspace: raise AgentDenied("path escaped workspace")
                out = {"static_errors": verify_generated_project(dest)}
            if time.monotonic() - started > self.timeout_seconds: raise TimeoutError("agent action time budget exceeded")
            self._record(action, "success"); return out
        except Exception as exc:
            self._record(action, "error", str(exc)); raise

    def audit_json(self) -> str: return json.dumps(self.audit, indent=2)
