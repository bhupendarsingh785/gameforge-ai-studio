import json, tempfile, unittest
from unittest.mock import patch
from io import BytesIO
from pathlib import Path
from gameforge.spec import validate_spec, SpecError
from gameforge.godot import generate_project, verify_generated_project
from gameforge.ai_provider import compile_prompt, ProviderError

BASE = {"schema_version": 1, "project_id": "sample-adventure", "title": "Sample Adventure", "world_dimension": "2d", "target_platforms": ["android", "windows"], "genre": "platformer", "seed": 42}

class ProjectSpecTests(unittest.TestCase):
    def test_valid_spec_normalizes_without_mutating(self):
        source = dict(BASE, title="  Sample Adventure  ")
        result = validate_spec(source)
        self.assertEqual(result["title"], "Sample Adventure")
        self.assertEqual(source["title"], "  Sample Adventure  ")

    def test_rejects_missing_fields(self):
        with self.assertRaises(SpecError): validate_spec({"title": "x"})

    def test_rejects_path_like_project_id(self):
        with self.assertRaises(SpecError): validate_spec(dict(BASE, project_id="../escape"))

    def test_rejects_unknown_fields(self):
        with self.assertRaises(SpecError): validate_spec(dict(BASE, shell_command="rm -rf /"))

    def test_rejects_boolean_seed(self):
        with self.assertRaises(SpecError): validate_spec(dict(BASE, seed=True))

    def test_rejects_duplicate_platforms(self):
        with self.assertRaises(SpecError): validate_spec(dict(BASE, target_platforms=["android", "android"]))

    def test_generates_2d_project(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = generate_project(BASE, Path(tmp) / "game")
            self.assertIn('type="Node2D"', (out / "Main.tscn").read_text())
            script = (out / "Main.gd").read_text()
            self.assertIn("_physics_process", script)
            self.assertIn("coin_positions.remove_at", script)
            self.assertIn("InputEventScreenTouch", script)
            self.assertEqual(verify_generated_project(out), [])
            self.assertTrue((out / "gameforge.spec.json").exists())

    def test_generates_3d_project(self):
        with tempfile.TemporaryDirectory() as tmp:
            spec = dict(BASE, project_id="sample-3d", world_dimension="3d", genre="sandbox")
            out = generate_project(spec, Path(tmp) / "game")
            self.assertIn('type="Node3D"', (out / "Main.tscn").read_text())
            script = (out / "Main.gd").read_text()
            self.assertIn("CharacterBody3D", script)
            self.assertIn("DirectionalLight3D", script)
            self.assertEqual(verify_generated_project(out), [])


    def test_ai_provider_requires_credentials(self):
        with patch.dict("os.environ", {}, clear=True):
            with self.assertRaises(ProviderError): compile_prompt("make a 2d platformer")

    def test_ai_provider_validates_model_output(self):
        envelope = {"choices": [{"message": {"content": json.dumps(BASE)}}]}
        response = BytesIO(json.dumps(envelope).encode())
        with patch("urllib.request.urlopen", return_value=response):
            result = compile_prompt("make a small platformer", api_key="test-key", model="test-model")
        self.assertEqual(result["project_id"], BASE["project_id"])

    def test_ai_provider_rejects_http_endpoint_except_localhost(self):
        with self.assertRaises(ProviderError):
            compile_prompt("make a game", base_url="http://example.com/v1", api_key="x", model="m")

    def test_refuses_nonempty_destination_by_default(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "game"
            out.mkdir(); (out / "keep.txt").write_text("keep")
            with self.assertRaises(FileExistsError): generate_project(BASE, out)
            self.assertEqual((out / "keep.txt").read_text(), "keep")

if __name__ == "__main__": unittest.main()
