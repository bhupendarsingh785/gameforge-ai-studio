#!/usr/bin/env python3
"""
coverage.py — V8 coverage se asli line coverage.

V8 ke ranges NESTED hote hain: bahar wala function range poore function ko
cover karta hai count>0 ke saath, aur andar ke chhote ranges ka apna count
hota hai. Sahi line coverage ke liye har line ke liye **sabse chhota
(innermost) range** dekhna padta hai, bahar wala nahi.

Pehle main galat kar raha tha — bahar wale range se 100% dikha raha tha.
"""
import json, glob, os, sys

# COVERAGE SE BAHAR — yeh library code nahi hain.
#   bench.js / train.js  -> CLI scripts (seedha chalte hain, require nahi hote)
#   audio.js             -> Web Audio API chahiye (browser-only, node me nahi)
#   ml/bench.js          -> CLI
# Inhe ginne se coverage jhoothi kam dikhti hai — 52% instead of asli.
COVERAGE_SKIP = (
    'engine/audio.js',
    'engine/ml/bench.js',
    'engine/ml/train.js',
    'asei/bench.js',
)


def main(covdir, root):
    files = glob.glob(os.path.join(covdir, '*.json'))
    if not files:
        print('coverage data nahi'); return 2
    cov = {}
    for f in files:
        try: d = json.load(open(f))
        except Exception: continue
        for r in d.get('result', []):
            u = r.get('url', '')
            if root not in u: continue
            p = u.replace('file://', '')
            if p not in cov: cov[p] = {}
            # MERGE by (start, end) aur MAX count lo.
            # BUG tha: ranges append hote the, phir innermost ka count
            # liya jaata tha. Agar process A ne line cover ki (count 1) aur
            # process B ne nahi (count 0), to B ka count-0 range jeet
            # jaata tha -> coverage run-to-run 68%..83% hilta tha.
            for fn in r.get('functions', []):
                for rng in fn.get('ranges', []):
                    k = (rng['startOffset'], rng['endOffset'])
                    c = rng['count']
                    if k not in cov[p] or c > cov[p][k]:
                        cov[p][k] = c

    print(f'{"file":34} {"lines":>7} {"hit":>7} {"%":>6}')
    print('-' * 58)
    tot_l = tot_h = 0
    worst = []
    for p in sorted(cov):
        # rel_p ko 'engine/x.js' format me laao — SKIP list usi format me hai
        rel_p = p
        for base in ('/tmp/gf/', '/tmp/gf'):
            rel_p = rel_p.replace(base, '')
        if any(sk in rel_p or sk.split('/')[-1] == os.path.basename(rel_p) for sk in COVERAGE_SKIP):
            continue
        src = open(p, encoding='utf-8', errors='ignore').read()
        ranges = [(k[0], k[1], v) for k, v in cov[p].items()]
        # har offset ke liye innermost (sabse chhota) range ka count
        def count_at(off):
            best = None; best_len = None
            for (s, e, c) in ranges:
                if s <= off < e:
                    ln = e - s
                    if best_len is None or ln < best_len:
                        best_len = ln; best = c
            return best if best is not None else 0

        off = 0; n_lines = 0; hit = 0
        for ln in src.split('\n'):
            st = ln.strip()
            if st and not st.startswith('//') and not st.startswith('*') and not st.startswith('/*'):
                n_lines += 1
                # line ke pehle non-space char ka offset
                lead = len(ln) - len(ln.lstrip())
                if count_at(off + lead) > 0:
                    hit += 1
            off += len(ln) + 1
        pct = hit / n_lines * 100 if n_lines else 0
        tot_l += n_lines; tot_h += hit
        if pct < 80: worst.append((os.path.basename(p), pct))
        print(f'{os.path.basename(p):34} {n_lines:7} {hit:7} {pct:5.0f}%')
    print('-' * 58)
    overall = tot_h / tot_l * 100 if tot_l else 0
    print(f'{"TOTAL":34} {tot_l:7} {tot_h:7} {overall:5.0f}%')
    if worst:
        print('\n80% se kam:')
        for n, pc in sorted(worst, key=lambda x: x[1]):
            print(f'  {n:34} {pc:.0f}%')
    return 0

if __name__ == '__main__':
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else '/tmp/cov',
                  sys.argv[2] if len(sys.argv) > 2 else '/tmp/gf/'))
