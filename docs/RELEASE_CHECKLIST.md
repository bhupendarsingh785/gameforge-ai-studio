# Release checklist

- [ ] `npm test` passes.
- [ ] `python3 tools/manifest.py --check` passes.
- [ ] `python3 tools/verify_upstreams.py` reviewed; network failures are reported as inconclusive, not accepted.
- [ ] Browser demo manually tested on current Chrome/Firefox.
- [ ] Android touch, resize, background/resume and thermal/memory tests completed on real devices.
- [ ] Godot project imported and run with pinned Godot version.
- [ ] No secrets, generated model weights or unlicensed assets included.
- [ ] ZIP integrity and SHA-256 verified.
- [ ] Changelog and known limitations updated.
