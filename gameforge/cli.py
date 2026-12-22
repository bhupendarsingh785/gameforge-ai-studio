"""GameForge project CLI. It generates files; it never executes generated code."""
from __future__ import annotations
import argparse, json, sys
from pathlib import Path
from .spec import validate_spec, SpecError
from .godot import generate_project, verify_generated_project
from .ai_provider import compile_prompt, ProviderError
from .project_store import save_project, load_project, StoreError
from .assets import inspect_gltf, AssetError
from .qa import validate_playtest_trace, QAError
from .engine_cli import godot_check, EngineError

def main(argv=None) -> int:
    parser = argparse.ArgumentParser(prog="gameforge", description="Validate a canonical game spec and generate a Godot starter project")
    sub = parser.add_subparsers(dest="command", required=True)
    v = sub.add_parser("validate", help="validate a project JSON")
    v.add_argument("spec", type=Path)
    a = sub.add_parser("from-prompt", help="compile a natural-language brief using an optional OpenAI-compatible model")
    a.add_argument("prompt")
    a.add_argument("--out", required=True, type=Path)
    a.add_argument("--force", action="store_true")
    q = sub.add_parser("verify-generated", help="run static integrity checks on a generated Godot project")
    q.add_argument("directory", type=Path)
    sv = sub.add_parser("save", help="save a versioned GameForge project")
    sv.add_argument("spec", type=Path); sv.add_argument("--out", required=True, type=Path); sv.add_argument("--expected-revision")
    ld = sub.add_parser("load", help="load and verify a versioned GameForge project")
    ld.add_argument("project", type=Path)
    ag = sub.add_parser("inspect-gltf", help="inspect a glTF 2.0 JSON asset")
    ag.add_argument("asset", type=Path)
    tr = sub.add_parser("validate-trace", help="validate a deterministic playtest input trace")
    tr.add_argument("trace", type=Path)
    gd = sub.add_parser("godot-check", help="run a bounded Godot headless editor import check")
    gd.add_argument("directory", type=Path); gd.add_argument("--executable", default="godot"); gd.add_argument("--timeout", type=int, default=300)
    g = sub.add_parser("generate", help="generate a Godot project from a project JSON")
    g.add_argument("spec", type=Path)
    g.add_argument("--out", required=True, type=Path)
    g.add_argument("--force", action="store_true", help="allow writing into a non-empty destination")
    args = parser.parse_args(argv)
    try:
        if args.command == "save":
            data = json.loads(args.spec.read_text(encoding="utf-8")); result = save_project(data, args.out, expected_revision=args.expected_revision)
            print(json.dumps(result, indent=2)); return 0
        if args.command == "load":
            print(json.dumps(load_project(args.project), indent=2)); return 0
        if args.command == "inspect-gltf":
            print(json.dumps(inspect_gltf(args.asset), indent=2)); return 0
        if args.command == "validate-trace":
            trace = json.loads(args.trace.read_text(encoding="utf-8")); validate_playtest_trace(trace)
            print(f"VALID: {len(trace['events'])} ordered events"); return 0
        if args.command == "godot-check":
            result = godot_check(args.directory, executable=args.executable, timeout=args.timeout)
            print(json.dumps(result, indent=2)); return 0 if result["returncode"] == 0 else 1
        if args.command == "verify-generated":
            errors = verify_generated_project(args.directory)
            if errors:
                print("FAIL:\n- " + "\n- ".join(errors), file=sys.stderr)
                return 1
            print("STATIC PASS: generated project files and references are consistent")
            print("NOTE: Godot editor import/build/runtime is not tested by this command")
            return 0
        if args.command == "from-prompt":
            spec = compile_prompt(args.prompt)
            path = generate_project(spec, args.out, force=args.force)
            print(f"GENERATED FROM AI SPEC: {path}")
            return 0
        data = json.loads(args.spec.read_text(encoding="utf-8"))
        spec = validate_spec(data)
        if args.command == "validate":
            print(f"VALID: {spec['project_id']} ({spec['world_dimension']}, {spec['genre']})")
        else:
            path = generate_project(spec, args.out, force=args.force)
            print(f"GENERATED: {path}")
            print("NEXT: open project.godot in Godot 4.8; run import/build/playtest before release")
        return 0
    except (OSError, json.JSONDecodeError, SpecError, ProviderError, FileExistsError, StoreError, AssetError, QAError, EngineError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2

if __name__ == "__main__":
    raise SystemExit(main())
