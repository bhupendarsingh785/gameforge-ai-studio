import sys, tempfile, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools' / 'function_intel'))
import analyze

class FunctionIntelTests(unittest.TestCase):
    def test_python_ast_finds_nested_and_async(self):
        fs, err = analyze.py_functions(Path('x.py'), 'x.py', 'class A:\n async def run(self, x):\n  def inner(y): return y+1\n  return inner(x)\n')
        self.assertIsNone(err); self.assertEqual({f['name'] for f in fs}, {'run','inner'})
    def test_python_lambda_is_indexed(self):
        fs, err = analyze.py_functions(Path('x.py'), 'x.py', 'f = lambda x: x + 1\n')
        self.assertIsNone(err); self.assertEqual(len(fs), 1); self.assertTrue(fs[0]['name'].startswith('<lambda@'))
    def test_python_syntax_error_is_reported(self):
        fs, err = analyze.py_functions(Path('x.py'), 'x.py', 'def broken(:\n pass\n')
        self.assertEqual(fs, []); self.assertEqual(err['kind'], 'python-syntax')
    def test_js_ignores_braces_inside_comments_and_strings(self):
        src = "function alpha(x) { const s = '}'; /* } */ return x; }\nconst beta = (x) => { return x + 1; };"
        fs = analyze.js_functions('x.js', src)
        self.assertEqual({f['name'] for f in fs}, {'alpha','beta'})
    def test_js_expression_arrow_is_indexed(self):
        fs = analyze.js_functions('x.js', 'const twice = x => x * 2;')
        self.assertEqual(len(fs), 1); self.assertEqual(fs[0]['name'], 'twice')
    def test_js_different_names_same_body_hash(self):
        fs = analyze.js_functions('x.js', 'function alpha(x) { return x + 1; }\nfunction beta(x) { return x + 1; }')
        self.assertEqual(len(fs), 2); self.assertEqual(fs[0]['body_hash'], fs[1]['body_hash'])
    def test_similarity_empty_safe(self):
        self.assertEqual(analyze.sim(set(),set()),0)

if __name__=='__main__': unittest.main()
