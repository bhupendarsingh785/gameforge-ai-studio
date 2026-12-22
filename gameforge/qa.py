"""Release gates and reproducible playtest-trace validation."""
from __future__ import annotations
import json
from pathlib import Path

class QAError(ValueError): pass

def validate_playtest_trace(data: object) -> dict:
    if not isinstance(data, dict) or data.get("trace_version") != 1: raise QAError("trace_version 1 object required")
    events=data.get("events")
    if not isinstance(events, list) or not events or len(events)>10000: raise QAError("events must contain 1-10000 events")
    last=-1
    allowed={"key_down", "key_up", "touch_down", "touch_up", "wait", "assert_state"}
    for i,event in enumerate(events):
        if not isinstance(event,dict) or event.get("type") not in allowed: raise QAError(f"event {i}: unsupported event")
        tick=event.get("tick")
        if isinstance(tick,bool) or not isinstance(tick,int) or tick<last or tick>10_000_000: raise QAError(f"event {i}: invalid/non-monotonic tick")
        last=tick
        if event["type"] in {"key_down","key_up"} and event.get("key") not in {"left","right","up","down","jump","action","escape"}: raise QAError(f"event {i}: invalid key")
        if event["type"]=="assert_state" and (not isinstance(event.get("path"),str) or len(event["path"])>120 or ".." in event["path"]): raise QAError(f"event {i}: invalid state path")
    return data

def release_gate(project: str | Path, *, platform: str, evidence: dict) -> dict:
    root=Path(project).expanduser().resolve()
    required={"build_log", "device_model", "os_version", "test_trace", "result"}
    missing=required-set(evidence)
    if missing: raise QAError("missing release evidence: "+", ".join(sorted(missing)))
    if evidence["result"]!="pass": raise QAError("release evidence result must be pass")
    if not root.is_dir(): raise QAError("project directory does not exist")
    return {"status":"evidence_recorded", "platform":platform, "project":str(root), "evidence":evidence,
            "note":"Evidence fields are recorded, not independently authenticated by this function."}
