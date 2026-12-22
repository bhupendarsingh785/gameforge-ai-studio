"""Explicit engine CLI probes/builds. No shell, bounded timeout, isolated environment."""
from __future__ import annotations
import os, shutil, subprocess
from pathlib import Path

class EngineError(RuntimeError): pass

def _run(argv: list[str], cwd: Path, timeout: int = 900) -> dict:
    env={"PATH":os.environ.get("PATH", ""), "HOME":str(cwd), "LANG":"C.UTF-8", "LC_ALL":"C.UTF-8"}
    try:
        proc=subprocess.run(argv, cwd=cwd, env=env, shell=False, capture_output=True, text=True, timeout=timeout)
    except (OSError, subprocess.TimeoutExpired) as exc: raise EngineError(str(exc)) from exc
    return {"returncode":proc.returncode, "stdout":proc.stdout[-12000:], "stderr":proc.stderr[-12000:], "command":argv}

def godot_check(project: str | Path, executable: str = "godot", timeout: int = 300) -> dict:
    root=Path(project).expanduser().resolve()
    if not (root/"project.godot").is_file(): raise EngineError("project.godot not found")
    exe=shutil.which(executable)
    if not exe: raise EngineError(f"Godot executable not found: {executable}")
    return _run([exe, "--headless", "--path", str(root), "--editor", "--quit"], root, timeout)

def unity_build_plan(project: str | Path, executable: str, target: str, log_file: str | Path) -> list[str]:
    root=Path(project).expanduser().resolve()
    if not (root/"Assets").is_dir() or not (root/"ProjectSettings").is_dir(): raise EngineError("not a Unity project (Assets/ and ProjectSettings/ required)")
    allowed={"Android", "StandaloneWindows64", "StandaloneLinux64", "StandaloneOSX"}
    if target not in allowed: raise EngineError("unsupported Unity build target")
    return [str(Path(executable).resolve()), "-batchmode", "-quit", "-projectPath", str(root), "-buildTarget", target, "-logFile", str(Path(log_file).resolve())]

def unreal_build_plan(project: str | Path, uat: str, platform: str, configuration: str, output: str | Path) -> list[str]:
    root=Path(project).expanduser().resolve()
    if root.suffix.lower() != ".uproject" or not root.is_file(): raise EngineError("expected an existing .uproject file")
    if platform not in {"Win64", "Linux", "Android", "Mac"}: raise EngineError("unsupported Unreal target")
    if configuration not in {"Development", "Shipping", "DebugGame"}: raise EngineError("unsupported build configuration")
    return [str(Path(uat).resolve()), "BuildCookRun", f"-project={root}", "-noP4", "-build", "-cook", "-stage", "-pak", "-archive", f"-archivedirectory={Path(output).resolve()}", f"-platform={platform}", f"-clientconfig={configuration}"]
