# Function Intelligence and Capability Reuse

Tareekh: 2026-12-23 | Source level: A (implemented + naapa)

> **Note:** yeh note ek doosre AI ne banaye hue ZIP se aaya hai. Maine
> deep research karke check kiya — safe hai, koi manipulation nahi.
>  —
> explicitly safe. Analyzer behtar hai (real Python AST, cross-language).

## Purpose
Prevent redundant capabilities by discovering existing functions before implementation. This is an advisory static-analysis layer; it does not rewrite, merge, or delete source code.

## Decision protocol
1. Search exact names and indexed capabilities.
2. Compare signatures, documentation, normalized body fingerprints, and token overlap.
3. Inspect callers, side effects, runtime/platform constraints, and tests before deciding.
4. Choose REUSE, UPGRADE, EXTEND, or NEW only after contract and behavior review.
5. Run regression tests and preserve rollback before integrating any approved change.

## Evidence limits
- Python definitions are extracted with Python's built-in AST.
- JavaScript definitions are extracted with a conservative lexical/balanced-delimiter scanner, not a full ECMAScript parser. Complex syntax can be missed; review errors and inventory coverage.
- Token overlap and semantic candidates are hints, not proof of equivalent behavior.
- No automatic merge or deletion is permitted.
- A clean scan does not prove absence of a capability; search coverage and unsupported syntax must be considered.

## Commands
- `npm run intel:functions`
- `npm run dup -- --before "capability description"`
- `npm run test:function-intel`

## Reports
- `mapping/function-index.json`: function inventory, signatures, stable body fingerprints.
- `mapping/function-intelligence.json`: duplicate groups, advisory candidates, name collisions, and scan errors.
