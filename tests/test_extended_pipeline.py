import json, tempfile, unittest
from pathlib import Path
from gameforge.project_store import save_project, load_project, StoreError
from gameforge.agent import SafeAgent, AgentDenied
from gameforge.assets import inspect_gltf, AssetError
from gameforge.qa import validate_playtest_trace, QAError
from gameforge.engine_cli import unity_build_plan, unreal_build_plan, EngineError

BASE={"schema_version":1,"project_id":"store-test","title":"Store Test","world_dimension":"2d","target_platforms":["android","windows"],"genre":"platformer","seed":7}
class StoreTests(unittest.TestCase):
 def test_atomic_save_load_and_revision(self):
  with tempfile.TemporaryDirectory() as d:
   p=Path(d)/"project.json"; first=save_project(BASE,p); self.assertEqual(load_project(p)["revision"],first["revision"])
   with self.assertRaises(StoreError): save_project(dict(BASE,title="Changed"),p)
   second=save_project(dict(BASE,title="Changed"),p,expected_revision=first["revision"]); self.assertNotEqual(first["revision"],second["revision"])
 def test_hash_tamper_detected(self):
  with tempfile.TemporaryDirectory() as d:
   p=Path(d)/"p.json"; save_project(BASE,p); e=json.loads(p.read_text()); e["spec"]["title"]="Tampered"; p.write_text(json.dumps(e))
   with self.assertRaises(StoreError): load_project(p)
class AgentTests(unittest.TestCase):
 def test_allowlist_and_workspace_generation(self):
  with tempfile.TemporaryDirectory() as d:
   a=SafeAgent(d); r=a.execute("generate_godot_project",{"spec":BASE,"directory":"demo"}); self.assertEqual(r["static_errors"],[])
   with self.assertRaises(AgentDenied): a.execute("run_shell",{"command":"echo unsafe"})
 def test_path_traversal_denied(self):
  with tempfile.TemporaryDirectory() as d:
   with self.assertRaises(AgentDenied): SafeAgent(d).execute("verify_project",{"directory":"../outside"})
class AssetTests(unittest.TestCase):
 def test_gltf_basic_and_hash(self):
  with tempfile.TemporaryDirectory() as d:
   p=Path(d)/"a.gltf"; p.write_text(json.dumps({"asset":{"version":"2.0"},"meshes":[{}],"nodes":[{}]})); r=inspect_gltf(p); self.assertEqual(r["meshes"],1); self.assertEqual(len(r["sha256"]),64)
 def test_gltf_path_traversal(self):
  with tempfile.TemporaryDirectory() as d:
   p=Path(d)/"a.gltf"; p.write_text(json.dumps({"asset":{"version":"2.0"},"buffers":[{"uri":"../evil.bin"}]}))
   with self.assertRaises(AssetError): inspect_gltf(p)
class QATests(unittest.TestCase):
 def test_trace_valid(self): self.assertEqual(len(validate_playtest_trace({"trace_version":1,"events":[{"type":"key_down","tick":0,"key":"right"},{"type":"wait","tick":30} ]})["events"]),2)
 def test_trace_nonmonotonic_rejected(self):
  with self.assertRaises(QAError): validate_playtest_trace({"trace_version":1,"events":[{"type":"wait","tick":5},{"type":"wait","tick":2}]})
 def test_trace_injection_key_rejected(self):
  with self.assertRaises(QAError): validate_playtest_trace({"trace_version":1,"events":[{"type":"key_down","tick":0,"key":"../../etc/passwd"}]})
class AdapterPlanTests(unittest.TestCase):
 def test_unity_rejects_unknown_target(self):
  with tempfile.TemporaryDirectory() as d:
   p=Path(d); (p/"Assets").mkdir(); (p/"ProjectSettings").mkdir()
   with self.assertRaises(EngineError): unity_build_plan(p,"Unity","iOS",p/"log")
 def test_unreal_requires_project(self):
  with tempfile.TemporaryDirectory() as d:
   with self.assertRaises(EngineError): unreal_build_plan(Path(d)/"bad.uproject","RunUAT","Win64","Shipping",d)
if __name__=="__main__": unittest.main()
