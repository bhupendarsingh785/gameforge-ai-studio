"""_util.py — ek jagah, sab common Python helpers.

## Kyun

Arjun ne sahi pakda: *"banane se pehle nahin dekhti ki mere paas kya-kya
hai. Ek jaise do function bana deti ho, naam alag rakh deti ho."*

`tools/function_intel/analyze.py` (Python AST) ne pakda:
  r    -> leveldesign.py, levelgen.py, playtest.py, wfc.py   (4 copies)
  _rng -> levelgen.py, playtest.py, wfc.py                   (3 copies)

**Ab sab yahan. Naya banane se pehle `node tools/duplicate.js --before
<name>` chalao.**
"""


def make_rng(seed):
    """Seeded RNG — xorshift32. Deterministic.

    Args:
        seed: koi bhi int. 0 hone par bhi 1 use hota hai.

    Returns:
        callable — har call par 0..1 float.
    """
    s = (seed & 0xFFFFFFFF) or 1

    def r():
        nonlocal s
        s ^= (s << 13) & 0xFFFFFFFF
        s ^= s >> 17
        s ^= (s << 5) & 0xFFFFFFFF
        s &= 0xFFFFFFFF
        return s / 4294967296.0

    return r
