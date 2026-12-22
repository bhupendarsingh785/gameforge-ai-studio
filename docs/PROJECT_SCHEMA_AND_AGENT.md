# Project data, persistence, and safe agent API

## Project persistence

`save_project(spec, path)` validates the canonical schema, serializes atomically and returns a SHA-256 revision. Existing files require `expected_revision` (optimistic concurrency); stale writers fail closed. `load_project(path)` validates the schema and recomputes the revision hash, rejecting tampering.

## Safe agent actions

`SafeAgent(workspace)` supports only:

- `validate_spec` with `{ "spec": ... }`
- `generate_godot_project` with `{ "spec": ..., "directory": "single-folder-name" }`
- `verify_project` with `{ "directory": "single-folder-name" }`

No `run_shell`, `write_file`, `eval`, or arbitrary Python action exists. Each successful/failed call is audited; action budget is bounded. This is an application-level capability boundary, not an OS sandbox. Do not run untrusted generated projects on a machine containing secrets.

## Asset inspection

`inspect_gltf(path)` checks glTF 2.0 JSON, external buffer/image dependency paths, counts meshes/nodes/skins/animations and hashes the source. It does not decode binary geometry, validate every accessor constraint, render, retarget skeletons, or certify a license. Use Khronos glTF Validator in CI for full conformance.
