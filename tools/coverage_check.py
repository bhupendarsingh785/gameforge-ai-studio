#!/usr/bin/env python3
"""coverage_check.py — sab test chalao, coverage naapo, 75% se kam ho to fail."""
import subprocess, tempfile, os, sys, shutil
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
covdir = tempfile.mkdtemp(prefix='cov_')
env = dict(os.environ, NODE_V8_COVERAGE=covdir)
tests = sorted(f for f in os.listdir(os.path.join(root, 'tests')) if f.startswith('test_') and f.endswith('.js'))
for t in tests:
    try:
        subprocess.run(['node', os.path.join('tests', t)], cwd=root, env=env,
                       capture_output=True, timeout=120)
    except Exception:
        pass
r = subprocess.run(['python3', os.path.join(root, 'tools', 'coverage.py'), covdir,
                    os.path.join(root, 'engine') + '/'],
                   capture_output=True, text=True)
out = r.stdout
print(out)
shutil.rmtree(covdir, ignore_errors=True)
tot = [l for l in out.splitlines() if l.startswith('TOTAL')]
if not tot:
    sys.exit(1)
pct = int(tot[0].split()[-1].rstrip('%'))
sys.exit(0 if pct >= 75 else 1)
